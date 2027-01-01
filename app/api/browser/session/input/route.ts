import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { createSessionOnboardingRelayClient } from "@/lib/self-hosted-browser-relay.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ACCESS_COOKIE = "creativeops_supabase_access";
const SESSION_ID_COOKIE = "creativeops_browser_session_id";
const SESSION_TICKET_COOKIE = "creativeops_browser_session_ticket";
const NO_STORE = { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" };
const ACTIONS = new Set(["click", "type", "key", "scroll", "navigate"]);

function clearSessionCookies(response: NextResponse) {
  for (const name of [SESSION_ID_COOKIE, SESSION_TICKET_COOKIE]) {
    response.cookies.set(name, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/browser/session", maxAge: 0 });
  }
  return response;
}

function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin &&
    request.headers.get("sec-fetch-site") !== "cross-site";
}

async function readBody(request: NextRequest) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } catch { return null; }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const owner = access ? await getSupabaseUser(access) : null;
  if (!owner?.id) return NextResponse.json({ error: "نشست کاربری معتبر نیست." }, { status: 401, headers: NO_STORE });
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const ticket = request.cookies.get(SESSION_TICKET_COOKIE)?.value;
  if (!sessionId || !ticket) return clearSessionCookies(NextResponse.json({ error: "نشست مرورگر منقضی شده است." }, { status: 410, headers: NO_STORE }));
  const body = await readBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some(key => !["action", "x", "y", "text", "key", "deltaX", "deltaY", "url"].includes(key)) ||
      !ACTIONS.has(body.action)) {
    return NextResponse.json({ error: "عملیات مرورگر معتبر نیست." }, { status: 400, headers: NO_STORE });
  }
  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "میزبان مرورگر در دسترس نیست." }, { status: 503, headers: NO_STORE });
  const result = await relay.sessionInput({
    ownerId: owner.id, sessionId, ticket, action: body.action,
    x: body.x, y: body.y, text: body.text, key: body.key,
    deltaX: body.deltaX, deltaY: body.deltaY, url: body.url
  });
  if (!result.ok) {
    const expired = result.reason === "browser_relay_session_unauthorized";
    const response = NextResponse.json({ error: expired ? "نشست مرورگر منقضی شده است." : "کنترل مرورگر در دسترس نیست." }, { status: expired ? 410 : 503, headers: NO_STORE });
    return expired ? clearSessionCookies(response) : response;
  }
  return NextResponse.json({ screenshot: result.screenshot }, { headers: NO_STORE });
}
