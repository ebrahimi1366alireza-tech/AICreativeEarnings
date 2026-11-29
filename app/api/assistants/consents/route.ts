import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const COOKIE = "creativeops_supabase_access";
const IDS = ["opportunity_triage","creative_production","quality_review","delivery_preparation","earnings_audit"] as const;
function headers(token: string, key: string) {
  return { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}
function config() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return base && key ? { base, key } : null;
}
export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "برای مشاهده رضایت‌ها ابتدا وارد حساب شو." }, { status: 401 });
  const cfg = config();
  if (!cfg) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });
  const response = await fetch(`${cfg.base}/rest/v1/assistant_consents?user_id=eq.${encodeURIComponent(user.id)}&select=assistant_id,granted,granted_at,updated_at`, { headers: headers(token,cfg.key), cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "خواندن وضعیت رضایت‌ها انجام نشد." }, { status: 502 });
  return NextResponse.json({ consents: await response.json() }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "برای ثبت رضایت ابتدا وارد حساب شو." }, { status: 401 });
  const raw = await request.text();
  if (raw.length > 1000) return NextResponse.json({ error: "درخواست بیش از حد بزرگ است." }, { status: 413 });
  let body: any;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 }); }
  if (!IDS.includes(body?.assistantId) || typeof body?.granted !== "boolean") return NextResponse.json({ error: "دستیار یا وضعیت رضایت معتبر نیست." }, { status: 400 });
  const cfg = config();
  if (!cfg) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });
  const granted = body.granted;
  const response = await fetch(`${cfg.base}/rest/v1/assistant_consents?on_conflict=user_id,assistant_id`, {
    method: "POST",
    headers: { ...headers(token,cfg.key), Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ user_id: user.id, assistant_id: body.assistantId, granted, granted_at: granted ? new Date().toISOString() : null, updated_at: new Date().toISOString() }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ذخیره وضعیت رضایت در حساب انجام نشد." }, { status: 502 });
  return NextResponse.json({ ok: true, consent: (await response.json())?.[0] }, { headers: { "Cache-Control": "no-store" } });
}
