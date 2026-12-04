import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isSocialProvider, signOAuthState, socialConfig } from "@/lib/social-oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await context.params;
  if (!isSocialProvider(raw)) return NextResponse.json({ error: "ارائه‌دهنده اجتماعی معتبر نیست." }, { status: 404 });
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user) return NextResponse.redirect(new URL("/?tab=connections&social=login_required", request.url));

  const config = socialConfig(raw);
  if (!config.configured) return NextResponse.redirect(new URL(`/?tab=connections&social=not_configured&provider=${raw}`, request.url));

  const verifier = randomBytes(32).toString("base64url");
  const state = signOAuthState({ userId: user.id, provider: raw, exp: Date.now() + 10 * 60 * 1000, verifier });
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", config.scopes.join(raw === "tiktok" ? "," : " "));
  url.searchParams.set("state", state);
  if (raw === "youtube") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "consent");
  }
  if (raw === "tiktok") {
    url.searchParams.set("client_key", config.clientId);
    url.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
    url.searchParams.set("code_challenge_method", "S256");
  }

  const response = NextResponse.redirect(url);
  response.cookies.set("social_oauth_state", state, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600
  });
  return response;
}
