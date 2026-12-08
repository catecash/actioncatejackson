export type Grain = "coarse" | "fine";
export type Progress = "not_started" | "in_progress" | "blocked" | "done" | "not_applicable";
export type ArmAction = {
  id: string; parentId: string | null; order: number; text: string; context: string;
  modelProposedGrain: Grain | null; userGrainOverride: Grain | null; effectiveGrain: Grain;
  estimate: { minutes: number; assumptions: string; source: string };
  dependsOn: string[]; waitsForDecisionIds: string[];
  condition: { decisionId: string; optionId: string } | null;
  progress: Progress; result?: string; completedAt?: string;
};
export type ArmDecision = { id: string; question: string; owner: string; options: { id: string; text: string; actionIds: string[] }[]; selectedOptionId: string | null; status: string };
export type ArmIssue = { id: string; type: "error" | "blocker"; actionId: string; description: string; resolution: string; status: "potential" | "active" | "resolved" };
export type ArmDocument = {
  schemaVersion: "1.0"; documentId: string; goal: string; constraints: string[];
  actions: ArmAction[]; decisions: ArmDecision[]; issues: ArmIssue[];
  parallelCandidates: { actionIds: string[]; reason: string }[];
  history: { id: string; type: string; actor: string; at: string; actionId: string; detail: string }[];
  lastVisitedActionId: string;
};
export type ProposedAction = { id: string; parentId: string; text: string; proposedGrain: Grain; estimate: { minutes: number; assumptions: string }; dependsOn: string[]; waitsForDecisionIds?: string[]; condition?: { decisionId: string; optionId: string } };
export type Generation = { schemaVersion: "1.0"; requestKind: "trunk" | "expand"; targetActionId: string; targetEstimate: { minutes: number; assumptions: string }; actions: ProposedAction[]; decisions: { id: string; question: string; owner: "user"; options: { id: string; text: string; actionIds: string[] }[] }[]; issues: { id: string; type: "error" | "blocker"; actionId: string; description: string; resolution: string }[]; parallelCandidates: { actionIds: string[]; reason: string }[]; assumptions: string[] };

export function makeDocument(goal: string): ArmDocument {
  const root: ArmAction = { id: "A0", parentId: null, order: 0, text: goal, context: "", modelProposedGrain: "coarse", userGrainOverride: null, effectiveGrain: "coarse", estimate: { minutes: 0, assumptions: "Awaiting estimate", source: "user" }, dependsOn: [], waitsForDecisionIds: [], condition: null, progress: "not_started" };
  return { schemaVersion: "1.0", documentId: crypto.randomUUID(), goal, constraints: [], actions: [root], decisions: [], issues: [], parallelCandidates: [], history: [], lastVisitedActionId: "A0" };
}

export function appendSubactions(doc: ArmDocument, parentId: string, entries: { text: string; grain: Grain; source: "user" | "chatgpt" }[]): ArmDocument {
  const parent = doc.actions.find(a => a.id === parentId);
  if (!parent || !entries.length || entries.some(entry => !entry.text.trim())) throw new Error("Select an action and provide at least one subaction.");
  const siblings = doc.actions.filter(a => a.parentId === parentId);
  let nextNumber = Math.max(0, ...siblings.map(a => Number(parentId === "A0" ? a.id.match(/^A(\d+)$/)?.[1] : a.id.match(/\.(\d+)$/)?.[1]) || 0));
  let nextOrder = Math.max(0, ...siblings.map(a => a.order));
  const additions: ArmAction[] = entries.map(entry => {
    const id = parentId === "A0" ? `A${++nextNumber}` : `${parentId}.${++nextNumber}`;
    return { id, parentId, order: ++nextOrder, text: entry.text.trim(), context: "", modelProposedGrain: entry.source === "chatgpt" ? entry.grain : null, userGrainOverride: entry.source === "user" ? entry.grain : null, effectiveGrain: entry.grain, estimate: { minutes: 0, assumptions: "Not estimated", source: "user" }, dependsOn: [], waitsForDecisionIds: [], condition: null, progress: "not_started" };
  });
  const updatedParent: ArmAction = { ...parent, effectiveGrain: "coarse", userGrainOverride: parent.effectiveGrain === "fine" ? "coarse" : parent.userGrainOverride, progress: parent.progress === "done" || parent.progress === "not_applicable" ? "not_started" : parent.progress, completedAt: undefined, result: undefined };
  const ancestorIds = new Set<string>();
  let ancestorId = parent.parentId;
  while (ancestorId) { ancestorIds.add(ancestorId); ancestorId = doc.actions.find(a => a.id === ancestorId)?.parentId || null; }
  const next = { ...doc, actions: [...doc.actions.map(a => a.id === parentId ? updatedParent : ancestorIds.has(a.id) && a.progress === "done" ? { ...a, progress: "not_started" as const, completedAt: undefined, result: undefined } : a), ...additions] };
  if (!validateDocument(next)) throw new Error("Could not add subactions to this action tree.");
  return next;
}

export function validateDocument(input: unknown): input is ArmDocument {
  if (!input || typeof input !== "object") return false;
  const d = input as Partial<ArmDocument>;
  if (d.schemaVersion !== "1.0" || typeof d.documentId !== "string" || typeof d.goal !== "string" || !Array.isArray(d.constraints) || !Array.isArray(d.actions) || !Array.isArray(d.decisions) || !Array.isArray(d.issues) || !Array.isArray(d.parallelCandidates) || !Array.isArray(d.history) || typeof d.lastVisitedActionId !== "string") return false;
  const ids = new Set<string>();
  for (const action of d.actions) {
    if (!action || typeof action.id !== "string" || ids.has(action.id) || typeof action.text !== "string" || (action.context !== undefined && typeof action.context !== "string") || !Array.isArray(action.dependsOn) || !Array.isArray(action.waitsForDecisionIds) || !["coarse", "fine"].includes(action.effectiveGrain) || (action.modelProposedGrain !== null && !["coarse", "fine"].includes(action.modelProposedGrain)) || typeof action.estimate?.minutes !== "number" || typeof action.estimate?.assumptions !== "string" || typeof action.estimate?.source !== "string" || !["not_started", "in_progress", "blocked", "done", "not_applicable"].includes(action.progress)) return false;
    ids.add(action.id);
  }
  if (!ids.has("A0") || d.actions.find(a => a.id === "A0")?.parentId !== null || !ids.has(d.lastVisitedActionId)) return false;
  if (d.actions.some(a => a.id !== "A0" && (!a.parentId || !ids.has(a.parentId))) || d.actions.some(a => a.dependsOn.some(dep => !ids.has(dep) || dep === a.id))) return false;
  const byId = new Map(d.actions.map(a => [a.id, a]));
  const visiting = new Set<string>(), visited = new Set<string>();
  function cycle(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    const a = byId.get(id)!;
    if ([...(a.parentId ? [a.parentId] : []), ...a.dependsOn].some(cycle)) return true;
    visiting.delete(id); visited.add(id); return false;
  }
  return !d.actions.some(a => cycle(a.id));
}

export function exportableDocument(doc: ArmDocument): ArmDocument {
  return {
    schemaVersion: "1.0", documentId: doc.documentId, goal: doc.goal, constraints: [...doc.constraints],
    actions: doc.actions.map(a => ({ id: a.id, parentId: a.parentId, order: a.order, text: a.text, context: a.context ?? "", modelProposedGrain: a.modelProposedGrain, userGrainOverride: a.userGrainOverride, effectiveGrain: a.effectiveGrain, estimate: { minutes: a.estimate.minutes, assumptions: a.estimate.assumptions, source: a.estimate.source }, dependsOn: [...a.dependsOn], waitsForDecisionIds: [...a.waitsForDecisionIds], condition: a.condition ? { decisionId: a.condition.decisionId, optionId: a.condition.optionId } : null, progress: a.progress, ...(a.result ? { result: a.result } : {}), ...(a.completedAt ? { completedAt: a.completedAt } : {}) })),
    decisions: doc.decisions.map(d => ({ id: d.id, question: d.question, owner: d.owner, options: d.options.map(o => ({ id: o.id, text: o.text, actionIds: [...o.actionIds] })), selectedOptionId: d.selectedOptionId, status: d.status })),
    issues: doc.issues.map(i => ({ id: i.id, type: i.type, actionId: i.actionId, description: i.description, resolution: i.resolution, status: i.status })),
    parallelCandidates: doc.parallelCandidates.map(g => ({ actionIds: [...g.actionIds], reason: g.reason })),
    history: doc.history.map(h => ({ id: h.id, type: h.type, actor: h.actor, at: h.at, actionId: h.actionId, detail: h.detail })),
    lastVisitedActionId: doc.lastVisitedActionId,
  };
}

export function actionContextPath(doc: ArmDocument, targetId: string): { id: string; text: string; context: string }[] {
  const path: { id: string; text: string; context: string }[] = [];
  const seen = new Set<string>();
  let action = doc.actions.find(a => a.id === targetId);
  while (action && !seen.has(action.id)) {
    seen.add(action.id);
    path.push({ id: action.id, text: action.text, context: action.context ?? "" });
    action = action.parentId ? doc.actions.find(a => a.id === action!.parentId) : undefined;
  }
  return path.reverse();
}

export function actionState(action: ArmAction, doc: ArmDocument): string {
  if (action.progress === "done" || action.progress === "not_applicable" || action.progress === "blocked" || action.progress === "in_progress") return action.progress;
  if (action.condition) {
    const decision = doc.decisions.find(d => d.id === action.condition!.decisionId);
    if (!decision?.selectedOptionId) return "waiting for decision";
    if (decision.selectedOptionId !== action.condition.optionId) return "not_applicable";
  }
  if (action.waitsForDecisionIds.some(id => !doc.decisions.find(d => d.id === id)?.selectedOptionId)) return "waiting for decision";
  if (action.dependsOn.some(id => !["done", "not_applicable"].includes(doc.actions.find(a => a.id === id)?.progress || ""))) return "waiting for prerequisite";
  if (doc.issues.some(i => i.actionId === action.id && i.status === "active")) return "blocked";
  if (action.effectiveGrain === "coarse") return doc.actions.some(a => a.parentId === action.id) ? "container" : "needs expansion";
  return "ready";
}

export function applyGeneration(doc: ArmDocument, g: Generation): ArmDocument {
  const target = doc.actions.find(a => a.id === g.targetActionId);
  if (!target || !Array.isArray(g.actions) || g.actions.length < 1 || g.actions.some(a => a.parentId !== target.id || !a.id.startsWith(target.id + ".") || !a.text?.trim() || !["coarse", "fine"].includes(a.proposedGrain) || !Number.isInteger(a.estimate?.minutes) || a.estimate.minutes < 1 || !Array.isArray(a.dependsOn))) throw new Error("Invalid generation proposal.");
  if (doc.actions.some(a => a.parentId === target.id)) throw new Error("This action already has children.");
  const known = new Set([...doc.actions.map(a => a.id), ...g.actions.map(a => a.id)]);
  if (known.size !== doc.actions.length + g.actions.length || g.actions.some(a => a.dependsOn.some(id => !known.has(id) || id === a.id))) throw new Error("Proposal contains duplicate IDs or invalid prerequisites.");
  const actions: ArmAction[] = g.actions.map((a, index) => ({ id: a.id, parentId: a.parentId, order: index + 1, text: a.text, context: "", modelProposedGrain: a.proposedGrain, userGrainOverride: null, effectiveGrain: a.proposedGrain, estimate: { ...a.estimate, source: "chatgpt" }, dependsOn: a.dependsOn, waitsForDecisionIds: a.waitsForDecisionIds || [], condition: a.condition || null, progress: "not_started" }));
  const next: ArmDocument = { ...doc, actions: [...doc.actions.map(a => a.id === target.id ? { ...a, estimate: { ...g.targetEstimate, source: "chatgpt" } } : a), ...actions], decisions: [...doc.decisions, ...g.decisions.map(d => ({ ...d, selectedOptionId: null, status: "open" }))], issues: [...doc.issues, ...g.issues.map(i => ({ ...i, status: "potential" as const }))], parallelCandidates: [...doc.parallelCandidates, ...g.parallelCandidates] };
  if (!validateDocument(next)) throw new Error("Proposal would create an invalid action graph.");
  return next;
}
