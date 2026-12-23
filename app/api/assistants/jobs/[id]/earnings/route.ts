import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isAssistantOwner } from "@/lib/assistant-owner.mjs";
import { auditEarning } from "@/lib/earnings-auditor.mjs";
import { resolveOwnedDeliverable } from "@/lib/assistant-deliverable.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AMOUNT = /^(?:0|[1-9]\d{0,35})(?:\.\d{1,18})?$/;
const CURRENCY = /^[A-Z0-9._-]{2,20}$/;
const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  if (!isAssistantOwner(user)) return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "شناسه تسک معتبر نیست." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const currency = clean(body?.currency, 20).toUpperCase();
  const expectedAmount = String(body?.expectedAmount ?? "").trim();
  const receivedAmount = String(body?.receivedAmount ?? "").trim();
  const feeAmount = String(body?.feeAmount ?? "0").trim() || "0";
  const paymentStatus = body?.paymentStatus;
  if (!CURRENCY.test(currency) || !AMOUNT.test(expectedAmount) ||
      !AMOUNT.test(feeAmount) || (receivedAmount && !AMOUNT.test(receivedAmount)) ||
      !["pending", "received", "disputed", "refunded"].includes(paymentStatus) ||
      (paymentStatus === "received" && (!receivedAmount || !AMOUNT.test(receivedAmount)))) {
    return NextResponse.json({ error: "ارز، مبلغ یا وضعیت پرداخت معتبر نیست." }, { status: 400 });
  }
  const paymentDate = clean(body?.paymentDate, 10);
  if (paymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return NextResponse.json({ error: "تاریخ پرداخت معتبر نیست." }, { status: 400 });
  if (paymentDate) {
    const [year, month, day] = paymentDate.split("-").map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
      return NextResponse.json({ error: "تاریخ پرداخت معتبر نیست." }, { status: 400 });
    }
  }
  const transactionReference = clean(body?.transactionReference, 1000);
  const evidenceReference = clean(body?.evidenceReference, 2000);
  const notes = clean(body?.notes, 3000);
  const audited = auditEarning({
    source: "manual delivery",
    orderId: id,
    currency,
    expectedAmount,
    paymentStatus,
    receivedAmount,
    feeAmount,
    transactionReference,
    evidenceReference,
    paymentDate,
    notes
  });
  if (audited.missing.length || audited.status === "review_required" || (paymentStatus === "received" && !/[1-9]/.test(receivedAmount.replace(".", "")))) return NextResponse.json({ error: "مبلغ مورد انتظار یا دریافتی معتبر نیست، یا کارمزد از دریافتی بیشتر است." }, { status: 400 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const headers = { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const jobResponse = await fetch(`${base}/rest/v1/assistant_jobs?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id,status,result,payload&limit=1`, { headers, cache: "no-store" });
  if (!jobResponse.ok) return NextResponse.json({ error: "خواندن تسک انجام نشد." }, { status: 502 });
  const jobs = await jobResponse.json().catch(() => null);
  if (!Array.isArray(jobs) || !jobs[0]) return NextResponse.json({ error: "تسک پیدا نشد." }, { status: 404 });
  const deliverable = await resolveOwnedDeliverable({ base, headers, ownerId: user.id, job: jobs[0] });
  if (!deliverable.ok) return NextResponse.json({ error: deliverable.error }, { status: deliverable.status });
  if (deliverable.deliveryEligible === false) return NextResponse.json({ error: "طرح تولید ویدئو/صدا فایل نهایی قابل تحویل یا ثبت درآمد نیست." }, { status: 409 });
  const artifactSha256 = deliverable.artifactSha256;
  const reviewResponse = await fetch(`${base}/rest/v1/assistant_deliverable_reviews?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&artifact_sha256=eq.${artifactSha256}&decision=eq.approved_for_manual_delivery&select=id&limit=1`, { headers, cache: "no-store" });
  if (!reviewResponse.ok) return NextResponse.json({ error: "خواندن تأیید انسانی انجام نشد." }, { status: 502 });
  const reviews = await reviewResponse.json();
  if (!Array.isArray(reviews) || !reviews.length) return NextResponse.json({ error: "تأیید انسانی برای نسخه فعلی خروجی پیدا نشد." }, { status: 409 });
  const deliveryResponse = await fetch(`${base}/rest/v1/assistant_manual_deliveries?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&artifact_sha256=eq.${artifactSha256}&delivery_status=eq.user_confirmed_manual_delivery&select=id&limit=1`, { headers, cache: "no-store" });
  if (!deliveryResponse.ok) return NextResponse.json({ error: "خواندن تأیید تحویل انجام نشد." }, { status: 502 });
  const deliveries = await deliveryResponse.json();
  if (!Array.isArray(deliveries) || !deliveries[0]?.id) return NextResponse.json({ error: "ابتدا تحویل دستی نسخه فعلی همین تسک را ثبت کن." }, { status: 409 });
  const response = await fetch(`${base}/rest/v1/assistant_earnings_ledger?on_conflict=owner_id,delivery_id`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      owner_id: user.id, delivery_id: deliveries[0].id, currency, expected_amount: expectedAmount,
      received_amount: receivedAmount || null, fee_amount: feeAmount, payment_status: paymentStatus,
      transaction_reference: transactionReference, evidence_reference: evidenceReference,
      payment_date: paymentDate || null, notes, verification_status: "user_attested_only", updated_at: new Date().toISOString()
    }),
    cache: "no-store"
  });
  const rows = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(rows) || !rows[0]?.id) return NextResponse.json({ error: "ثبت دفتر درآمد انجام نشد." }, { status: 503 });
  return NextResponse.json({
    ok: true,
    earning: rows[0],
    audit: {
      status: audited.status,
      netReceivedAmount: audited.netReceivedAmount,
      difference: audited.difference,
      referenceRecorded: audited.referenceRecorded,
      referenceVerification: audited.referenceVerification,
      followUpDraft: audited.followUpDraft
    },
    paymentVerification: "user_attested_only",
    independentlyVerified: false,
    message: audited.status === "amount_mismatch"
      ? "درآمد ثبت شد، اما مبلغ خالص دریافتی با مبلغ مورد انتظار اختلاف دارد؛ این پرداخت فقط به اظهار کاربر ثبت شده است."
      : "اطلاعات درآمد ثبت شد؛ دریافت وجه هنوز مستقل راستی‌آزمایی نشده است."
  }, { headers: { "Cache-Control": "no-store" } });
}
