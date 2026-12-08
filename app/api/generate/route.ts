import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const str = { type: "string" };
const stringArray = { type: "array", items: str };
const object = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const array = (items: unknown) => ({ type: "array", items });
const estimate = object({ minutes: { type: "integer" }, assumptions: str });
const condition = object({ decisionId: str, optionId: str });
const action = object({ id: str, parentId: str, text: str, proposedGrain: { type: "string", enum: ["coarse", "fine"] }, estimate, dependsOn: stringArray, waitsForDecisionIds: stringArray, condition: { anyOf: [condition, { type: "null" }] } });
const option = object({ id: str, text: str, actionIds: stringArray });
const decision = object({ id: str, question: str, owner: { type: "string", enum: ["user"] }, options: array(option) });
const issue = object({ id: str, type: { type: "string", enum: ["error", "blocker"] }, actionId: str, description: str, resolution: str });
const parallelGroup = object({ actionIds: stringArray, reason: str });
const schema = {
  type: "object", additionalProperties: false,
  required: ["schemaVersion", "requestKind", "targetActionId", "targetEstimate", "actions", "decisions", "issues", "parallelCandidates", "assumptions"],
  properties: {
    schemaVersion: { type: "string", enum: ["1.0"] }, requestKind: { type: "string", enum: ["trunk", "expand"] }, targetActionId: str, targetEstimate: estimate,
    actions: array(action), decisions: array(decision), issues: array(issue), parallelCandidates: array(parallelGroup), assumptions: stringArray,
  },
};

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && origin !== new URL(request.url).origin && (!host || origin !== `${request.nextUrl.protocol}//${host}`)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers });
    const body = await request.json();
    const { model, goal, contextPath, targetAction, actions } = body;
    const apiKey = request.cookies.get("arm_openai_api_key")?.value;
    if (!apiKey) return NextResponse.json({ error: "Save your OpenAI API key at the top of the page first." }, { status: 401, headers });
    if (typeof goal !== "string" || typeof targetAction?.id !== "string" || !Array.isArray(actions) || !Array.isArray(contextPath) || contextPath.some((part: { id?: unknown; text?: unknown; context?: unknown }) => typeof part?.id !== "string" || typeof part?.text !== "string" || typeof part?.context !== "string")) return NextResponse.json({ error: "Select an action to generate." }, { status: 400, headers });
    const chosenModel = typeof model === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(model) ? model : "gpt-4.1-mini";
    const existingIds = actions.map((a: { id: string }) => a.id);
    const prompt = JSON.stringify({ goal, contextPath, targetAction, existingActions: actions.map((a: { id: string; parentId: string | null; text: string; dependsOn: string[] }) => ({ id: a.id, parentId: a.parentId, text: a.text, dependsOn: a.dependsOn })), rules: ["Use the context of the goal and every ancestor in contextPath, with targetAction context taking precedence for this branch.", "Generate direct children of targetAction only. Use IDs targetAction.id + .1, .2, etc., skipping existing IDs.", "Classify each child as coarse or fine, estimate minutes and assumptions, and mark dependencies, decisions, conditional choices, blockers, errors, and parallel candidates when relevant.", "Use existing action IDs for cross-branch prerequisites. Never introduce a dependency cycle. Return a useful but concise proposal.", "The document is user-owned and proposals will be reviewed before application."], existingIds });
    const upstream = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: chosenModel, store: false, instructions: "You generate structured action relationships. Output only the requested schema. All actions must be direct children of the target.", input: prompt, text: { format: { type: "json_schema", name: "arm_generation", strict: true, schema } } }), cache: "no-store" });
    if (!upstream.ok) return NextResponse.json({ error: upstream.status === 401 ? "OpenAI rejected the API key." : `OpenAI returned HTTP ${upstream.status}.` }, { status: 502, headers });
    const response = await upstream.json();
    const content = response.output?.flatMap((o: { content?: { type: string; text?: string }[] }) => o.content || []).find((c: { type: string }) => c.type === "output_text")?.text;
    if (typeof content !== "string") return NextResponse.json({ error: "The model returned no usable JSON proposal." }, { status: 502, headers });
    const proposal = JSON.parse(content);
    if (proposal.targetActionId !== targetAction.id || !Array.isArray(proposal.actions) || !Array.isArray(proposal.decisions) || !Array.isArray(proposal.issues) || !Array.isArray(proposal.parallelCandidates)) throw new Error("Invalid response shape");
    return NextResponse.json(proposal, { headers });
  } catch {
    return NextResponse.json({ error: "The generation request could not be processed." }, { status: 400, headers });
  }
}
