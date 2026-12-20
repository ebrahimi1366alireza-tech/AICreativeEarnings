import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { extractGeneratedTextDeliverable, isOwnedTaskArtifactPath, safeDeliverableFileName } from "@/lib/assistant-deliverable-export.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
function isAssistantOwner(user: { email?: string | null }) {
  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(ownerEmail && user.email?.trim().toLowerCase() === ownerEmail);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) return NextResponse.json({ error: "ابتدا وارد حساب شو." }, { status: 401 });
  if (!isAssistantOwner(user)) return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });

  const { id } = await context.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "شناسه تسک معتبر نیست." }, { status: 400 });

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });

  const response = await fetch(
    `${base}/rest/v1/assistant_jobs?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id,title,status,result&limit=1`,
    { headers: { apikey: key, Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  if (!response.ok) return NextResponse.json({ error: "خواندن نتیجه تسک انجام نشد." }, { status: 502 });
  const rows = await response.json().catch(() => null);
  if (!Array.isArray(rows) || !rows.length) return NextResponse.json({ error: "تسک پیدا نشد." }, { status: 404 });

  const job = rows[0];
  const deliverable = extractGeneratedTextDeliverable(job.result);
  if (!deliverable) return NextResponse.json({ error: "برای این تسک خروجی متنی قابل دانلود ثبت نشده است." }, { status: 409 });

  let deliverableContent = deliverable.content;
  if (deliverable.storageBucket || deliverable.storagePath || deliverable.storedInProjectAssets) {
    const producerOutput = job.result?.stages?.find((stage: any) => stage?.id === "creative_production")?.output;
    if (deliverable.storageBucket !== "assistant-task-artifacts" ||
        !isOwnedTaskArtifactPath(deliverable.storagePath, user.id, id, producerOutput?.artifact?.sha256)) {
      return NextResponse.json({ error: "مسیر فایل ذخیره‌شده معتبر نیست." }, { status: 409 });
    }
    const storedResponse = await fetch(
      `${base}/storage/v1/object/authenticated/assistant-task-artifacts/${deliverable.storagePath.split("/").map(encodeURIComponent).join("/")}`,
      { headers: { apikey: key, Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
    );
    if (!storedResponse.ok) return NextResponse.json({ error: "فایل خصوصی تسک در دسترس نیست." }, { status: 502 });
    const storedBytes = new Uint8Array(await storedResponse.arrayBuffer());
    const storedHash = createHash("sha256").update(storedBytes).digest("hex");
    if (storedHash !== producerOutput?.artifact?.sha256) {
      return NextResponse.json({ error: "یکپارچگی فایل ذخیره‌شده تأیید نشد." }, { status: 409 });
    }
    deliverableContent = new TextDecoder("utf-8", { fatal: true }).decode(storedBytes);
  }

  const title = String(job.title || "خروجی تسک").replace(/[\r\n\u0000-\u001f]/g, " ").slice(0, 180);
  const markdown = [
    `# ${title}`,
    "",
    `- وضعیت بازبینی کیفیت: ${deliverable.qualityReviewed ? "بازبینی مدل انجام شده؛ تأیید انسانی همچنان لازم است" : "نیازمند بازبینی انسانی"}`,
    `- مدل: ${deliverable.model || "ثبت نشده"}`,
    `- زمان تولید: ${deliverable.generatedAt || "ثبت نشده"}`,
    "- تحویل خارجی: انجام نشده",
    deliverable.storedInProjectAssets ? "- فایل در فضای ذخیره‌سازی خصوصی پروژه ثبت شده است." : "- فایل در فضای ذخیره‌سازی پروژه ثبت نشده؛ این فایل فقط خروجی قابل دانلود همین تسک است.",
    "",
    "---",
    "",
    deliverableContent,
    ""
  ].join("\n");

  return new NextResponse(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeDeliverableFileName(title)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
