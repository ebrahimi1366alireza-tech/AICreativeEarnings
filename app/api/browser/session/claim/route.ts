import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { createSessionOnboardingRelayClient } from "@/lib/self-hosted-browser-relay.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const COOKIE = "creativeops_supabase_access";
const GRANT_COOKIE = "creativeops_browser_onboarding_grant";
const SESSION_ID_COOKIE = "creativeops_browser_session_id";
const SESSION_TICKET_COOKIE = "creativeops_browser_session_ticket";
const NO_STORE = { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" };

function sameOrigin(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin &&
    request.headers.get("sec-fetch-site") !== "cross-site";
}

function clearGrantCookie(response: NextResponse) {
  response.cookies.set(GRANT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/browser/session",
    maxAge: 0
  });
  return response;
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نمی‌شود." }, { status: 403, headers: NO_STORE });
  const access = request.cookies.get(COOKIE)?.value;
  const owner = access ? await getSupabaseUser(access) : null;
  if (!owner?.id) return NextResponse.json({ error: "برای ادامه ورود ابتدا وارد حساب شو." }, { status: 401, headers: NO_STORE });

  const token = request.cookies.get(GRANT_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "مجوز ادامه ورود وجود ندارد یا منقضی شده است." }, { status: 410, headers: NO_STORE });

  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "مرورگر اختصاصی هنوز به میزبان امن متصل نشده است." }, { status: 503, headers: NO_STORE });
  const result = await relay.startSession({ ownerId: owner.id, token });
  if (!result.ok) {
    const status = result.reason === "browser_relay_unavailable" ? 503 : 410;
    const response = NextResponse.json({ error: "شروع مرورگر تعاملی انجام نشد؛ مجوز ممکن است مصرف شده باشد." }, { status, headers: NO_STORE });
    return clearGrantCookie(response);
  }

  const session = result.session;
  const response = NextResponse.json({
    started: true,
    provider: session.provider,
    accountId: session.accountId,
    expiresAt: session.expiresAt,
    restored: session.restored,
    resumed: session.resumed === true,
    screenshot: session.screenshot
  }, { headers: NO_STORE });
  clearGrantCookie(response);
  const maxAge = Math.max(1, Math.min(600, Math.floor((session.expiresAt - Date.now()) / 1000)));
  response.cookies.set(SESSION_ID_COOKIE, session.sessionId, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/browser/session", maxAge
  });
  response.cookies.set(SESSION_TICKET_COOKIE, session.ticket, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/browser/session", maxAge
  });
  return response;
}
