import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isAssistantOwner } from "@/lib/assistant-owner.mjs";
import { resolveOwnedDeliverable } from "@/lib/assistant-deliverable.mjs";
import { safeDeliverableFileName } from "@/lib/assistant-deliverable-export.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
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
  const headers = { apikey: key, Authorization: `Bearer ${accessToken}` };
  const resolved = await resolveOwnedDeliverable({
    base,
    headers,
    ownerId: user.id,
    job
  });
  if (!resolved.ok || !["text", "production_plan", "browser_report"].includes(resolved.kind) ||
      typeof resolved.output?.content !== "string") {
    return NextResponse.json({ error: resolved.ok ? "برای این تسک خروجی متنی قابل دانلود ثبت نشده است." : resolved.error }, { status: resolved.status || 409 });
  }

  const deliverableContent = resolved.output.content;
  const qualityReviewed = Array.isArray(job.result?.stages) &&
    job.result.stages.some((stage: any) => stage?.id === "quality_review" && stage?.status === "task_quality_reviewed");
  const model = typeof resolved.output.model === "string" ? resolved.output.model.slice(0, 100) : null;
  const generatedAt = typeof resolved.output.generatedAt === "string" ? resolved.output.generatedAt : null;
  const storedInProjectAssets = resolved.output.artifact?.storedInProjectAssets === true;

  const title = String(job.title || "خروجی تسک").replace(/[\r\n\u0000-\u001f]/g, " ").slice(0, 180);
  const markdown = [
    `# ${title}`,
    "",
    `- وضعیت بازبینی کیفیت: ${qualityReviewed ? "بازبینی مدل انجام شده؛ تأیید انسانی همچنان لازم است" : "نیازمند بازبینی انسانی"}`,
    `- مدل: ${model || "ثبت نشده"}`,
    `- زمان تولید: ${generatedAt || "ثبت نشده"}`,
    "- تحویل خارجی: انجام نشده",
    storedInProjectAssets ? "- فایل در فضای ذخیره‌سازی خصوصی پروژه ثبت شده است." : "- فایل در فضای ذخیره‌سازی پروژه ثبت نشده؛ این فایل فقط خروجی قابل دانلود همین تسک است.",
    "",
    "---",
    "",
    deliverableContent,
    ""
  ].join("\n");

  if (request.nextUrl.searchParams.get("preview") === "1") {
    return NextResponse.json({
      ok: true,
      content: deliverableContent,
      artifactSha256: resolved.artifactSha256,
      kind: resolved.kind
    }, { headers: { "Cache-Control": "private, no-store" } });
  }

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
