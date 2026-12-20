import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getSupabaseUser } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
function isAssistantOwner(user: { email?: string | null }) {
  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(ownerEmail && user.email?.trim().toLowerCase() === ownerEmail);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[a-f0-9]{64}$/;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  if (!isAssistantOwner(user)) return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "شناسه تسک معتبر نیست." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const decision = body?.decision;
  if (!["approved_for_manual_delivery", "revision_requested"].includes(decision)) {
    return NextResponse.json({ error: "تصمیم بازبینی معتبر نیست." }, { status: 400 });
  }
  const reviewerNotes = typeof body?.reviewerNotes === "string" ? body.reviewerNotes.trim().slice(0, 3000) : "";

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "اتصال پایگاه داده تنظیم نشده است." }, { status: 503 });
  const headers = { apikey: key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };

  const jobResponse = await fetch(
    `${base}/rest/v1/assistant_jobs?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id,status,result&limit=1`,
    { headers, cache: "no-store" }
  );
  if (!jobResponse.ok) return NextResponse.json({ error: "خواندن تسک انجام نشد." }, { status: 502 });
  const jobs = await jobResponse.json().catch(() => null);
  if (!Array.isArray(jobs) || !jobs.length) return NextResponse.json({ error: "تسک پیدا نشد." }, { status: 404 });
  const job = jobs[0];
  if (job.status !== "review_required" || job.result?.ok !== true) {
    return NextResponse.json({ error: "این تسک در وضعیت بازبینی خروجی قابل تصمیم‌گیری نیست." }, { status: 409 });
  }

  const productionStage = Array.isArray(job.result.stages)
    ? job.result.stages.find((stage: any) => stage?.id === "creative_production")
    : null;
  const output = productionStage?.output;
  const artifact = output?.artifact;
  const contentSha256 = typeof output?.content === "string"
    ? createHash("sha256").update(output.content.replace(/\r\n/g, "\n").trim(), "utf8").digest("hex")
    : "";
  if (output?.kind !== "text_draft" || typeof output?.content !== "string" || !output.content.trim() ||
      !artifact || !SHA256.test(String(artifact.sha256 || "")) || contentSha256 !== artifact.sha256) {
    return NextResponse.json({ error: "خروجی متنی معتبر و دارای اثرانگشت فایل پیدا نشد." }, { status: 409 });
  }

  // Defense in depth while the database race-guard migration is pending deployment.
  // Once a manual delivery exists, never allow the review decision to be changed.
  const deliveryLockResponse = await fetch(
    `${base}/rest/v1/assistant_manual_deliveries?owner_id=eq.${encodeURIComponent(user.id)}&job_id=eq.${encodeURIComponent(id)}&select=id&limit=1`,
    { headers, cache: "no-store" }
  );
  if (!deliveryLockResponse.ok) {
    return NextResponse.json({ error: "وضعیت تحویل قابل بررسی نیست؛ تغییر تصمیم بازبینی مسدود شد." }, { status: 503 });
  }
  const existingDeliveries = await deliveryLockResponse.json().catch(() => null);
  if (!Array.isArray(existingDeliveries)) {
    return NextResponse.json({ error: "پاسخ وضعیت تحویل معتبر نیست؛ تغییر تصمیم بازبینی مسدود شد." }, { status: 503 });
  }
  if (existingDeliveries.length > 0) {
    return NextResponse.json({ error: "پس از ثبت تحویل دستی، تغییر تصمیم بازبینی مجاز نیست." }, { status: 409 });
  }

  const reviewResponse = await fetch(
    `${base}/rest/v1/assistant_deliverable_reviews?on_conflict=owner_id,job_id`,
    {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        owner_id: user.id,
        job_id: id,
        decision,
        artifact_sha256: artifact.sha256,
        reviewer_notes: reviewerNotes
      }),
      cache: "no-store"
    }
  );
  const reviews = await reviewResponse.json().catch(() => null);
  if (!reviewResponse.ok || !Array.isArray(reviews) || !reviews[0]?.id) {
    return NextResponse.json({ error: "ثبت تصمیم بازبینی انجام نشد. احتمالاً جدول بازبینی هنوز در پایگاه داده ساخته نشده است." }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    review: reviews[0],
    deliveryStatus: decision === "approved_for_manual_delivery" ? "approved_for_manual_delivery" : "revision_requested",
    externalDeliveryPerformed: false,
    earningsRecorded: false,
    message: decision === "approved_for_manual_delivery"
      ? "خروجی برای تحویل دستی تأیید شد؛ ارسال به مشتری هنوز انجام نشده است."
      : "درخواست اصلاح ثبت شد؛ خروجی هنوز برای تحویل تأیید نشده است."
  }, { headers: { "Cache-Control": "no-store" } });
}
