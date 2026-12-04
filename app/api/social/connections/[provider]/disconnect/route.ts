import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { decryptSocialToken } from "@/lib/social-oauth-security.mjs";
import { disconnectSocialConnection, getSocialConnectionTokens } from "@/lib/social-oauth-storage.mjs";
import { getSocialOAuthBaseUrl, getSocialOAuthProvider, revokeSocialAccessToken } from "@/lib/social-oauth-providers.mjs";
import { SOCIAL_PLATFORM_REGISTRY } from "@/lib/social-platform-registry.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (!SOCIAL_PLATFORM_REGISTRY.some(item => item.id === provider) || provider === "telegram") {
    return NextResponse.json({ error: "این سرویس پشتیبانی نمی‌شود." }, { status: 404 });
  }

  const origin = request.headers.get("origin");
  if (!origin || origin !== getSocialOAuthBaseUrl()) {
    return NextResponse.json({ error: "درخواست با مبدأ معتبر ارسال نشده است." }, { status: 403 });
  }

  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!access || !user) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const providerAccountId = body?.providerAccountId;
  if (typeof providerAccountId !== "string" || !providerAccountId || providerAccountId.length > 256) {
    return NextResponse.json({ error: "شناسه حساب معتبر نیست." }, { status: 400 });
  }

  try {
    const connection = await getSocialConnectionTokens({ accessToken: access, provider });
    if (!connection || connection.providerAccountId !== providerAccountId) {
      return NextResponse.json({ error: "حساب متصل پیدا نشد." }, { status: 404 });
    }

    let providerRevoked = false;
    const providerConfig = getSocialOAuthProvider(provider);
    if (providerConfig && connection.accessTokenEncrypted) {
      const token = decryptSocialToken(connection.accessTokenEncrypted, { userId: user.id, provider });
      const revocation = await revokeSocialAccessToken({ providerConfig, accessToken: token });
      providerRevoked = revocation.revoked;
    }

    const disconnected = await disconnectSocialConnection({ accessToken: access, provider, providerAccountId });
    if (!disconnected) return NextResponse.json({ error: "قطع اتصال محلی انجام نشد." }, { status: 503 });
    return NextResponse.json({
      success: true,
      provider: disconnected.provider,
      status: disconnected.status,
      providerRevoked
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({
      error: "لغو دسترسی در سرویس یا پاک‌سازی اتصال کامل نشد. اتصال در برنامه حفظ شده تا امکان تلاش دوباره وجود داشته باشد."
    }, { status: 502, headers: { "Cache-Control": "no-store, private" } });
  }
}
