import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { encryptSocialToken, isSocialProvider, socialConfig, socialRedirectUrl, verifyOAuthState } from "@/lib/social-oauth";

export const runtime = "nodejs";

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; data?: { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string }; error?: string; error_description?: string };

async function exchange(provider: "instagram" | "tiktok" | "youtube", code: string, verifier: string) {
  const config = socialConfig(provider);
  const body = new URLSearchParams();
  let endpoint = "";
  if (provider === "instagram") {
    endpoint = `https://graph.facebook.com/${process.env.SOCIAL_META_GRAPH_VERSION || "v27.0"}/oauth/access_token`;
    body.set("client_id", config.clientId);
    body.set("client_secret", config.clientSecret);
    body.set("redirect_uri", config.redirectUri);
    body.set("code", code);
    const response = await fetch(`${endpoint}?${body.toString()}`, { cache: "no-store" });
    const data = await response.json() as TokenResponse;
    if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || "Meta token exchange failed");
    return { accessToken: data.access_token, refreshToken: undefined, expiresIn: data.expires_in || 0, scopes: config.scopes };
  }
  if (provider === "tiktok") {
    endpoint = "https://open.tiktokapis.com/v2/oauth/token/";
    body.set("client_key", config.clientId);
    body.set("client_secret", config.clientSecret);
    body.set("code", code);
    body.set("grant_type", "authorization_code");
    body.set("redirect_uri", config.redirectUri);
    body.set("code_verifier", verifier);
  } else {
    endpoint = "https://oauth2.googleapis.com/token";
    body.set("client_id", config.clientId);
    body.set("client_secret", config.clientSecret);
    body.set("code", code);
    body.set("grant_type", "authorization_code");
    body.set("redirect_uri", config.redirectUri);
  }
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const data = await response.json() as TokenResponse;
  const token = data.data || data;
  if (!response.ok || !token.access_token) throw new Error(data.error_description || data.error || "OAuth token exchange failed");
  return {
    accessToken: token.access_token!,
    refreshToken: token.refresh_token,
    expiresIn: token.expires_in || 0,
    scopes: typeof token.scope === "string" ? token.scope.split(/[ ,]+/).filter(Boolean) : config.scopes
  };
}

async function resolveAccount(provider: "instagram" | "tiktok" | "youtube", accessToken: string) {
  if (provider === "instagram") {
    const version = process.env.SOCIAL_META_GRAPH_VERSION || "v27.0";
    const response = await fetch(`https://graph.facebook.com/${version}/me/accounts?fields=name,instagram_business_account{id,username}&access_token=${encodeURIComponent(accessToken)}`, { cache: "no-store" });
    const data = await response.json() as { data?: Array<{ name?: string; instagram_business_account?: { id?: string; username?: string } }>; error?: { message?: string } };
    if (!response.ok) throw new Error(data.error?.message || "خواندن حساب Instagram از Meta انجام نشد.");
    const linked = data.data?.find(page => page.instagram_business_account?.id);
    if (!linked?.instagram_business_account?.id) throw new Error("حساب حرفه‌ای Instagram متصل به Facebook Page پیدا نشد. حساب را به حالت Professional تبدیل و به یک صفحه متصل کن.");
    return { id: linked.instagram_business_account.id, name: linked.instagram_business_account.username || linked.name || "Instagram account" };
  }
  if (provider === "tiktok") {
    const response = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
    const data = await response.json() as { data?: { user?: { open_id?: string; display_name?: string } }; error?: { message?: string } };
    if (!response.ok || !data.data?.user?.open_id) throw new Error(data.error?.message || "خواندن حساب TikTok انجام نشد.");
    return { id: data.data.user.open_id, name: data.data.user.display_name || "TikTok account" };
  }
  const response = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  const data = await response.json() as { items?: Array<{ id?: string; snippet?: { title?: string } }>; error?: { message?: string } };
  const channel = data.items?.[0];
  if (!response.ok || !channel?.id) throw new Error(data.error?.message || "کانال YouTube برای این حساب پیدا نشد.");
  return { id: channel.id, name: channel.snippet?.title || "YouTube channel" };
}

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider: raw } = await context.params;
  if (!isSocialProvider(raw)) return NextResponse.json({ error: "ارائه‌دهنده اجتماعی معتبر نیست." }, { status: 404 });
  const fail = (reason: string) => { const response = NextResponse.redirect(socialRedirectUrl(reason, raw)); response.cookies.set("social_oauth_state", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 }); return response; };
  const code = request.nextUrl.searchParams.get("code");
  const stateValue = request.nextUrl.searchParams.get("state") || "";
  const cookieState = request.cookies.get("social_oauth_state")?.value || "";
  const state = verifyOAuthState(stateValue);
  if (!state || state.provider !== raw || !cookieState || cookieState !== stateValue) return fail("invalid_state");
  if (request.nextUrl.searchParams.get("error")) return fail("cancelled");
  if (!code) return fail("missing_code");

  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || user.id !== state.userId) return fail("login_required");

  try {
    const tokens = await exchange(raw, code, typeof (state as { verifier?: unknown }).verifier === "string" ? (state as { verifier: string }).verifier : "");
    const account = await resolveAccount(raw, tokens.accessToken);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key || !access) throw new Error("Supabase session is unavailable");
    const expiresAt = tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000).toISOString() : null;
    const response = await fetch(`${url}/rest/v1/social_accounts?on_conflict=user_id,provider`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${access}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        user_id: user.id, provider: raw, provider_account_id: account.id, account_name: account.name,
        encrypted_access_token: encryptSocialToken(tokens.accessToken),
        encrypted_refresh_token: tokens.refreshToken ? encryptSocialToken(tokens.refreshToken) : null,
        granted_scopes: tokens.scopes, token_expires_at: expiresAt, updated_at: new Date().toISOString()
      }),
      cache: "no-store"
    });
    if (!response.ok) throw new Error("ذخیره امن اتصال اجتماعی انجام نشد. migration جدول social_accounts باید روی Supabase اعمال شود.");
    return NextResponse.redirect(socialRedirectUrl("connected", raw));
  } catch (error) {
    const url = new URL(socialRedirectUrl("error", raw));
    url.searchParams.set("reason", error instanceof Error ? error.message.slice(0, 90) : "unknown");
    const response = NextResponse.redirect(url);
    response.cookies.set("social_oauth_state", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  }
}
