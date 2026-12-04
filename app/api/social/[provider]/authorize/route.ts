import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { encryptSocialToken, hashOAuthState, isSocialProvider, newOAuthState, newPkceVerifier, socialConfig } from "@/lib/social-oauth";
export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await context.params;
  if (!isSocialProvider(raw)) return NextResponse.json({ error: "ارائه‌دهنده معتبر نیست." }, { status: 404 });
  const provider = raw;
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || !access) return NextResponse.redirect(new URL("/?tab=connections&social=login_required", request.url));
  const config = socialConfig(provider);
  if (!config.configured) return NextResponse.redirect(new URL(`/?tab=connections&social=not_configured&provider=${provider}`, request.url));
  const apiUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!apiUrl || !apiKey) return NextResponse.redirect(new URL("/?tab=connections&social=error", request.url));

  const state = newOAuthState();
  const verifier = provider === "tiktok" ? newPkceVerifier() : null;
  const created = await fetch(`${apiUrl}/rest/v1/rpc/create_social_oauth_attempt`, {
    method: "POST", headers: { apikey: apiKey, Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_provider: provider, p_state_nonce_hash: hashOAuthState(state), p_encrypted_pkce_verifier: verifier ? encryptSocialToken(verifier) : null }),
    cache: "no-store"
  });
  if (!created.ok) return NextResponse.redirect(new URL("/?tab=connections&social=error", request.url));

  const target = new URL(config.authorizeUrl);
  target.searchParams.set(provider === "tiktok" ? "client_key" : "client_id", config.clientId);
  target.searchParams.set("redirect_uri", config.redirectUri);
  target.searchParams.set("response_type", "code");
  target.searchParams.set("scope", config.scopes.join(provider === "tiktok" ? "," : " "));
  target.searchParams.set("state", state);
  if (provider === "youtube") {
    target.searchParams.set("access_type", "offline");
    target.searchParams.set("include_granted_scopes", "true");
    target.searchParams.set("prompt", "consent");
  }
  if (provider === "tiktok" && verifier) {
    target.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
    target.searchParams.set("code_challenge_method", "S256");
  }
  const response = NextResponse.redirect(target);
  response.cookies.set("social_oauth_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  return response;
}
