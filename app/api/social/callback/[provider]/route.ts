import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { decryptSocialToken, encryptSocialToken, hashOAuthState, isSocialProvider, socialConfig, socialRedirectUrl } from "@/lib/social-oauth";
export const runtime = "nodejs";
type Token = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; data?: { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string } };

function redirect(provider: "instagram" | "facebook" | "tiktok" | "youtube", result: string) {
  const response = NextResponse.redirect(socialRedirectUrl(result, provider));
  response.cookies.set(`social_oauth_state_${provider}`, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
async function rpc(access: string, name: string, payload: object) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("supabase_not_configured");
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
  if (!response.ok) throw new Error(`${name}_failed`);
  return response.json();
}
async function exchange(provider: "instagram" | "facebook" | "tiktok" | "youtube", code: string, verifier: string) {
  const c = socialConfig(provider), body = new URLSearchParams();
  if (provider === "instagram" || provider === "facebook") {
    body.set("client_id", c.clientId); body.set("client_secret", c.clientSecret); body.set("redirect_uri", c.redirectUri); body.set("code", code);
    const r = await fetch(`https://graph.facebook.com/${process.env.SOCIAL_META_GRAPH_VERSION || "v27.0"}/oauth/access_token?${body}`, { cache: "no-store" });
    const d = await r.json() as Token; if (!r.ok || !d.access_token) throw new Error("meta_token_exchange_failed");
    const longLived = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: c.clientId, client_secret: c.clientSecret, fb_exchange_token: d.access_token });
    const extended = await fetch(`https://graph.facebook.com/${process.env.SOCIAL_META_GRAPH_VERSION || "v27.0"}/oauth/access_token?${longLived}`, { cache: "no-store" });
    const longToken = await extended.json() as Token;
    if (!extended.ok || !longToken.access_token) throw new Error("meta_long_lived_token_exchange_failed");
    return { access: longToken.access_token, refresh: undefined, expires: longToken.expires_in || d.expires_in || 0, scopes: c.scopes };
  }
  if (provider === "tiktok") {
    body.set("client_key", c.clientId); body.set("client_secret", c.clientSecret); body.set("code", code); body.set("grant_type", "authorization_code"); body.set("redirect_uri", c.redirectUri); body.set("code_verifier", verifier);
    const r = await fetch("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
    const d = await r.json() as Token, t = d.data || d; if (!r.ok || !t.access_token) throw new Error("tiktok_token_exchange_failed");
    return { access: t.access_token, refresh: t.refresh_token, expires: t.expires_in || 0, scopes: typeof t.scope === "string" ? t.scope.split(/[ ,]+/).filter(Boolean) : c.scopes };
  }
  body.set("client_id", c.clientId); body.set("client_secret", c.clientSecret); body.set("code", code); body.set("grant_type", "authorization_code"); body.set("redirect_uri", c.redirectUri);
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const d = await r.json() as Token; if (!r.ok || !d.access_token) throw new Error("google_token_exchange_failed");
  return { access: d.access_token, refresh: d.refresh_token, expires: d.expires_in || 0, scopes: typeof d.scope === "string" ? d.scope.split(" ").filter(Boolean) : c.scopes };
}
async function account(provider: "instagram" | "facebook" | "tiktok" | "youtube", token: string): Promise<{ id: string; label: string; accessToken?: string }> {
  if (provider === "facebook") {
    const v = process.env.SOCIAL_META_GRAPH_VERSION || "v27.0";
    const r = await fetch(`https://graph.facebook.com/${v}/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
    const d = await r.json() as { data?: Array<{ id?: string; name?: string; access_token?: string }> };
    const page = d.data?.[0];
    if (!r.ok || !page?.id) throw new Error("facebook_page_unavailable");
    return { id: page.id, label: page.name || "Facebook Page", accessToken: page.access_token || token };
  }
  if (provider === "instagram") {
    const v = process.env.SOCIAL_META_GRAPH_VERSION || "v27.0";
    const r = await fetch(`https://graph.facebook.com/${v}/me/accounts?fields=name,access_token,instagram_business_account{id,username}&access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
    const d = await r.json() as { data?: Array<{ name?: string; access_token?: string; instagram_business_account?: { id?: string; username?: string } }> };
    const page = d.data?.find(x => x.instagram_business_account?.id);
    if (!r.ok || !page?.instagram_business_account?.id) throw new Error("instagram_professional_account_not_found");
    return { id: page.instagram_business_account.id, label: page.instagram_business_account.username || page.name || "Instagram", accessToken: page.access_token || token };
  }
  if (provider === "tiktok") {
    const r = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const d = await r.json() as { data?: { user?: { open_id?: string; display_name?: string } } };
    if (!r.ok || !d.data?.user?.open_id) throw new Error("tiktok_profile_unavailable");
    return { id: d.data.user.open_id, label: d.data.user.display_name || "TikTok" };
  }
  const r = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  const d = await r.json() as { items?: Array<{ id?: string; snippet?: { title?: string } }> };
  if (!r.ok || !d.items?.[0]?.id) throw new Error("youtube_channel_unavailable");
  return { id: d.items[0].id, label: d.items[0].snippet?.title || "YouTube" };
}

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await context.params;
  if (!isSocialProvider(raw)) return NextResponse.json({ error: "ارائه‌دهنده معتبر نیست." }, { status: 404 });
  const provider = raw, state = request.nextUrl.searchParams.get("state") || "";
  if (!state || state !== request.cookies.get(`social_oauth_state_${provider}`)?.value) return redirect(provider, "invalid_state");
  if (request.nextUrl.searchParams.get("error")) return redirect(provider, "cancelled");
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return redirect(provider, "missing_code");
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || !access) return redirect(provider, "login_required");
  try {
    const rows = await rpc(access, "consume_social_oauth_attempt", { p_provider: provider, p_state_nonce_hash: hashOAuthState(state) }) as Array<{ owner_id: string; encrypted_pkce_verifier: Parameters<typeof decryptSocialToken>[0] | null }>;
    const attempt = Array.isArray(rows) ? rows[0] : null;
    if (!attempt || attempt.owner_id !== user.id) return redirect(provider, "invalid_state");
    const verifier = attempt.encrypted_pkce_verifier ? decryptSocialToken(attempt.encrypted_pkce_verifier) : "";
    const tokens = await exchange(provider, code, verifier);
    const profile = await account(provider, tokens.access);
    const expires = tokens.expires ? new Date(Date.now() + tokens.expires * 1000).toISOString() : null;
    await rpc(access, "save_social_connection", {
      p_provider: provider, p_provider_account_id: profile.id, p_account_label: profile.label, p_scopes: tokens.scopes,
      p_access_token_encrypted: encryptSocialToken(profile.accessToken || tokens.access),
      p_refresh_token_encrypted: tokens.refresh ? encryptSocialToken(tokens.refresh) : null,
      p_token_expires_at: expires, p_refresh_token_expires_at: null
    });
    return redirect(provider, "connected");
  } catch (error) {
    return redirect(provider, error instanceof Error ? error.message.slice(0, 90) : "oauth_error");
  }
}
