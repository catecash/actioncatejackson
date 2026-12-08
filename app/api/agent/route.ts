import { NextRequest, NextResponse } from "next/server";
import { validateAgentProposal } from "../../../lib/agent";

export const dynamic = "force-dynamic";

const string = { type: "string" };
const nullable = (value: unknown) => ({ anyOf: [value, { type: "null" }] });
const operationProperties = {
  kind: { type: "string", enum: ["add_child", "update_action", "add_dependency", "remove_dependency"] },
  targetActionId: string,
  text: nullable(string),
  context: nullable(string),
  grain: nullable({ type: "string", enum: ["coarse", "fine"] }),
  progress: nullable({ type: "string", enum: ["not_started", "in_progress", "blocked", "done", "not_applicable"] }),
  estimateMinutes: nullable({ type: "integer" }),
  estimateAssumptions: nullable(string),
  prerequisiteActionId: nullable(string),
};
const schema = {
  type: "object", additionalProperties: false, required: ["summary", "operations", "questions"],
  properties: {
    summary: string,
    operations: { type: "array", items: { type: "object", additionalProperties: false, required: Object.keys(operationProperties), properties: operationProperties } },
    questions: { type: "array", items: string },
  },
};

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && origin !== new URL(request.url).origin && (!host || origin !== `${request.nextUrl.protocol}//${host}`)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers });
    const apiKey = request.cookies.get("arm_openai_api_key")?.value;
    if (!apiKey) return NextResponse.json({ error: "Save your OpenAI API key at the top of the page first." }, { status: 401, headers });
    const body = await request.json();
    const { goal, scopeActionId, instruction, contextPath, actions, decisions, issues, model } = body;
    if (typeof goal !== "string" || typeof scopeActionId !== "string" || typeof instruction !== "string" || !instruction.trim() || instruction.length > 5000 || !Array.isArray(contextPath) || !Array.isArray(actions) || actions.length > 500 || !Array.isArray(decisions) || !Array.isArray(issues) || !actions.some((action: { id?: string }) => action.id === scopeActionId)) return NextResponse.json({ error: "Choose a branch and enter an instruction." }, { status: 400, headers });
    const chosenModel = typeof model === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(model) ? model : "gpt-4.1-mini";
    const input = JSON.stringify({ goal, scopeActionId, instruction, contextPath, actions, decisions, issues });
    const upstream = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: chosenModel, store: false, instructions: "You are an action-tree editing agent. Propose changes only within scopeActionId and its descendants. Existing action IDs must remain stable. You may add a direct child to an existing action, update an existing action's text/context/grain/progress/estimate, or add/remove a prerequisite. For add_child, provide text and grain; all unrelated fields must be null. For update_action, provide only the fields to change; null means unchanged. For add_dependency or remove_dependency, provide prerequisiteActionId and set unrelated fields null. New child IDs are assigned by the app, so do not reference new children in later operations. Do not mark a coarse parent done while required descendants are unfinished. If a user decision, unsupported edit, or missing information is needed, ask in questions and omit that operation. Return a concise summary and a small, reviewable operation list. The user will review before changes are applied.", input, text: { format: { type: "json_schema", name: "arm_agent_edits", strict: true, schema } } }), cache: "no-store" });
    if (!upstream.ok) return NextResponse.json({ error: upstream.status === 401 ? "OpenAI rejected the API key." : `OpenAI returned HTTP ${upstream.status}.` }, { status: 502, headers });
    const response = await upstream.json();
    const content = response.output?.flatMap((output: { content?: { type: string; text?: string }[] }) => output.content || []).find((part: { type: string }) => part.type === "output_text")?.text;
    if (typeof content !== "string") return NextResponse.json({ error: "The agent returned no usable proposal." }, { status: 502, headers });
    const proposal: unknown = JSON.parse(content);
    if (!validateAgentProposal(proposal)) return NextResponse.json({ error: "The agent proposal was invalid; no actions changed." }, { status: 502, headers });
    return NextResponse.json(proposal, { headers });
  } catch {
    return NextResponse.json({ error: "The agent request could not be processed." }, { status: 400, headers });
  }
}
