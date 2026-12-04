import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { socialConfig } from "@/lib/social-oauth";
export const runtime = "nodejs";
const providers = ["instagram", "facebook", "tiktok", "youtube"] as const;

export async function GET(request: NextRequest) {
  const configured = Object.fromEntries(providers.map(provider => [provider, socialConfig(provider).configured]));
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  const user = await getSupabaseUser(access);
  if (!user || !access) return NextResponse.json({ connected: false, configured, accounts: [], error: "برای اتصال حساب‌ها ابتدا وارد حساب AI Creative Earnings شو." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ connected: true, configured, accounts: [], error: "تنظیمات ذخیره‌سازی کامل نیست." }, { status: 503 });
  const response = await fetch(`${url}/rest/v1/rpc/list_social_connections`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    body: "{}",
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ connected: true, configured, accounts: [], error: "خواندن اتصال‌های اجتماعی انجام نشد." }, { status: 502 });
  const rows = await response.json() as Array<{ provider: string }>;
  return NextResponse.json({ connected: true, configured, accounts: rows.filter(row => providers.includes(row.provider as typeof providers[number])) }, { headers: { "Cache-Control": "no-store" } });
}
