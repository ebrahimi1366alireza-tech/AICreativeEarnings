import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { createOAuthState, createPkcePair, readVerifiedOAuthState } from "@/lib/social-oauth-security.mjs";
import { createOAuthAttempt } from "@/lib/social-oauth-storage.mjs";
import { buildSocialAuthorizationUrl, getSocialOAuthBaseUrl, getSocialOAuthProvider } from "@/lib/social-oauth-providers.mjs";
import { SOCIAL_PLATFORM_REGISTRY } from "@/lib/social-platform-registry.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const registered = SOCIAL_PLATFORM_REGISTRY.find(item => item.id === provider);
  if (!registered) return NextResponse.json({ error: "این سرویس در فهرست اتصال پشتیبانی نمی‌شود." }, { status: 404 });
  if (provider === "telegram") {
    return NextResponse.json({ error: "تلگرام اتصال OAuth عمومی ندارد؛ اتصال ربات باید جداگانه و با تأیید نصب ربات انجام شود." }, { status: 400 });
  }

  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user) return NextResponse.json({ error: "برای اتصال شبکه اجتماعی ابتدا وارد حساب شو." }, { status: 401 });

  let baseUrl: string;
  try { baseUrl = getSocialOAuthBaseUrl(); }
  catch { return NextResponse.json({ error: "زیرساخت امن اتصال اجتماعی هنوز روی سرور تنظیم نشده است." }, { status: 503 }); }
  if (request.nextUrl.origin !== baseUrl) {
    return NextResponse.json({ error: "اتصال حساب فقط از دامنه اصلی برنامه مجاز است." }, { status: 403 });
  }

  const providerConfig = getSocialOAuthProvider(provider);
  if (!providerConfig) {
    return NextResponse.json({ error: "اطلاعات توسعه‌دهنده این سرویس هنوز در تنظیمات امن سرور ثبت نشده است." }, { status: 503 });
  }

  try {
    const redirectUri = new URL(registered.callback || "", getSocialOAuthBaseUrl()).toString();
    const state = createOAuthState({ provider, userId: user.id });
    const verifiedState = readVerifiedOAuthState(state, { provider, userId: user.id });
    if (!verifiedState) throw new Error("OAuth state creation failed");
    const pkce = providerConfig.pkce ? createPkcePair() : null;
    await createOAuthAttempt({
      accessToken: access,
      userId: user.id,
      provider,
      nonce: verifiedState.nonce,
      pkceVerifier: pkce?.verifier || null
    });
    const authorizationUrl = buildSocialAuthorizationUrl({ providerConfig, redirectUri, state, pkce });
    const response = NextResponse.redirect(authorizationUrl, 302);
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.json({ error: "شروع اتصال امن انجام نشد. تنظیمات سرور و کلیدهای رمزنگاری را بررسی کن." }, { status: 503 });
  }
}
