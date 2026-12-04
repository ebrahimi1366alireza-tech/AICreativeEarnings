import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { disconnectSocialConnection } from "@/lib/social-oauth-storage.mjs";
import { getSocialOAuthBaseUrl } from "@/lib/social-oauth-providers.mjs";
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
    const disconnected = await disconnectSocialConnection({ accessToken: access, provider, providerAccountId });
    if (!disconnected) return NextResponse.json({ error: "حساب متصل پیدا نشد." }, { status: 404 });
    return NextResponse.json({ success: true, provider: disconnected.provider, status: disconnected.status }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch {
    return NextResponse.json({ error: "قطع اتصال در برنامه انجام نشد." }, { status: 503 });
  }
}
