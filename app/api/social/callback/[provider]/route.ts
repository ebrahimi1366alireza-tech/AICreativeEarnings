import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { encryptSocialToken, hashOAuthNonce, readOAuthStateContext } from "@/lib/social-oauth-security.mjs";
import { consumeOAuthAttempt, saveSocialConnection } from "@/lib/social-oauth-storage.mjs";
import { exchangeSocialAuthorizationCode, fetchSocialProviderProfile, getSocialOAuthBaseUrl, getSocialOAuthProvider } from "@/lib/social-oauth-providers.mjs";
import { SOCIAL_PLATFORM_REGISTRY } from "@/lib/social-platform-registry.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function returnToApp(request: NextRequest, provider: string, result: "connected" | "error") {
  const url = new URL("/", getSocialOAuthBaseUrl());
  url.searchParams.set(result === "connected" ? "social_connected" : "social_error", provider);
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store, private");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const registered = SOCIAL_PLATFORM_REGISTRY.find(item => item.id === provider);
  if (!registered || provider === "telegram" || !registered.callback) {
    return NextResponse.json({ error: "مسیر بازگشت این سرویس پشتیبانی نمی‌شود." }, { status: 404 });
  }

  const params = request.nextUrl.searchParams;
  if (params.has("error")) return returnToApp(request, provider, "error");
  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || code.length > 4096 || state.length > 2048) {
    return returnToApp(request, provider, "error");
  }

  try {
    const stateContext = readOAuthStateContext(state, { provider });
    if (!stateContext) return returnToApp(request, provider, "error");
    const access = request.cookies.get("creativeops_supabase_access")?.value;
    const signedInUser = await getSupabaseUser(access);
    if (!access || !signedInUser || signedInUser.id !== stateContext.userId) {
      return returnToApp(request, provider, "error");
    }
    const attempt = await consumeOAuthAttempt({
      accessToken: access,
      provider,
      nonceHash: hashOAuthNonce(stateContext.nonce)
    });
    if (!attempt || attempt.userId !== stateContext.userId || attempt.provider !== provider) {
      return returnToApp(request, provider, "error");
    }

    const providerConfig = getSocialOAuthProvider(provider);
    if (!providerConfig) return returnToApp(request, provider, "error");
    const redirectUri = new URL(registered.callback, getSocialOAuthBaseUrl()).toString();
    const tokenResponse = await exchangeSocialAuthorizationCode({
      providerConfig,
      code,
      redirectUri,
      pkceVerifier: attempt.pkceVerifier || undefined
    });

    const tokenData = tokenResponse.data && typeof tokenResponse.data === "object"
      ? { ...tokenResponse, ...tokenResponse.data }
      : tokenResponse;
    const accessToken = tokenData.access_token;
    if (typeof accessToken !== "string" || !accessToken) {
      return returnToApp(request, provider, "error");
    }

    const profile = await fetchSocialProviderProfile({ providerConfig, accessToken, grantedScopes: tokenData.scope });
    const expiresIn = Number(tokenData.expires_in);
    const refreshExpiresIn = Number(tokenData.refresh_expires_in ?? tokenData.refresh_token_expires_in);
    const now = Date.now();
    await saveSocialConnection({
      accessToken: access,
      userId: attempt.userId,
      provider,
      providerAccountId: profile.id,
      accountLabel: profile.label,
      scopes: profile.scopes,
      accessTokenEncrypted: encryptSocialToken(accessToken, { userId: attempt.userId, provider }),
      refreshTokenEncrypted: typeof tokenData.refresh_token === "string"
        ? encryptSocialToken(tokenData.refresh_token, { userId: attempt.userId, provider })
        : null,
      tokenExpiresAt: Number.isFinite(expiresIn) && expiresIn > 0
        ? new Date(now + expiresIn * 1000).toISOString()
        : null,
      refreshTokenExpiresAt: Number.isFinite(refreshExpiresIn) && refreshExpiresIn > 0
        ? new Date(now + refreshExpiresIn * 1000).toISOString()
        : null
    });

    return returnToApp(request, provider, "connected");
  } catch {
    return returnToApp(request, provider, "error");
  }
}
