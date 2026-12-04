import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isSocialProvider } from "@/lib/social-oauth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const trusted = process.env.SOCIAL_OAUTH_BASE_URL;
  if (!origin || !trusted || new URL(origin).origin !== new URL(trusted).origin) return NextResponse.json({ error: "درخواست معتبر نیست." }, { status: 403 });
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || !access) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const body = await request.json().catch(() => null) as { provider?: string } | null;
  if (!body?.provider || !isSocialProvider(body.provider)) return NextResponse.json({ error: "ارائه‌دهنده معتبر نیست." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی کامل نیست." }, { status: 503 });
  const response = await fetch(`${url}/rest/v1/social_accounts?provider=eq.${body.provider}`, {
    method: "DELETE", headers: { apikey: key, Authorization: `Bearer ${access}` }, cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "قطع اتصال انجام نشد." }, { status: 502 });
  return NextResponse.json({ disconnected: true });
}
