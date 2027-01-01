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

function clearSessionCookies(response: NextResponse) {
  for (const name of [SESSION_ID_COOKIE, SESSION_TICKET_COOKIE]) {
    response.cookies.set(name, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/browser/session", maxAge: 0 });
  }
  return response;
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  }
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const owner = access ? await getSupabaseUser(access) : null;
  if (!owner?.id) return NextResponse.json({ error: "نشست کاربری معتبر نیست." }, { status: 401, headers: NO_STORE });
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const ticket = request.cookies.get(SESSION_TICKET_COOKIE)?.value;
  if (!sessionId || !ticket) return clearSessionCookies(NextResponse.json({ error: "نشست مرورگر منقضی شده است." }, { status: 410, headers: NO_STORE }));
  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "میزبان مرورگر در دسترس نیست." }, { status: 503, headers: NO_STORE });
  const result = await relay.sessionScreenshot({ ownerId: owner.id, sessionId, ticket });
  if (!result.ok) {
    const expired = result.reason === "browser_relay_session_unauthorized";
    const response = NextResponse.json({ error: expired ? "نشست مرورگر منقضی شده است." : "تصویر مرورگر در دسترس نیست." }, { status: expired ? 410 : 503, headers: NO_STORE });
    return expired ? clearSessionCookies(response) : response;
  }
  return NextResponse.json({ screenshot: result.screenshot, expiresAt: result.expiresAt }, { headers: NO_STORE });
}
