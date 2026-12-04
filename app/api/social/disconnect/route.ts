import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isSocialProvider } from "@/lib/social-oauth";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin"), trusted = process.env.SOCIAL_OAUTH_BASE_URL;
  if (!origin || !trusted || new URL(origin).origin !== new URL(trusted).origin) return NextResponse.json({ error: "درخواست معتبر نیست." }, { status: 403 });
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || !access) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  const body = await request.json().catch(() => null) as { provider?: string; providerAccountId?: string } | null;
  if (!body?.provider || !isSocialProvider(body.provider) || !body.providerAccountId) return NextResponse.json({ error: "اطلاعات اتصال معتبر نیست." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی کامل نیست." }, { status: 503 });
  const r = await fetch(`${url}/rest/v1/rpc/disconnect_social_connection`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_provider: body.provider, p_provider_account_id: body.providerAccountId }), cache: "no-store" });
  if (!r.ok) return NextResponse.json({ error: "قطع اتصال انجام نشد." }, { status: 502 });
  return NextResponse.json({ disconnected: true });
}
