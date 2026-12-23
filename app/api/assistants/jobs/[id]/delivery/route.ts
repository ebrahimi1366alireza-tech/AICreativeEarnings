import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isAssistantOwner } from "@/lib/assistant-owner.mjs";
import { resolveOwnedDeliverable } from "@/lib/assistant-deliverable.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";

function headers(key: string, token: string) {
  return { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function loadOwnedJob(base: string, h: Record<string, string>, ownerId: string, id: string) {
  const response = await fetch(`${base}/rest/v1/assistant_jobs?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(ownerId)}&select=id,status,result,payload&limit=1`, { headers: h, cache: "no-store" });
  if (!response.ok) return { error: "خواندن تسک انجام نشد.", status: 502 };
  const rows = await response.json().catch(() => null);
  if (!Array.isArray(rows) || !rows.length) return { error: "تسک پیدا نشد.", status: 404 };
  const job = rows[0];
  const deliverable = await resolveOwnedDeliverable({ base, headers: h, ownerId, job });
  if (!deliverable.ok) return { error: deliverable.error, status: deliverable.status };
  return { job, artifactSha256: deliverable.artifactSha256, deliverableKind: deliverable.kind, deliveryEligible: deliverable.deliveryEligible !== false };
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  if (!isAssistantOwner(user)) return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "شناسه تسک معتبر نیست." }, { status: 400 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const h = headers(key, token);
  const loaded = await loadOwnedJob(base, h, user.id, id);
  if ("error" in loaded) return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  const [reviewResponse, deliveryResponse] = await Promise.all([
    fetch(`${base}/rest/v1/assistant_deliverable_reviews?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&artifact_sha256=eq.${loaded.artifactSha256}&select=id,decision,artifact_sha256&limit=1`, { headers: h, cache: "no-store" }),
    fetch(`${base}/rest/v1/assistant_manual_deliveries?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&artifact_sha256=eq.${loaded.artifactSha256}&select=id,delivery_status,destination_label,external_reference,proof_reference,confirmation_notes,confirmed_at&limit=1`, { headers: h, cache: "no-store" })
  ]);
  if (!reviewResponse.ok || !deliveryResponse.ok) return NextResponse.json({ error: "خواندن وضعیت تحویل انجام نشد؛ migration مربوطه باید ابتدا در محیط اجرا اعمال شود." }, { status: 503 });
  const [reviews, deliveries] = await Promise.all([reviewResponse.json(), deliveryResponse.json()]);
  const review = Array.isArray(reviews) ? reviews[0] || null : null;
  const delivery = Array.isArray(deliveries) ? deliveries[0] || null : null;
  let earnings = null;
  if (delivery?.id) {
    const earningsResponse = await fetch(`${base}/rest/v1/assistant_earnings_ledger?owner_id=eq.${encodeURIComponent(user.id)}&delivery_id=eq.${encodeURIComponent(delivery.id)}&select=id,currency,expected_amount,received_amount,fee_amount,payment_status,transaction_reference,evidence_reference,payment_date,notes,verification_status,updated_at&limit=1`, { headers: h, cache: "no-store" });
    if (!earningsResponse.ok) return NextResponse.json({ error: "خواندن دفتر درآمد انجام نشد." }, { status: 502 });
    const rows = await earningsResponse.json();
    earnings = Array.isArray(rows) ? rows[0] || null : null;
    if (!earnings) {
      const result = loaded.job.result || {};
      const draft = result.earningsDraft || result.stages?.find((stage: any) => stage.id === "earnings_audit")?.output?.structuredLedgerDraft || null;
      if (draft && typeof draft === "object") {
        earnings = {
          currency: clean(draft.currency, 20),
          expected_amount: clean(draft.expectedAmount, 40),
          received_amount: null,
          fee_amount: clean(draft.feeAmount || "0", 40),
          payment_status: "pending",
          verification_status: "user_attested_only",
          transaction_reference: "",
          evidence_reference: "",
          payment_date: null,
          notes: clean(draft.notes, 2000)
        };
      }
    }
  }
  return NextResponse.json({ ok: true, reviewApproved: review?.decision === "approved_for_manual_delivery", delivery, earnings, artifactSha256: loaded.artifactSha256, deliverableKind: loaded.deliverableKind, deliveryEligible: loaded.deliveryEligible }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(token);
  if (!user || !token) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  if (!isAssistantOwner(user)) return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });
  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "شناسه تسک معتبر نیست." }, { status: 400 });
  const body = await request.json().catch(() => null);
  if (body?.confirmed !== true) return NextResponse.json({ error: "برای ثبت تحویل، تأیید صریح کاربر لازم است." }, { status: 400 });
  const destinationLabel = clean(body.destinationLabel, 180);
  if (!destinationLabel) return NextResponse.json({ error: "نام یا کانال مقصد تحویل الزامی است." }, { status: 400 });
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const h = headers(key, token);
  const loaded = await loadOwnedJob(base, h, user.id, id);
  if ("error" in loaded) return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  if (loaded.deliveryEligible === false) return NextResponse.json({ error: "طرح تولید ویدئو/صدا فایل نهایی قابل تحویل نیست؛ ثبت تحویل مسدود است." }, { status: 409 });
  const reviewResponse = await fetch(`${base}/rest/v1/assistant_deliverable_reviews?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&artifact_sha256=eq.${loaded.artifactSha256}&decision=eq.approved_for_manual_delivery&select=id&limit=1`, { headers: h, cache: "no-store" });
  if (!reviewResponse.ok) return NextResponse.json({ error: "بررسی تأیید انسانی انجام نشد." }, { status: 502 });
  const reviews = await reviewResponse.json();
  if (!Array.isArray(reviews) || !reviews.length) return NextResponse.json({ error: "ابتدا همین نسخه از خروجی را برای تحویل دستی تأیید کن." }, { status: 409 });
  const response = await fetch(`${base}/rest/v1/assistant_manual_deliveries`, {
    method: "POST",
    headers: { ...h, Prefer: "return=representation" },
    body: JSON.stringify({
      owner_id: user.id, job_id: id, artifact_sha256: loaded.artifactSha256,
      destination_label: destinationLabel, external_reference: clean(body.externalReference, 1000),
      proof_reference: clean(body.proofReference, 2000), confirmation_notes: clean(body.notes, 3000),
      delivery_status: "user_confirmed_manual_delivery"
    }),
    cache: "no-store"
  });
  const rows = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(rows) || !rows[0]?.id) {
    return NextResponse.json({ error: response.status === 409 ? "تحویل این نسخه قبلاً ثبت شده است." : "ثبت تأیید تحویل انجام نشد." }, { status: response.status === 409 ? 409 : 503 });
  }
  return NextResponse.json({ ok: true, delivery: rows[0], externalDeliveryPerformed: false, userConfirmedManualDelivery: true, earningsRecorded: false, message: "تأیید تحویل دستی ثبت شد؛ ارسال خودکار انجام نشده است." }, { headers: { "Cache-Control": "no-store" } });
}
