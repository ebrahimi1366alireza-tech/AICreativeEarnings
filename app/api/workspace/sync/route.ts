import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

async function authenticatedUser(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  if (!access) return null;
  const result = await supabaseAuthRequest("user", undefined, access).catch(() => null);
  if (!result?.ok || !result.data?.id) return null;
  return { id: String(result.data.id), email: String(result.data.email || "").toLowerCase(), access };
}

function isJobIntelligenceOwner(user: { email: string }) {\n  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();\n  return Boolean(ownerEmail && user.email && user.email === ownerEmail);\n}

function supabaseHeaders(access: string) {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error("Supabase is not configured");
  return { apikey: key, Authorization: `Bearer ${access}`, "Content-Type": "application/json" };
}

export async function GET(request: NextRequest) {
  const user = await authenticatedUser(request);
  if (!user) return NextResponse.json({ error: "برای همگام‌سازی ابتدا وارد حساب شو." }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 });
  const response = await fetch(`${base}/rest/v1/workspace_state?select=data,updated_at&owner_id=eq.${encodeURIComponent(user.id)}`, {
    headers: supabaseHeaders(user.access), cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "خواندن اطلاعات ابری ناموفق بود." }, { status: 502 });
  const rows = await response.json();
  const data = rows?.[0]?.data ?? null;
  if (data && typeof data === "object" && !Array.isArray(data) && !isJobIntelligenceOwner(user)) {
    delete (data as Record<string, unknown>).jobProfile;
  }
  return NextResponse.json({ data, updatedAt: rows?.[0]?.updated_at ?? null }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const user = await authenticatedUser(request);
  if (!user) return NextResponse.json({ error: "برای همگام‌سازی ابتدا وارد حساب شو." }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "داده ارسالی معتبر نیست." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "ساختار پشتیبان معتبر نیست." }, { status: 400 });
  const data = body as Record<string, unknown>;
  const allowed = ["opportunities", "assistantRuns", "deliveries", "income", "wallet", "kycRecords", "kycResidence", "kycCitizenship", "kycBankCountry", "jobProfile"];
  if (Object.prototype.hasOwnProperty.call(data, "jobProfile") && !isJobIntelligenceOwner(user)) {
    return NextResponse.json({ error: "ذخیره پروفایل کاریابی فقط برای حساب مالک مجاز است." }, { status: 403 });
  }
  if (Object.keys(data).some(key => !allowed.includes(key)) ||
      !Array.isArray(data.opportunities) || !Array.isArray(data.deliveries) ||
      (data.assistantRuns !== undefined && (!Array.isArray(data.assistantRuns) || data.assistantRuns.length > 50 || data.assistantRuns.some(item => !item || typeof item !== "object" || JSON.stringify(item).length > 500000))) ||
      !Array.isArray(data.income) || !data.wallet || typeof data.wallet !== "object" || Array.isArray(data.wallet) ||
      (data.kycRecords !== undefined && !Array.isArray(data.kycRecords)) ||
      (data.kycResidence !== undefined && typeof data.kycResidence !== "string") ||
      (data.kycCitizenship !== undefined && typeof data.kycCitizenship !== "string") ||
      (data.kycBankCountry !== undefined && typeof data.kycBankCountry !== "string") ||
      (data.jobProfile !== undefined && (!data.jobProfile || typeof data.jobProfile !== "object" || Array.isArray(data.jobProfile) || JSON.stringify(data.jobProfile).length > 50000))) {
    return NextResponse.json({ error: "ساختار اطلاعات فضای کاری کامل نیست." }, { status: 400 });
  }
  const response = await fetch(`${base}/rest/v1/workspace_state?on_conflict=owner_id`, {
    method: "POST",
    headers: { ...supabaseHeaders(user.access), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ owner_id: user.id, data, updated_at: new Date().toISOString() }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ذخیره اطلاعات ابری ناموفق بود." }, { status: 502 });
  return NextResponse.json({ saved: true, updatedAt: new Date().toISOString() });
}
