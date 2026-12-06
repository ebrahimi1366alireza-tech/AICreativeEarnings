import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { decryptSocialToken, encryptSocialToken } from "@/lib/social-oauth-security.mjs";
import { getSocialConnectionTokens, persistRefreshedSocialTokens } from "@/lib/social-oauth-storage.mjs";
import { getSocialOAuthBaseUrl, getSocialOAuthProvider, refreshSocialAccessToken } from "@/lib/social-oauth-providers.mjs";
import { SOCIAL_PLATFORM_REGISTRY } from "@/lib/social-platform-registry.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!SOCIAL_PLATFORM_REGISTRY.some(item => item.id === provider) || provider === "telegram") {
    return NextResponse.json({ error: "این سرویس پشتیبانی نمی‌شود." }, { status: 404 });
  }
  if (request.headers.get("origin") !== getSocialOAuthBaseUrl() || request.nextUrl.origin !== getSocialOAuthBaseUrl()) {
    return NextResponse.json({ error: "درخواست فقط از دامنه اصلی برنامه پذیرفته می‌شود." }, { status: 403 });
  }
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!access || !user) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });

  try {
    const connection = await getSocialConnectionTokens({ accessToken: access, provider });
    if (!connection) return NextResponse.json({ error: "اتصال فعالی برای این سرویس پیدا نشد." }, { status: 404 });
    const providerConfig = getSocialOAuthProvider(provider);
    if (!providerConfig) return NextResponse.json({ error: "اطلاعات توسعه‌دهنده سرویس تنظیم نشده است." }, { status: 503 });
    const refreshToken = connection.refreshTokenEncrypted
      ? decryptSocialToken(connection.refreshTokenEncrypted, { userId: user.id, provider })
      : null;
    const currentAccessToken = connection.accessTokenEncrypted
      ? decryptSocialToken(connection.accessTokenEncrypted, { userId: user.id, provider })
      : null;
    const tokenData = await refreshSocialAccessToken({ providerConfig, refreshToken, accessToken: currentAccessToken });
    if (typeof tokenData.access_token !== "string" || !tokenData.access_token) {
      throw new Error("Provider returned no access token");
    }
    const expiresIn = Number(tokenData.expires_in);
    const refreshExpiresIn = Number(tokenData.refresh_expires_in ?? tokenData.refresh_token_expires_in);
    const now = Date.now();
    await persistRefreshedSocialTokens({
      accessToken: access,
      provider,
      providerAccountId: connection.providerAccountId,
      accessTokenEncrypted: encryptSocialToken(tokenData.access_token, { userId: user.id, provider }),
      refreshTokenEncrypted: typeof tokenData.refresh_token === "string"
        ? encryptSocialToken(tokenData.refresh_token, { userId: user.id, provider })
        : null,
      tokenExpiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? new Date(now + expiresIn * 1000).toISOString() : null,
      refreshTokenExpiresAt: Number.isFinite(refreshExpiresIn) && refreshExpiresIn > 0
        ? new Date(now + refreshExpiresIn * 1000).toISOString() : null
    });
    return NextResponse.json({
      success: true,
      provider,
      tokenExpiresAt: Number.isFinite(expiresIn) && expiresIn > 0 ? new Date(now + expiresIn * 1000).toISOString() : null
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "تمدید دسترسی انجام نشد؛ ممکن است سرویس نیاز به اتصال مجدد داشته باشد." }, { status: 409 });
  }
}
