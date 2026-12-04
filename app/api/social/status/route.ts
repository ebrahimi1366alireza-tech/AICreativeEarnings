import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { socialConfig } from "@/lib/social-oauth";
export const runtime = "nodejs";
const providers = ["instagram", "tiktok", "youtube"] as const;

export async function GET(request: NextRequest) {
  const configured = Object.fromEntries(providers.map(provider => [provider, socialConfig(provider).configured]));
  const access = request.cookies.get("creativeops_supabase_access")?.value, user = await getSupabaseUser(access);
  if (!user || !access) return NextResponse.json({ connected: false, configured, accounts: [], error: "برای اتصال حساب‌ها ابتدا وارد حساب AI Creative Earnings شو." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ connected: true, configured, accounts: [], error: "تنظیمات ذخیره‌سازی کامل نیست." }, { status: 503 });
  const r = await fetch(`${url}/rest/v1/social_connections?select=provider,provider_account_id,account_label,scopes,status,connected_at,token_expires_at&status=eq.connected`, { headers: { apikey: key, Authorization: `Bearer ${access}` }, cache: "no-store" });
  if (!r.ok) return NextResponse.json({ connected: true, configured, accounts: [], error: "خواندن اتصال‌های اجتماعی انجام نشد." }, { status: 502 });
  const rows = await r.json() as Array<{ provider: string }>;
  return NextResponse.json({ connected: true, configured, accounts: rows.filter(row => providers.includes(row.provider as typeof providers[number])) }, { headers: { "Cache-Control": "no-store" } });
}
