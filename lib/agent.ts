import { appendSubactions, validateDocument, type ArmDocument, type Grain, type Progress } from "./arm";

export type AgentOperation = {
  kind: "add_child" | "update_action" | "add_dependency" | "remove_dependency";
  targetActionId: string;
  text: string | null;
  context: string | null;
  grain: Grain | null;
  progress: Progress | null;
  estimateMinutes: number | null;
  estimateAssumptions: string | null;
  prerequisiteActionId: string | null;
};
export type AgentProposal = { summary: string; operations: AgentOperation[]; questions: string[] };

const kinds = ["add_child", "update_action", "add_dependency", "remove_dependency"];
const grains = ["coarse", "fine"];
const progressValues = ["not_started", "in_progress", "blocked", "done", "not_applicable"];
const operationKeys = ["kind", "targetActionId", "text", "context", "grain", "progress", "estimateMinutes", "estimateAssumptions", "prerequisiteActionId"];

export function validateAgentProposal(input: unknown): input is AgentProposal {
  if (!input || typeof input !== "object") return false;
  const proposal = input as AgentProposal;
  if (typeof proposal.summary !== "string" || !Array.isArray(proposal.operations) || proposal.operations.length > 30 || !Array.isArray(proposal.questions) || proposal.questions.some(question => typeof question !== "string")) return false;
  for (const op of proposal.operations) {
    if (!op || typeof op !== "object" || !operationKeys.every(key => Object.hasOwn(op, key)) || Object.keys(op).some(key => !operationKeys.includes(key)) || !kinds.includes(op.kind) || typeof op.targetActionId !== "string" || (op.text !== null && typeof op.text !== "string") || (op.context !== null && typeof op.context !== "string") || (op.grain !== null && !grains.includes(op.grain)) || (op.progress !== null && !progressValues.includes(op.progress)) || (op.estimateMinutes !== null && (!Number.isInteger(op.estimateMinutes) || op.estimateMinutes < 1)) || (op.estimateAssumptions !== null && typeof op.estimateAssumptions !== "string") || (op.prerequisiteActionId !== null && typeof op.prerequisiteActionId !== "string")) return false;
    if ((op.estimateMinutes === null) !== (op.estimateAssumptions === null)) return false;
    if (op.kind === "add_child" && (!op.text?.trim() || !op.grain || op.progress !== null || op.prerequisiteActionId !== null)) return false;
    if (op.kind === "update_action" && (op.prerequisiteActionId !== null || [op.text, op.context, op.grain, op.progress, op.estimateMinutes].every(value => value === null))) return false;
    if ((op.kind === "add_dependency" || op.kind === "remove_dependency") && (!op.prerequisiteActionId || [op.text, op.context, op.grain, op.progress, op.estimateMinutes].some(value => value !== null))) return false;
  }
  return true;
}

function withinScope(doc: ArmDocument, targetId: string, scopeId: string): boolean {
  const seen = new Set<string>();
  let action = doc.actions.find(item => item.id === targetId);
  while (action && !seen.has(action.id)) {
    if (action.id === scopeId) return true;
    seen.add(action.id);
    const parentId = action.parentId;
    action = parentId ? doc.actions.find(item => item.id === parentId) : undefined;
  }
  return false;
}

export function applyAgentProposal(doc: ArmDocument, scopeId: string, proposal: AgentProposal): ArmDocument {
  if (!validateAgentProposal(proposal) || !doc.actions.some(action => action.id === scopeId)) throw new Error("Invalid agent proposal or scope.");
  let next = doc;
  for (const op of proposal.operations) {
    if (!withinScope(doc, op.targetActionId, scopeId)) throw new Error(`${op.targetActionId} is outside the chosen branch.`);
    const target = next.actions.find(action => action.id === op.targetActionId);
    if (!target) throw new Error(`Unknown action ${op.targetActionId}.`);
    if (op.kind === "add_child") {
      next = appendSubactions(next, target.id, [{ text: op.text!, grain: op.grain!, source: "chatgpt" }]);
      const childId = next.actions.at(-1)!.id;
      next = { ...next, actions: next.actions.map(action => action.id === childId ? { ...action, context: op.context ?? "", estimate: op.estimateMinutes === null ? action.estimate : { minutes: op.estimateMinutes, assumptions: op.estimateAssumptions!, source: "chatgpt" } } : action) };
    } else if (op.kind === "update_action") {
      if (op.grain === "fine" && next.actions.some(action => action.parentId === target.id)) throw new Error(`${target.id} has children and cannot become fine grained yet.`);
      if (op.progress === "done" && next.actions.some(action => action.id.startsWith(target.id + ".") && !["done", "not_applicable"].includes(action.progress))) throw new Error(`Complete the descendants of ${target.id} before marking it done.`);
      if (op.text !== null && !op.text.trim()) throw new Error(`Action ${target.id} cannot have empty text.`);
      const updated = { ...target, ...(op.text !== null ? { text: op.text.trim() } : {}), ...(op.context !== null ? { context: op.context } : {}), ...(op.grain !== null ? { userGrainOverride: op.grain, effectiveGrain: op.grain } : {}), ...(op.progress !== null ? { progress: op.progress, completedAt: op.progress === "done" ? new Date().toISOString() : undefined } : {}), ...(op.estimateMinutes !== null ? { estimate: { minutes: op.estimateMinutes, assumptions: op.estimateAssumptions!, source: "chatgpt" } } : {}) };
      next = { ...next, goal: target.id === "A0" && op.text !== null ? op.text.trim() : next.goal, actions: next.actions.map(action => action.id === target.id ? updated : action) };
    } else {
      const prerequisiteId = op.prerequisiteActionId!;
      if (!next.actions.some(action => action.id === prerequisiteId) || prerequisiteId === target.id) throw new Error(`Invalid prerequisite ${prerequisiteId}.`);
      const dependsOn = op.kind === "add_dependency" ? [...new Set([...target.dependsOn, prerequisiteId])] : target.dependsOn.filter(id => id !== prerequisiteId);
      next = { ...next, actions: next.actions.map(action => action.id === target.id ? { ...action, dependsOn } : action) };
    }
    if (!validateDocument(next)) throw new Error("The proposal would create an invalid action graph.");
  }
  return next;
}
