import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const COOKIE = "creativeops_supabase_access";
const COUNTRY = /^[A-Z]{2}$/;

async function session(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user) return { response: NextResponse.json({ error: "ابتدا وارد حساب کاربری شو." }, { status: 401 }) };
  if (!SUPABASE_URL || !SUPABASE_KEY || !token) return { response: NextResponse.json({ error: "تنظیمات پایگاه داده کامل نیست." }, { status: 503 }) };
  return { user, token };
}
async function db(token: string, path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SUPABASE_KEY!, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store"
  });
}
export async function GET(request: NextRequest) {
  const auth = await session(request);
  if ("response" in auth) return auth.response;
  const [recordsResponse, contextResponse] = await Promise.all([
    db(auth.token, "kyc_platform_intelligence?select=record&order=updated_at.desc&limit=500"),
    db(auth.token, "kyc_user_context?select=residence_country,citizenship_country,payout_country&limit=1")
  ]);
  if (!recordsResponse.ok || !contextResponse.ok) return NextResponse.json({ error: "خواندن اطلاعات KYC انجام نشد." }, { status: 502 });
  const records = await recordsResponse.json();
  const contexts = await contextResponse.json();
  const row = contexts[0];
  return NextResponse.json({
    records: records.map((item: { record: unknown }) => item.record),
    context: row ? { residence: row.residence_country, citizenship: row.citizenship_country, bankCountry: row.payout_country } : null
  }, { headers: { "Cache-Control": "no-store" } });
}
export async function PUT(request: NextRequest) {
  const auth = await session(request);
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.records) || body.records.length > 500 || !body.context ||
      !COUNTRY.test(body.context.residence || "") || !COUNTRY.test(body.context.citizenship || "") ||
      !COUNTRY.test(body.context.bankCountry || "")) {
    return NextResponse.json({ error: "ساختار اطلاعات KYC معتبر نیست." }, { status: 400 });
  }
  const allowedKeys = new Set([
    "id", "platform", "url", "kyc", "kycMethods", "iranianPassport", "passportAcceptanceByCitizenship",
    "countryAccess", "countryAccessByResidence", "paymentCountryAccessByBank",
    "addressDocumentAcceptanceByResidence", "emailVerification", "phoneVerification",
    "addressVerification", "birthDateVerification", "payout", "cost", "asset", "network",
    "minimum", "fee", "evidenceUrl", "evidenceByDimension", "checkedAt"
  ]);
  const validEvidenceByDimension = (candidate: unknown) => candidate === undefined ||
    (Boolean(candidate) && typeof candidate === "object" && !Array.isArray(candidate) &&
      Object.entries(candidate as Record<string, unknown>).every(([key, value]) =>
        ["citizenship", "residence", "payout", "kyc", "address", "fees"].includes(key) &&
        typeof value === "string" && (value === "" || /^https:\/\//i.test(value))));
  const allowedRecords = body.records.filter((record: unknown) =>
    record && typeof record === "object" && !Array.isArray(record) &&
    Object.keys(record as Record<string, unknown>).every(key => allowedKeys.has(key)) &&
    validEvidenceByDimension((record as Record<string, unknown>).evidenceByDimension) &&
    ((record as Record<string, unknown>).kycMethods === undefined ||
      (Array.isArray((record as Record<string, unknown>).kycMethods) &&
       ((record as Record<string, unknown>).kycMethods as unknown[]).length <= 3 &&
       ((record as Record<string, unknown>).kycMethods as unknown[]).every(method => ["id", "address", "selfie"].includes(String(method))) &&
       new Set((record as Record<string, unknown>).kycMethods as unknown[]).size === ((record as Record<string, unknown>).kycMethods as unknown[]).length)) &&
    (typeof (record as Record<string, unknown>).evidenceUrl === "string" &&
      (((record as Record<string, unknown>).evidenceUrl as string) === "" || /^https:\/\//i.test((record as Record<string, unknown>).evidenceUrl as string))) &&
    typeof (record as Record<string, unknown>).id === "string" &&
    ((record as Record<string, unknown>).id as string).length > 0 &&
    ((record as Record<string, unknown>).id as string).length <= 120 &&
    typeof (record as Record<string, unknown>).platform === "string" &&
    ((record as Record<string, unknown>).platform as string).length <= 160 &&
    typeof (record as Record<string, unknown>).url === "string" &&
    /^https:\/\//i.test((record as Record<string, unknown>).url as string)
  );
  if (allowedRecords.length !== body.records.length || JSON.stringify(allowedRecords).length > 900_000) {
    return NextResponse.json({ error: "یکی از رکوردها معتبر نیست یا حجم داده بیش از حد مجاز است." }, { status: 400 });
  }
  const rows = allowedRecords.map((record: Record<string, unknown>) => ({
    owner_id: auth.user.id, record_id: record.id, record, updated_at: new Date().toISOString()
  }));
  if (rows.length) {
    const saved = await db(auth.token, "kyc_platform_intelligence?on_conflict=owner_id,record_id", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows)
    });
    if (!saved.ok) return NextResponse.json({ error: "ذخیره فهرست KYC انجام نشد." }, { status: 502 });
  }
  const contextSaved = await db(auth.token, "kyc_user_context?on_conflict=owner_id", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      owner_id: auth.user.id, residence_country: body.context.residence,
      citizenship_country: body.context.citizenship, payout_country: body.context.bankCountry,
      updated_at: new Date().toISOString()
    })
  });
  if (!contextSaved.ok) return NextResponse.json({ error: "ذخیره کشورها انجام نشد." }, { status: 502 });
  return NextResponse.json({ saved: true, recordCount: rows.length });
}
