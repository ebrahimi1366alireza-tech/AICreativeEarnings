import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AMOUNT = /^(?:0|[1-9]\d{0,35})(?:\.\d{1,18})?$/;
const CURRENCY = /^[A-Z0-9._-]{2,20}$/;
const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
function decimalParts(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return [whole.replace(/^0+/, "") || "0", fraction.padEnd(18, "0")] as const;
}
function compareDecimals(left: string, right: string) {
  const a = decimalParts(left), b = decimalParts(right);
  if (a[0].length !== b[0].length) return a[0].length < b[0].length ? -1 : 1;
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
  if (a[1] === b[1]) return 0;
  return a[1] < b[1] ? -1 : 1;
}
function isPositive(value: string) { return /[1-9]/.test(value.replace(".", "")); }

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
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
  if (!isPositive(expectedAmount) || (paymentStatus === "received" && !isPositive(receivedAmount)) || (receivedAmount && compareDecimals(feeAmount, receivedAmount) > 0)) return NextResponse.json({ error: "مبلغ مورد انتظار یا دریافتی معتبر نیست، یا کارمزد از دریافتی بیشتر است." }, { status: 400 });
  const paymentDate = clean(body?.paymentDate, 10);
  if (paymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) return NextResponse.json({ error: "تاریخ پرداخت معتبر نیست." }, { status: 400 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const headers = { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const deliveryResponse = await fetch(`${base}/rest/v1/assistant_manual_deliveries?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&select=id&limit=1`, { headers, cache: "no-store" });
  if (!deliveryResponse.ok) return NextResponse.json({ error: "خواندن تأیید تحویل انجام نشد." }, { status: 502 });
  const deliveries = await deliveryResponse.json();
  if (!Array.isArray(deliveries) || !deliveries[0]?.id) return NextResponse.json({ error: "ابتدا تحویل دستی همین تسک را ثبت کن." }, { status: 409 });
  const response = await fetch(`${base}/rest/v1/assistant_earnings_ledger?on_conflict=owner_id,delivery_id`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      owner_id: user.id, delivery_id: deliveries[0].id, currency, expected_amount: expectedAmount,
      received_amount: receivedAmount || null, fee_amount: feeAmount, payment_status: paymentStatus,
      transaction_reference: clean(body?.transactionReference, 1000), evidence_reference: clean(body?.evidenceReference, 2000),
      payment_date: paymentDate || null, notes: clean(body?.notes, 3000), verification_status: "user_attested_only", updated_at: new Date().toISOString()
    }),
    cache: "no-store"
  });
  const rows = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(rows) || !rows[0]?.id) return NextResponse.json({ error: "ثبت دفتر درآمد انجام نشد." }, { status: 503 });
  return NextResponse.json({ ok: true, earning: rows[0], paymentVerification: "user_attested_only", independentlyVerified: false, message: "اطلاعات درآمد ثبت شد؛ دریافت وجه هنوز مستقل راستی‌آزمایی نشده است." }, { headers: { "Cache-Control": "no-store" } });
}
