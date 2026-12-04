import { NextRequest, NextResponse } from "next/server";
import { supabaseAuthRequest } from "@/lib/supabase-auth";

export const runtime = "nodejs";

async function authenticatedUser(request: NextRequest) {
  const access = request.cookies.get("creativeops_supabase_access")?.value;
  if (!access) return null;
  const result = await supabaseAuthRequest("user", undefined, access).catch(() => null);
  if (!result?.ok || !result.data?.id) return null;
  return { id: String(result.data.id), access };
}

const EARNINGS_AUDIT_STATUSES = new Set([
  "pending_payment", "review_required", "disputed", "refunded",
  "amount_mismatch", "received_reference_recorded", "received_unreferenced"
]);
const CURRENCY_PATTERN = /^[A-Z0-9._-]{2,20}$/;
const AUDIT_TEXT_FIELDS = [
  "source", "orderId", "currency", "expectedAmount", "receivedAmount", "feeAmount",
  "netReceivedAmount", "difference", "paymentStatus", "evidenceReference",
  "transactionReference", "referenceVerification", "paymentVerification",
  "paymentDate", "notes", "followUpDraft"
];
function isValidEarningsAuditRecord(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (typeof item.source !== "string" || !item.source.trim() || item.source.length > 500 ||
      typeof item.currency !== "string" || !CURRENCY_PATTERN.test(item.currency) ||
      typeof item.expectedAmount !== "string" || item.expectedAmount.length > 100 ||
      typeof item.status !== "string" || !EARNINGS_AUDIT_STATUSES.has(item.status) ||
      item.paymentVerification !== "user_attested_only") return false;
  if (AUDIT_TEXT_FIELDS.some(field => item[field] !== undefined && (typeof item[field] !== "string" || (item[field] as string).length > 10000))) return false;
  if (item.referenceRecorded !== undefined && typeof item.referenceRecorded !== "boolean") return false;
  if (item.paymentClaimAcceptedAsVerified !== undefined && item.paymentClaimAcceptedAsVerified !== false) return false;
  if (item.walletAccessPerformed !== undefined && item.walletAccessPerformed !== false) return false;
  if (item.blockchainLookupPerformed !== undefined && item.blockchainLookupPerformed !== false) return false;
  if (item.externalMessageSent !== undefined && item.externalMessageSent !== false) return false;
  if (item.missing !== undefined && (!Array.isArray(item.missing) || item.missing.length > 20 || item.missing.some(entry => typeof entry !== "string" || entry.length > 100))) return false;
  if (item.limitations !== undefined && (!Array.isArray(item.limitations) || item.limitations.length > 20 || item.limitations.some(entry => typeof entry !== "string" || entry.length > 1000))) return false;
  return JSON.stringify(item).length <= 50000;
}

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
  return NextResponse.json({ data: rows?.[0]?.data ?? null, updatedAt: rows?.[0]?.updated_at ?? null }, { headers: { "Cache-Control": "no-store" } });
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
  const allowed = ["opportunities", "assistantRuns", "deliveries", "income", "earningsAudit", "wallet", "kycRecords", "kycResidence", "kycCitizenship", "kycBankCountry", "socialTaskPreferences"];
  const social = data.socialTaskPreferences;
  const socialAllowedPlatforms = new Set(["instagram", "youtube", "telegram", "discord", "x", "tiktok", "facebook", "linkedin", "reddit", "pinterest"]);
  const socialAllowedActions = new Set(["follow", "join", "like", "comment", "share", "publish", "community", "referral"]);
  const validSocialPreferences = social === undefined || (
    Boolean(social) && typeof social === "object" && !Array.isArray(social) &&
    Array.isArray((social as Record<string, unknown>).platforms) &&
    ((social as Record<string, unknown>).platforms as unknown[]).length <= 10 &&
    ((social as Record<string, unknown>).platforms as unknown[]).every(value => typeof value === "string" && socialAllowedPlatforms.has(value)) &&
    Array.isArray((social as Record<string, unknown>).actions) &&
    ((social as Record<string, unknown>).actions as unknown[]).length <= 8 &&
    ((social as Record<string, unknown>).actions as unknown[]).every(value => typeof value === "string" && socialAllowedActions.has(value)) &&
    typeof (social as Record<string, unknown>).allowProofPreparation === "boolean" &&
    typeof (social as Record<string, unknown>).allowProofSubmission === "boolean"
  );
  if (Object.keys(data).some(key => !allowed.includes(key)) ||
      !Array.isArray(data.opportunities) || !Array.isArray(data.deliveries) ||
      (data.assistantRuns !== undefined && (!Array.isArray(data.assistantRuns) || data.assistantRuns.length > 50 || data.assistantRuns.some(item => !item || typeof item !== "object" || JSON.stringify(item).length > 500000))) ||
      !Array.isArray(data.income) ||
      (data.earningsAudit !== undefined && (!Array.isArray(data.earningsAudit) || data.earningsAudit.length > 1000 || !data.earningsAudit.every(isValidEarningsAuditRecord))) ||
      !data.wallet || typeof data.wallet !== "object" || Array.isArray(data.wallet) ||
      (data.kycRecords !== undefined && !Array.isArray(data.kycRecords)) ||
      (data.kycResidence !== undefined && typeof data.kycResidence !== "string") ||
      (data.kycCitizenship !== undefined && typeof data.kycCitizenship !== "string") ||
      (data.kycBankCountry !== undefined && typeof data.kycBankCountry !== "string") || !validSocialPreferences) {
    return NextResponse.json({ error: "ساختار اطلاعات فضای کاری کامل نیست." }, { status: 400 });
  }
  const updatedAt = new Date().toISOString();
  const response = await fetch(`${base}/rest/v1/workspace_state?on_conflict=owner_id`, {
    method: "POST",
    headers: { ...supabaseHeaders(user.access), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ owner_id: user.id, data, updated_at: updatedAt }),
    cache: "no-store"
  });
  if (!response.ok) return NextResponse.json({ error: "ذخیره اطلاعات ابری ناموفق بود." }, { status: 502 });
  return NextResponse.json({ saved: true, updatedAt });
}
