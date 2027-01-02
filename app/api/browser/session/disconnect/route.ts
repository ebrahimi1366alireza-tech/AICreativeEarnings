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
const SCOPE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function clearSessionCookies(response: NextResponse) {
  for (const name of [SESSION_ID_COOKIE, SESSION_TICKET_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/api/browser/session", maxAge: 0
    });
  }
  return response;
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403, headers: NO_STORE });
  }
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const owner = access ? await getSupabaseUser(access) : null;
  if (!owner?.id) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });

  let payload: unknown;
  try { payload = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE }); }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }
  const value = payload as Record<string, unknown>;
  if (Object.keys(value).sort().join(",") !== "accountId,provider" ||
      typeof value.provider !== "string" || typeof value.accountId !== "string" ||
      !SCOPE.test(value.provider) || !SCOPE.test(value.accountId)) {
    return NextResponse.json({ error: "Invalid account scope." }, { status: 400, headers: NO_STORE });
  }

  const relay = createSessionOnboardingRelayClient();
  if (!relay.configured) return NextResponse.json({ error: "Browser host unavailable." }, { status: 503, headers: NO_STORE });
  const result = await relay.revokeSession({ ownerId: owner.id, provider: value.provider, accountId: value.accountId });
  if (!result.ok) return NextResponse.json({ error: "Session revocation failed." }, { status: 503, headers: NO_STORE });
  return clearSessionCookies(NextResponse.json({ revoked: true }, { headers: NO_STORE }));
}
