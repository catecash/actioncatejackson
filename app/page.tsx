"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import sample from "../examples/arm-docs-action-document.json";
import { actionContextPath, actionState, appendSubactions, applyGeneration, exportableDocument, makeDocument, validateDocument, type ArmAction, type ArmDocument, type Generation, type Grain, type Progress } from "../lib/arm";
import { parseActionList, validateMergeResult, type MergeResult } from "../lib/paste-list";
import { applyAgentProposal, validateAgentProposal, type AgentOperation, type AgentProposal } from "../lib/agent";

const sampleDocument = sample as unknown as ArmDocument;
const statuses: Progress[] = ["not_started", "in_progress", "blocked", "done", "not_applicable"];
const graphFingerprint = (document: ArmDocument) => JSON.stringify({ documentId: document.documentId, goal: document.goal, actions: document.actions, decisions: document.decisions, issues: document.issues });

export default function Home() {
  const [doc, setDoc] = useState<ArmDocument>(() => exportableDocument(structuredClone(sampleDocument)));
  const [selected, setSelected] = useState(sampleDocument.lastVisitedActionId);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [tab, setTab] = useState<"workspace" | "execution" | "decisions" | "analytics" | "agent">("workspace");
  const [agentScope, setAgentScope] = useState(sampleDocument.lastVisitedActionId);
  const [agentInstruction, setAgentInstruction] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentProposal, setAgentProposal] = useState<{ scopeId: string; fingerprint: string; result: AgentProposal } | null>(null);
  const [goalDraft, setGoalDraft] = useState("");
  const [newGoalContextDraft, setNewGoalContextDraft] = useState("");
  const [newGoalTrunkDraft, setNewGoalTrunkDraft] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);
  const [model, setModel] = useState("gpt-4.1-mini");
  const [notice, setNotice] = useState("Sample document loaded. Changes remain in this browser tab until you download JSON.");
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<Generation | null>(null);
  const [correction, setCorrection] = useState("");
  const [preview, setPreview] = useState(false);
  const [newText, setNewText] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [goalPasteText, setGoalPasteText] = useState("");
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeProposal, setMergeProposal] = useState<{ targetId: string; sourceItems: string[]; existingSnapshot: string; result: MergeResult } | null>(null);
  const [dependency, setDependency] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const documentRef = useRef(doc);
  const agentScopeRef = useRef(agentScope);
  documentRef.current = doc;
  agentScopeRef.current = agentScope;

  useEffect(() => {
    fetch("/api/key", { cache: "no-store", credentials: "same-origin" })
      .then(response => response.json())
      .then(data => setKeyConfigured(data.configured === true))
      .catch(() => setKeyConfigured(false));
  }, []);

  const selectedAction = doc.actions.find(a => a.id === selected) || doc.actions[0];
  const children = (parentId: string) => doc.actions.filter(a => a.parentId === parentId).sort((a, b) => a.order - b.order);
  const parsedItems = useMemo(() => parseActionList(pasteText), [pasteText]);
  const goalParsedItems = useMemo(() => parseActionList(goalPasteText), [goalPasteText]);
  const newGoalTrunkItems = useMemo(() => parseActionList(newGoalTrunkDraft), [newGoalTrunkDraft]);
  const ready = useMemo(() => doc.actions.filter(a => actionState(a, doc) === "ready"), [doc]);
  const waiting = useMemo(() => doc.actions.filter(a => actionState(a, doc).startsWith("waiting")), [doc]);
  const depth = Math.max(0, ...doc.actions.map(a => a.id.split(".").length - 1));
  const completed = doc.actions.filter(a => a.progress === "done").length;
  const estimated = doc.actions.filter(a => a.effectiveGrain === "fine" && a.progress !== "not_applicable").reduce((n, a) => n + a.estimate.minutes, 0);

  function change(next: ArmDocument, type: string, actionId: string, detail: string) {
    const event = { id: crypto.randomUUID(), type, actor: "user", at: new Date().toISOString(), actionId, detail };
    setDoc({ ...next, lastVisitedActionId: actionId, history: [...next.history, event] });
    setNotice(detail + " Download JSON to save this change.");
  }
  function updateAction(actionId: string, patch: Partial<ArmAction>, type: string, detail: string) {
    change({ ...doc, actions: doc.actions.map(a => a.id === actionId ? { ...a, ...patch } : a) }, type, actionId, detail);
  }
  function editContext(actionId: string, context: string) {
    setDoc(current => ({ ...current, actions: current.actions.map(action => action.id === actionId ? { ...action, context } : action) }));
    setNotice(`Context updated for ${actionId}. Download JSON to keep this change.`);
  }
  function selectAction(id: string) {
    setSelected(id); setAgentScope(id); setAgentProposal(null); setCorrection(""); setPreview(false); setProposal(null); setPasteText(""); setMergeProposal(null);
    setDoc(current => ({ ...current, lastVisitedActionId: id }));
  }
  function startGoal() {
    const goal = goalDraft.trim(); if (!goal) return;
    if (newGoalTrunkDraft.trim() && !newGoalTrunkItems.length) { setNotice("The optional trunk list has no numbered actions. Add a numbered list or clear that field."); return; }
    try {
      let next = makeDocument(goal);
      next.actions[0].context = newGoalContextDraft.trim();
      if (newGoalTrunkItems.length) next = appendSubactions(next, "A0", newGoalTrunkItems.map(text => ({ text, grain: "fine" as const, source: "user" as const })));
      next.history = [{ id: crypto.randomUUID(), type: "document_created", actor: "user", at: new Date().toISOString(), actionId: "A0", detail: `Started the goal with ${newGoalTrunkItems.length} trunk actions.` }];
      setDoc(next); setSelected("A0"); setAgentScope("A0"); setAgentInstruction(""); setAgentProposal(null); setCollapsedIds(new Set()); setGoalDraft(""); setNewGoalContextDraft(""); setNewGoalTrunkDraft(""); setProposal(null); setPasteText(""); setGoalPasteText(""); setMergeProposal(null); setTab("workspace");
      setNotice(`New goal started with ${newGoalTrunkItems.length} trunk actions. Download JSON to keep your work.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not start the goal."); }
  }
  function addChild() {
    const text = newText.trim(); if (!text) return;
    try {
      const next = appendSubactions(doc, selectedAction.id, [{ text, grain: "fine", source: "user" }]);
      const id = next.actions.at(-1)!.id;
      change(next, "action_added", id, `Added ${id}.`); setNewText(""); setSelected(id);
      setCollapsedIds(current => { const updated = new Set(current); updated.delete(selectedAction.id); return updated; });
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add action."); }
  }
  function appendPastedList(targetId: string, sourceItems: string[]) {
    if (!sourceItems.length) { setNotice("Paste a numbered list first."); return; }
    try {
      const next = appendSubactions(doc, targetId, sourceItems.map(text => ({ text, grain: "fine" as const, source: "user" as const })));
      change(next, "action_list_appended", targetId, `Added ${sourceItems.length} ${targetId === "A0" ? "trunk actions" : "subactions"} under ${targetId}.`);
      setSelected(targetId); setTab("workspace");
      setCollapsedIds(current => { const updated = new Set(current); updated.delete(targetId); return updated; });
      if (targetId === "A0") setGoalPasteText(""); else setPasteText("");
      setMergeProposal(null);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add the list."); }
  }
  async function requestListMerge(targetId: string, sourceItems: string[]) {
    const existing = children(targetId);
    const parent = doc.actions.find(a => a.id === targetId);
    if (!sourceItems.length || !existing.length || !parent) { setNotice("Paste a numbered list under an action with existing children to merge."); return; }
    if (!keyConfigured) { setNotice("Save your OpenAI API key at the top of the page first."); return; }
    sourceItems = [...sourceItems];
    const existingSnapshot = JSON.stringify(existing.map(a => ({ id: a.id, text: a.text })));
    setMergeBusy(true); setMergeProposal(null); setNotice("Comparing pasted actions with existing subactions…");
    try {
      const response = await fetch("/api/merge", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ goal: doc.goal, contextPath: actionContextPath(doc, targetId), parent: { id: parent.id, text: parent.text, context: parent.context }, sourceItems, existingChildren: existing.map(a => ({ id: a.id, text: a.text, context: a.context })), model }) });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error((result as { error?: string }).error || "Merge failed.");
      if (!validateMergeResult(result, sourceItems, existing.map(a => a.id))) throw new Error("The merge proposal was invalid.");
      setMergeProposal({ targetId, sourceItems, existingSnapshot, result });
      setNotice("Merge proposal ready. Review matches and new actions before applying.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Merge failed."); }
    finally { setMergeBusy(false); }
  }
  function applyListMerge(targetId: string, sourceItems: string[]) {
    if (!mergeProposal || mergeProposal.targetId !== targetId || JSON.stringify(sourceItems) !== JSON.stringify(mergeProposal.sourceItems) || JSON.stringify(children(targetId).map(a => ({ id: a.id, text: a.text }))) !== mergeProposal.existingSnapshot) { setNotice("The action list changed. Request a fresh merge proposal."); setMergeProposal(null); return; }
    const entries = mergeProposal.result.items.filter(item => item.existingActionId === null).sort((a, b) => a.sourceIndex - b.sourceIndex).map(item => ({ text: item.text, grain: item.proposedGrain, source: "chatgpt" as const }));
    if (!entries.length) { setNotice("Every pasted item matches an existing action; nothing was added."); setMergeProposal(null); if (targetId === "A0") setGoalPasteText(""); else setPasteText(""); return; }
    try {
      const next = appendSubactions(doc, targetId, entries);
      change(next, "action_list_merged", targetId, `Merged the list: added ${entries.length} new ${targetId === "A0" ? "trunk actions" : "subactions"} and kept existing actions unchanged.`);
      setSelected(targetId); setTab("workspace");
      setCollapsedIds(current => { const updated = new Set(current); updated.delete(targetId); return updated; });
      if (targetId === "A0") setGoalPasteText(""); else setPasteText("");
      setMergeProposal(null);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not apply the merge."); }
  }
  function addDependency() {
    const id = dependency.trim();
    if (!doc.actions.some(a => a.id === id) || id === selectedAction.id || selectedAction.dependsOn.includes(id)) { setNotice("Choose another existing action ID."); return; }
    const next = { ...doc, actions: doc.actions.map(a => a.id === selectedAction.id ? { ...a, dependsOn: [...a.dependsOn, id] } : a) };
    if (!validateDocument(next)) { setNotice("That prerequisite would create an invalid graph or cycle."); return; }
    change(next, "dependency_added", selectedAction.id, `${selectedAction.id} now waits for ${id}.`); setDependency("");
  }
  function exportJson() {
    const safe = exportableDocument({ ...doc, lastVisitedActionId: selected });
    const blob = new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `arm-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
    setNotice(`Downloaded ${anchor.download}. The API key is excluded.`);
  }
  async function importJson(file?: File) {
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!validateDocument(data)) throw new Error("Unsupported or invalid action document.");
      if (!window.confirm(`Replace the current document with “${data.goal}”? Download current changes first if needed.`)) return;
      const clean = exportableDocument(data);
      setDoc(clean); setSelected(clean.lastVisitedActionId || "A0"); setAgentScope(clean.lastVisitedActionId || "A0"); setAgentInstruction(""); setAgentProposal(null); setCollapsedIds(new Set()); setProposal(null); setPasteText(""); setGoalPasteText(""); setMergeProposal(null); setNotice(`Imported ${file.name} locally. The file was not uploaded.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not import JSON."); }
    if (fileInput.current) fileInput.current.value = "";
  }
  async function saveKey() {
    if (!keyDraft.trim()) { setNotice("Enter an OpenAI API key first."); return; }
    setKeyBusy(true);
    try {
      const response = await fetch("/api/key", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ apiKey: keyDraft.trim() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the key.");
      setKeyConfigured(true); setKeyDraft(""); setNotice("OpenAI API key saved in this browser's cookie for 30 days.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save the key."); }
    finally { setKeyBusy(false); }
  }
  async function clearKey() {
    setKeyBusy(true);
    try {
      const response = await fetch("/api/key", { method: "DELETE", credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("Could not clear the key.");
      setKeyConfigured(false); setKeyDraft(""); setNotice("Saved OpenAI API key removed from this browser.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not clear the key."); }
    finally { setKeyBusy(false); }
  }
  async function generate() {
    if (!keyConfigured) { setNotice("Save your OpenAI API key at the top of the page first."); return; }
    setBusy(true); setProposal(null); setNotice("Requesting a structured proposal…");
    try {
      const response = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ model, goal: doc.goal, contextPath: actionContextPath(doc, selectedAction.id), targetAction: selectedAction, actions: doc.actions }) });
      const data = await response.json(); if (!response.ok) { if (response.status === 401) setKeyConfigured(false); throw new Error(data.error || "Generation failed."); }
      applyGeneration(doc, data as Generation); setProposal(data as Generation); setNotice("Proposal validated. Review it before applying.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Generation failed."); }
    finally { setBusy(false); }
  }
  function acceptProposal() {
    if (!proposal) return;
    try { const next = applyGeneration(doc, proposal); change(next, "generation_applied", selected, `Added ${proposal.actions.length} generated actions beneath ${selected}.`); setProposal(null); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not apply proposal."); }
  }
  function recordAgentEvent(type: string, actor: string, scopeId: string, detail: string) {
    const event = { id: crypto.randomUUID(), type, actor, at: new Date().toISOString(), actionId: scopeId, detail };
    setDoc(current => ({ ...current, history: [...current.history, event] }));
  }
  async function askAgent() {
    const instruction = agentInstruction.trim();
    const scopeId = agentScope;
    if (!instruction) { setNotice("Tell the agent what to change first."); return; }
    if (!keyConfigured) { setNotice("Save your OpenAI API key at the top of the page first."); return; }
    const fingerprint = graphFingerprint(doc);
    setAgentBusy(true); setAgentProposal(null); setNotice(`Asking the agent to update ${scopeId}…`);
    recordAgentEvent("agent_instruction", "user", scopeId, instruction);
    try {
      const response = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ goal: doc.goal, scopeActionId: scopeId, instruction, contextPath: actionContextPath(doc, scopeId), actions: doc.actions.map(action => ({ id: action.id, parentId: action.parentId, text: action.text, context: action.context, effectiveGrain: action.effectiveGrain, progress: action.progress, dependsOn: action.dependsOn, estimate: action.estimate })), decisions: doc.decisions, issues: doc.issues, model }) });
      const result: unknown = await response.json();
      if (documentRef.current.documentId !== doc.documentId || agentScopeRef.current !== scopeId) { setNotice("The document or agent scope changed; the response was discarded."); return; }
      if (!response.ok) { if (response.status === 401) setKeyConfigured(false); throw new Error((result as { error?: string }).error || "Agent request failed."); }
      if (!validateAgentProposal(result)) throw new Error("The agent returned an invalid proposal.");
      applyAgentProposal(doc, scopeId, result);
      setAgentProposal({ scopeId, fingerprint, result });
      recordAgentEvent("agent_response", "agent", scopeId, [result.summary, ...result.operations.map(describeAgentOperation), ...result.questions.map(question => `Question: ${question}`)].join("\n"));
      setNotice(`Agent proposed ${result.operations.length} changes for ${scopeId}. Review them before applying.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Agent request failed.";
      if (documentRef.current.documentId === doc.documentId) recordAgentEvent("agent_error", "agent", scopeId, message);
      setNotice(message);
    } finally { setAgentBusy(false); }
  }
  function applyAgentChanges() {
    if (!agentProposal) return;
    if (agentProposal.scopeId !== agentScope) { setAgentProposal(null); setNotice("The agent scope changed. Ask again before applying."); return; }
    if (agentProposal.fingerprint !== graphFingerprint(doc)) { setAgentProposal(null); setNotice("The action tree changed after the agent proposal. Ask again before applying."); return; }
    try {
      const next = applyAgentProposal(doc, agentProposal.scopeId, agentProposal.result);
      const event = { id: crypto.randomUUID(), type: "agent_applied", actor: "user", at: new Date().toISOString(), actionId: agentProposal.scopeId, detail: `Applied ${agentProposal.result.operations.length} agent changes: ${agentProposal.result.summary}` };
      setDoc({ ...next, lastVisitedActionId: agentProposal.scopeId, history: [...next.history, event] });
      setSelected(agentProposal.scopeId);
      setCollapsedIds(current => { const updated = new Set(current); for (const op of agentProposal.result.operations) if (op.kind === "add_child") updated.delete(op.targetActionId); return updated; });
      setNotice(`Applied ${agentProposal.result.operations.length} agent changes. Download JSON to keep them.`);
      setAgentInstruction(""); setAgentProposal(null);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not apply agent changes."); }
  }
  function describeAgentOperation(op: AgentOperation): string {
    if (op.kind === "add_child") return `Add ${op.grain} child under ${op.targetActionId}: ${op.text}`;
    if (op.kind === "add_dependency") return `${op.targetActionId} waits for ${op.prerequisiteActionId}`;
    if (op.kind === "remove_dependency") return `Remove ${op.prerequisiteActionId} as a prerequisite of ${op.targetActionId}`;
    const changes = [op.text !== null ? `text: ${op.text}` : null, op.context !== null ? `context: ${op.context}` : null, op.grain !== null ? `grain: ${op.grain}` : null, op.progress !== null ? `progress: ${op.progress}` : null, op.estimateMinutes !== null ? `estimate: ${op.estimateMinutes} minutes` : null].filter(Boolean);
    return `Update ${op.targetActionId} — ${changes.join("; ")}`;
  }
  function chooseDecision(id: string, optionId: string) {
    const next = { ...doc, decisions: doc.decisions.map(d => d.id === id ? { ...d, selectedOptionId: optionId, status: "answered" } : d) };
    change(next, "decision_answered", selected, `Selected ${optionId} for ${id}.`);
  }
  function updateIssue(id: string, status: "potential" | "active" | "resolved") {
    change({ ...doc, issues: doc.issues.map(i => i.id === id ? { ...i, status } : i) }, "issue_updated", selected, `${id} is ${status}.`);
  }
  function changeProgress(value: Progress) {
    if (value === "done") {
      const unfinished = doc.actions.filter(a => a.id.startsWith(selected + ".") && !["done", "not_applicable"].includes(actionState(a, doc)));
      if (unfinished.length) { setNotice(`Complete or exclude ${unfinished.length} descendant actions before marking ${selected} done.`); return; }
    }
    updateAction(selected, { progress: value, completedAt: value === "done" ? new Date().toISOString() : undefined }, "progress_changed", `${selected} marked ${value}.`);
  }
  async function copyAction(action: ArmAction) {
    try {
      await navigator.clipboard.writeText(action.text);
      setNotice(`Copied ${action.id} action text to clipboard.`);
    } catch {
      setNotice(`Could not copy ${action.id}. Check clipboard access in your browser.`);
    }
  }
  function renderTree(action: ArmAction, level = 0): React.ReactNode {
    const state = actionState(action, doc);
    const subactions = children(action.id);
    const collapsed = collapsedIds.has(action.id);
    return <div key={action.id} className="tree-node" style={{ marginLeft: level * 15 }}>
      <div className="tree-row">{action.effectiveGrain === "coarse" ? <button className="tree-disclosure" type="button" disabled={subactions.length === 0} aria-label={`${collapsed ? "Expand" : "Collapse"} ${action.id} subactions`} aria-expanded={subactions.length > 0 ? !collapsed : undefined} title={subactions.length ? `${collapsed ? "Expand" : "Collapse"} subactions` : "No subactions yet"} onClick={() => setCollapsedIds(current => { const next = new Set(current); if (next.has(action.id)) next.delete(action.id); else next.add(action.id); return next; })}><svg className={collapsed ? "collapsed" : ""} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></button> : <span className="tree-disclosure-placeholder" aria-hidden="true" />}<button className={`tree-item ${selected === action.id ? "selected" : ""}`} onClick={() => selectAction(action.id)}>
        <span className="tree-id">{action.id}</span><span className="tree-text">{action.text}</span><span className={`chip ${state.replaceAll(" ", "-")}`}>{state.replaceAll("_", " ")}</span>
      </button><button className="copy-action" type="button" title={`Copy ${action.id} action text`} aria-label={`Copy ${action.id} action text`} onClick={() => copyAction(action)}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button></div>{!collapsed && subactions.map(child => renderTree(child, level + 1))}
    </div>;
  }

  function renderPasteControls(targetId: string, text: string, setText: (value: string) => void, items: string[]) {
    const trunk = targetId === "A0";
    const hasChildren = children(targetId).length > 0;
    return <>
      <h3>{trunk ? "Paste trunk actions" : "Paste a numbered action list"}</h3>
      <p className="muted small">Paste a numbered list. Text before and after it is ignored. Items become direct {trunk ? "trunk actions under the goal" : `subactions of ${targetId}`}.</p>
      <textarea className="paste-input" value={text} onChange={e => { setText(e.target.value); setMergeProposal(null); }} placeholder={"Intro text is ignored\n1. First action\n2. Second action\nClosing text is ignored"} />
      {text && <div className="paste-review"><b>{items.length ? `${items.length} actions found` : "No numbered list found"}</b>{items.length > 0 && <ol>{items.map((item, index) => <li key={index}>{item}</li>)}</ol>}</div>}
      <div className="inline paste-actions"><button className="primary" disabled={!items.length || !hasChildren} onClick={() => appendPastedList(targetId, items)}>{trunk ? "Append to trunk" : "Append to existing"}</button><button disabled={!items.length || !hasChildren || !keyConfigured || mergeBusy} onClick={() => requestListMerge(targetId, items)}>{mergeBusy ? "Comparing…" : trunk ? "Merge trunk with ChatGPT" : "Merge with ChatGPT"}</button><button disabled={!items.length} title={`Add direct ${trunk ? "trunk actions" : "subactions"} under ${targetId}`} onClick={() => appendPastedList(targetId, items)}>{trunk ? "Add trunk actions" : "Add as subactions"}</button>{text && <button onClick={() => { setText(""); setMergeProposal(null); }}>Clear list</button>}</div>
      {mergeProposal?.targetId === targetId && <div className="preview"><h4>Review merge</h4><p className="muted small">Existing actions keep their IDs and text. Only unmatched items will be added.</p><ol>{[...mergeProposal.result.items].sort((a, b) => a.sourceIndex - b.sourceIndex).map(item => <li key={item.sourceIndex}>{item.existingActionId ? <><span className="chip">Matches {item.existingActionId}</span> {mergeProposal.sourceItems[item.sourceIndex]}</> : <><span className="chip ready">Add · {item.proposedGrain}</span> {item.text}</>}</li>)}</ol><button className="primary" onClick={() => applyListMerge(targetId, items)}>Apply merge</button><button onClick={() => setMergeProposal(null)}>Discard</button></div>}
    </>;
  }

  return <main className="shell">
    <header className="topbar"><div><div className="eyebrow">action relationship management</div><h1>actioncatejackson</h1><p>Turn a goal into an executable action tree.</p></div><div className="header-actions"><button onClick={() => fileInput.current?.click()}>Import JSON</button><input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={e => importJson(e.target.files?.[0])} /><button className="primary" onClick={exportJson}>Download JSON</button></div></header>
    <section className="key-bar"><div><div className="eyebrow">OpenAI configuration</div><strong>{keyConfigured === null ? "Checking saved key…" : keyConfigured ? "API key saved" : "No API key saved"}</strong><p className="muted small">Saved in a browser cookie for 30 days. Never included in your action JSON.</p></div><label>OpenAI API key<input type="password" autoComplete="off" value={keyDraft} onChange={e => setKeyDraft(e.target.value)} onKeyDown={e => e.key === "Enter" && saveKey()} placeholder={keyConfigured ? "Enter a replacement key" : "sk-…"} /></label><button className="primary" disabled={keyBusy || !keyDraft.trim()} onClick={saveKey}>{keyBusy ? "Working…" : keyConfigured ? "Replace key" : "Save key"}</button><button disabled={keyBusy || !keyConfigured} onClick={clearKey}>Clear key</button></section>
    <section className="panel new-goal-panel">
      <h2>Start a new goal</h2>
      <p className="muted small">Create the goal and any actions you paste below without using ChatGPT. You can generate subactions later, one branch at a time, if you choose.</p>
      <label>Goal<input value={goalDraft} onChange={e => setGoalDraft(e.target.value)} placeholder="What do you want to accomplish?" /></label>
      <label>Goal context (optional)<textarea value={newGoalContextDraft} onChange={e => setNewGoalContextDraft(e.target.value)} placeholder="Background or constraints for this goal; available if you generate actions later" /></label>
      <label>Trunk action list (optional)<textarea className="paste-input" value={newGoalTrunkDraft} onChange={e => setNewGoalTrunkDraft(e.target.value)} placeholder={"1. First trunk action\n2. Second trunk action"} /></label>
      {newGoalTrunkDraft && <div className="paste-review"><b>{newGoalTrunkItems.length ? `${newGoalTrunkItems.length} trunk actions found` : "No numbered trunk actions found"}</b>{newGoalTrunkItems.length > 0 && <ol>{newGoalTrunkItems.map((text, index) => <li key={index}>{text}</li>)}</ol>}</div>}
      <div className="inline new-goal-actions"><button className="primary" disabled={!goalDraft.trim()} onClick={startGoal}>Create goal{newGoalTrunkItems.length ? ` and ${newGoalTrunkItems.length} actions` : " only"} · no ChatGPT</button><button onClick={() => { setDoc(exportableDocument(structuredClone(sampleDocument))); setSelected(sampleDocument.lastVisitedActionId); setAgentScope(sampleDocument.lastVisitedActionId); setAgentInstruction(""); setAgentProposal(null); setCollapsedIds(new Set()); setGoalDraft(""); setNewGoalContextDraft(""); setNewGoalTrunkDraft(""); setProposal(null); setPasteText(""); setGoalPasteText(""); setMergeProposal(null); setNotice("Sample document loaded."); }}>Load sample</button></div>
    </section>
    <section className="panel goal-paste-panel"><span className="eyebrow">Current goal · A0</span><h2>{doc.goal}</h2><label className="context-field">Goal context<textarea value={doc.actions.find(a => a.id === "A0")?.context ?? ""} onChange={e => editContext("A0", e.target.value)} placeholder="Background, constraints, audience, and anything ChatGPT should consider for the whole goal" /></label>{renderPasteControls("A0", goalPasteText, setGoalPasteText, goalParsedItems)}</section>
    <div className="notice" role="status">{notice}</div>
    <nav className="tabs">{(["workspace", "execution", "decisions", "analytics", "agent"] as const).map(name => <button key={name} className={tab === name ? "active" : ""} onClick={() => { setTab(name); if (name === "agent") setAgentScope(selected); }}>{name === "agent" ? "agent view" : name}</button>)}</nav>
    {tab === "workspace" && <div className="workspace"><aside className="panel tree-panel"><div className="section-title"><h2>Action tree</h2><span>{doc.actions.length} actions</span></div>{renderTree(doc.actions.find(a => a.id === "A0")!)}<p className="muted small">Select an action to author it. Coarse actions need expansion; fine actions are executable leaves.</p></aside>
      <section className="panel detail"><div className="section-title"><div><span className="eyebrow">{selectedAction.id} · {selectedAction.effectiveGrain} grained</span><h2>{selectedAction.text}</h2></div><span className={`chip ${actionState(selectedAction, doc).replaceAll(" ", "-")}`}>{actionState(selectedAction, doc).replaceAll("_", " ")}</span></div>
        {selected !== "A0" && <label className="context-field">Action context<textarea value={selectedAction.context ?? ""} onChange={e => editContext(selected, e.target.value)} placeholder="Details ChatGPT should use when expanding or merging this action" /></label>}
        <div className="grid2"><label>Progress<select value={selectedAction.progress} onChange={e => changeProgress(e.target.value as Progress)}>{statuses.map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></label>
          <label>Action grain<select value={selectedAction.effectiveGrain} onChange={e => { const grain = e.target.value as Grain; updateAction(selected, { userGrainOverride: grain, effectiveGrain: grain }, "grain_overridden", `${selected} set to ${grain} grained.`); }}><option value="coarse">coarse grained</option><option value="fine">fine grained</option></select></label></div>
        <p className="muted">Model proposed: {selectedAction.modelProposedGrain || "not generated"} · User override: {selectedAction.userGrainOverride || "none"}</p>
        <div className="grid2"><label>Estimated minutes<input type="number" min="0" value={selectedAction.estimate.minutes} onChange={e => updateAction(selected, { estimate: { ...selectedAction.estimate, minutes: Math.max(0, Number(e.target.value)), source: "user" } }, "estimate_changed", `Updated estimate for ${selected}.`)} /></label><label>Estimate assumptions<input value={selectedAction.estimate.assumptions} onChange={e => updateAction(selected, { estimate: { ...selectedAction.estimate, assumptions: e.target.value, source: "user" } }, "estimate_changed", `Updated estimate assumptions for ${selected}.`)} /></label></div>
        <div className="divider" /><h3>Dependencies</h3><p>{selectedAction.dependsOn.length ? selectedAction.dependsOn.map(id => <button key={id} className="link-chip" onClick={() => selectAction(id)}>{id} · {doc.actions.find(a => a.id === id)?.progress}</button>) : <span className="muted">No prerequisites.</span>}</p><div className="inline"><input value={dependency} onChange={e => setDependency(e.target.value)} placeholder="Prerequisite ID, e.g. A1.1" /><button onClick={addDependency}>Add dependency</button></div>
        <div className="divider" /><h3>Add a child action</h3><div className="inline"><input value={newText} onChange={e => setNewText(e.target.value)} placeholder="Describe a subaction" onKeyDown={e => e.key === "Enter" && addChild()} /><button onClick={addChild}>Add child</button></div>
        {selected !== "A0" && <><div className="divider" />{renderPasteControls(selected, pasteText, setPasteText, parsedItems)}</>}
        <div className="divider" /><h3>Correct action text</h3><textarea value={correction} onChange={e => { setCorrection(e.target.value); setPreview(false); }} placeholder="Enter corrected action text" /><div className="inline"><button onClick={() => setPreview(!!correction.trim())}>Preview correction</button>{preview && <><button className="primary" onClick={() => { updateAction(selected, { text: correction.trim() }, "text_corrected", `Corrected text for ${selected}; review its descendants and dependencies.`); setPreview(false); setCorrection(""); }}>Apply</button><button onClick={() => setPreview(false)}>Discard</button></>}</div>{preview && <div className="preview"><b>Current:</b> {selectedAction.text}<br /><b>Proposed:</b> {correction}<br /><span className="muted">Affected branch: {selectedAction.id} and {doc.actions.filter(a => a.id.startsWith(selectedAction.id + ".")).length} descendants. Descendants remain intact for review; this prototype does not regenerate them automatically.</span></div>}
        <div className="divider" /><h3>Generate direct children</h3><p className="muted small">Uses the OpenAI API key saved at the top of this page. Review generated actions before applying.</p><label>Model<input value={model} onChange={e => setModel(e.target.value)} /></label><div className="inline"><button className="primary" disabled={busy || !keyConfigured || children(selected).length > 0} onClick={generate}>{busy ? "Generating…" : "Generate proposal"}</button>{children(selected).length > 0 && <span className="muted small">Choose an unexpanded action.</span>}</div>{proposal && <div className="preview"><h4>Proposal for {proposal.targetActionId}</h4>{proposal.actions.map(a => <p key={a.id}><b>{a.id}</b> {a.text} · {a.proposedGrain} · {a.estimate.minutes} min</p>)}<p className="muted">{proposal.decisions.length} decisions · {proposal.issues.length} issues · {proposal.parallelCandidates.length} parallel groups</p><button className="primary" onClick={acceptProposal}>Apply proposal</button><button onClick={() => setProposal(null)}>Discard</button></div>}
      </section></div>}
    {tab === "execution" && <div className="columns"><section className="panel"><h2>Ready now</h2><p className="muted">Independent ready actions may run in parallel.</p>{ready.length ? ready.map(a => <button className="row-action" key={a.id} onClick={() => { selectAction(a.id); setTab("workspace"); }}><b>{a.id}</b> {a.text}<span>{a.estimate.minutes} min</span></button>) : <p>No fine-grained actions are ready.</p>}</section><section className="panel"><h2>Waiting</h2>{waiting.map(a => <div className="row" key={a.id}><b>{a.id}</b> {a.text}<span>{actionState(a, doc)}</span></div>)}<h3>Proposed parallel groups</h3>{doc.parallelCandidates.map((g, i) => <p key={i}><b>{g.actionIds.join(" + ")}</b><br /><span className="muted">{g.reason}</span></p>)}</section></div>}
    {tab === "decisions" && <div className="columns"><section className="panel"><h2>User decisions</h2>{doc.decisions.length ? doc.decisions.map(d => <div className="card" key={d.id}><b>{d.id} · {d.question}</b><div className="choice-row">{d.options.map(o => <button key={o.id} className={d.selectedOptionId === o.id ? "primary" : ""} onClick={() => chooseDecision(d.id, o.id)}>{o.text}</button>)}</div></div>) : <p>No decisions yet.</p>}</section><section className="panel"><h2>Errors & blockers</h2>{doc.issues.length ? doc.issues.map(i => <div className="card" key={i.id}><b>{i.id} · {i.type} · {i.actionId}</b><p>{i.description}</p><p className="muted">Recovery: {i.resolution}</p><select value={i.status} onChange={e => updateIssue(i.id, e.target.value as "potential" | "active" | "resolved")}><option value="potential">potential</option><option value="active">active</option><option value="resolved">resolved</option></select></div>) : <p>No issues yet.</p>}</section></div>}
    {tab === "analytics" && <div className="panel"><h2>Current document analytics</h2><div className="metrics"><div><strong>{completed}</strong><span>completed actions</span></div><div><strong>{doc.actions.length}</strong><span>total actions</span></div><div><strong>{depth}</strong><span>deepest action level</span></div><div><strong>{estimated}</strong><span>estimated leaf minutes</span></div></div><p className="muted">Timing is based on recorded events in this one document. Active work time is unavailable without work sessions.</p><h3>Recent history</h3>{[...doc.history].reverse().slice(0, 8).map(h => <div className="row" key={h.id}><span>{h.detail}</span><small>{new Date(h.at).toLocaleString()}</small></div>)}</div>}
    {tab === "agent" && <div className="workspace agent-layout">
      <aside className="panel tree-panel">
        <div className="section-title"><h2>Action tree</h2><span>{doc.actions.length} actions</span></div>
        {renderTree(doc.actions.find(a => a.id === "A0")!)}
        <p className="muted small">Select an action to set the agent&apos;s branch.</p>
      </aside>
      <section className="panel detail agent-panel">
        <h2>Agent view</h2>
        <p className="muted">Choose the part of the tree to change. The agent proposes edits; review them before applying them to your local document.</p>
        <label>Branch to update<select value={agentScope} onChange={e => selectAction(e.target.value)}>{doc.actions.map(action => <option key={action.id} value={action.id}>{action.id} · {action.text}</option>)}</select></label>
        <label>Tell the agent what to do<textarea value={agentInstruction} onChange={e => setAgentInstruction(e.target.value)} placeholder="For example: Break this action into three fine-grained subactions, estimate their time, and make the second depend on the first." /></label>
        <label>Model<input value={model} onChange={e => setModel(e.target.value)} /></label>
        <div className="inline"><button className="primary" disabled={!keyConfigured || !agentInstruction.trim() || agentBusy} onClick={askAgent}>{agentBusy ? "Working…" : "Ask agent"}</button><span className="muted small">{keyConfigured ? "Uses your saved API key" : "Save an API key above first"}</span></div>
        <p className="muted small">This prototype supports adding children and changing action text, context, grain, progress, estimates, and prerequisites. Other requests appear as questions.</p>
        {agentProposal && <div className="preview"><h3>Agent proposal for {agentProposal.scopeId}</h3><p>{agentProposal.result.summary}</p>{agentProposal.result.operations.length > 0 && <ol>{agentProposal.result.operations.map((operation, index) => <li key={index}>{describeAgentOperation(operation)}</li>)}</ol>}{agentProposal.result.questions.length > 0 && <div><b>Questions or limits</b><ul>{agentProposal.result.questions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>}<div className="inline">{agentProposal.result.operations.length > 0 && <button className="primary" onClick={applyAgentChanges}>Apply changes</button>}<button onClick={() => setAgentProposal(null)}>Discard proposal</button></div></div>}
        <div className="divider" />
        <h2>Agent conversation</h2>
        {doc.history.filter(event => event.type.startsWith("agent_")).length ? doc.history.filter(event => event.type.startsWith("agent_")).map(event => <div className="card" key={event.id}><b>{event.actor === "user" ? "You" : "Agent"} · {event.actionId}</b><p>{event.detail}</p><small className="muted">{new Date(event.at).toLocaleString()}</small></div>) : <p className="muted">No agent conversation yet. Ask the agent to edit a branch.</p>}
      </section>
    </div>}
    <footer>Local-first proof of concept · no account · no server document storage · download JSON to keep your work</footer>
  </main>;
}
