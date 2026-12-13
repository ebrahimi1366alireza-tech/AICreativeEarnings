import { NextRequest, NextResponse } from "next/server";
import { clearSupabaseSessionCookies, supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const refresh = request.cookies.get("creativeops_supabase_refresh")?.value;
  let sessionRevoked = false;

  // Revoke the server-side Supabase session before clearing the browser cookies.
  // If the access token expired, rotate the refresh token once and revoke the new session token.
  if (access) {
    const revoked = await supabaseAuthRequest("logout", {}, access).catch(() => null);
    sessionRevoked = Boolean(revoked?.ok);
  }

  if (!sessionRevoked && refresh) {
    const renewed = await supabaseAuthRequest("token?grant_type=refresh_token", { refresh_token: refresh }).catch(() => null);
    const renewedAccess = renewed?.ok ? renewed.data?.access_token : null;
    if (typeof renewedAccess === "string" && renewedAccess) {
      const revoked = await supabaseAuthRequest("logout", {}, renewedAccess).catch(() => null);
      sessionRevoked = Boolean(revoked?.ok);
    }
  }

  const response = NextResponse.json(
    { ok: true, sessionRevoked },
    { headers: { "Cache-Control": "private, no-store" } }
  );
  response.cookies.set("creativeops_google_session", "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0
  });
  clearSupabaseSessionCookies(response);
  return response;
}
