import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const name = "arm_openai_api_key";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return !origin || origin === new URL(request.url).origin || (host !== null && origin === `${request.nextUrl.protocol}//${host}`);
}

export async function GET(request: NextRequest) {
  return NextResponse.json({ configured: Boolean(request.cookies.get(name)?.value) }, { headers });
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers });
  let apiKey: unknown;
  try { apiKey = (await request.json()).apiKey; }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers }); }
  if (typeof apiKey !== "string" || !apiKey.startsWith("sk-") || apiKey.length > 4096) {
    return NextResponse.json({ error: "Enter a valid OpenAI API key." }, { status: 400, headers });
  }
  const response = NextResponse.json({ configured: true }, { headers });
  response.cookies.set(name, apiKey, { httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:", path: "/api", maxAge: 60 * 60 * 24 * 30 });
  return response;
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers });
  const response = NextResponse.json({ configured: false }, { headers });
  response.cookies.set(name, "", { httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:", path: "/api", maxAge: 0 });
  return response;
}
