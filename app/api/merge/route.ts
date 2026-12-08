import { NextRequest, NextResponse } from "next/server";
import { validateMergeResult } from "../../../lib/paste-list";

export const dynamic = "force-dynamic";

const string = { type: "string" };
const item = {
  type: "object", additionalProperties: false,
  required: ["sourceIndex", "existingActionId", "text", "proposedGrain"],
  properties: {
    sourceIndex: { type: "integer" },
    existingActionId: { anyOf: [string, { type: "null" }] },
    text: string,
    proposedGrain: { type: "string", enum: ["coarse", "fine"] },
  },
};
const schema = { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: item } } };

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && origin !== new URL(request.url).origin && (!host || origin !== `${request.nextUrl.protocol}//${host}`)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers });
    const apiKey = request.cookies.get("arm_openai_api_key")?.value;
    if (!apiKey) return NextResponse.json({ error: "Save your OpenAI API key at the top of the page first." }, { status: 401, headers });
    const body = await request.json();
    const { goal, contextPath, parent, sourceItems, existingChildren, model } = body;
    if (typeof goal !== "string" || typeof parent?.id !== "string" || typeof parent?.text !== "string" || typeof parent?.context !== "string" || !Array.isArray(contextPath) || contextPath.some((part: { id?: unknown; text?: unknown; context?: unknown }) => typeof part?.id !== "string" || typeof part?.text !== "string" || typeof part?.context !== "string") || !Array.isArray(sourceItems) || sourceItems.length < 1 || sourceItems.length > 100 || sourceItems.some((text: unknown) => typeof text !== "string" || !text.trim() || text.length > 5000) || !Array.isArray(existingChildren) || existingChildren.length > 500 || existingChildren.some((child: { id?: unknown; text?: unknown; context?: unknown }) => typeof child?.id !== "string" || typeof child?.text !== "string" || typeof child?.context !== "string")) return NextResponse.json({ error: "Invalid action list or merge target." }, { status: 400, headers });
    const chosenModel = typeof model === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(model) ? model : "gpt-4.1-mini";
    const prompt = JSON.stringify({ goal, contextPath, parent: { id: parent.id, text: parent.text, context: parent.context }, existingChildren, sourceItems });
    const upstream = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: chosenModel, store: false, instructions: "Merge a pasted action list into the direct children of the given parent. Use the goal and ancestor context in contextPath, then the parent's and existing children's context when comparing meaning. Return exactly one item for every source item, using its zero-based sourceIndex. If a source item has the same intent as an existing child, set existingActionId to that child's ID; otherwise set it to null and provide clear action text. Preserve existing actions and IDs. Do not merge unrelated work. Classify new items as coarse or fine. Return only the schema.", input: prompt, text: { format: { type: "json_schema", name: "arm_list_merge", strict: true, schema } } }), cache: "no-store" });
    if (!upstream.ok) return NextResponse.json({ error: upstream.status === 401 ? "OpenAI rejected the API key." : `OpenAI returned HTTP ${upstream.status}.` }, { status: 502, headers });
    const response = await upstream.json();
    const content = response.output?.flatMap((o: { content?: { type: string; text?: string }[] }) => o.content || []).find((c: { type: string }) => c.type === "output_text")?.text;
    if (typeof content !== "string") return NextResponse.json({ error: "The model returned no merge proposal." }, { status: 502, headers });
    const result: unknown = JSON.parse(content);
    if (!validateMergeResult(result, sourceItems, existingChildren.map((child: { id: string }) => child.id))) return NextResponse.json({ error: "The merge proposal was invalid; no actions changed." }, { status: 502, headers });
    return NextResponse.json(result, { headers });
  } catch {
    return NextResponse.json({ error: "The merge request could not be processed." }, { status: 400, headers });
  }
}
