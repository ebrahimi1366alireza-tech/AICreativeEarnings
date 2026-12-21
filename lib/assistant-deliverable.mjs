import { createHash } from "node:crypto";

const SHA256 = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isProductionPlanOnly(job) {
  const capability = job?.result?.capability;
  if (capability?.outputMode === "production_plan_draft" ||
      (Array.isArray(capability?.outputs) && capability.outputs.includes("production_plan"))) return true;
  // Current video/audio executors produce plans only. An unknown or stale
  // outputMode must not override the capability's known non-deliverable type.
  const categories = [capability?.id, job?.payload?.contentType, job?.payload?.taskCategory]
    .map(value => String(value || "").toLowerCase());
  return categories.some(category => ["video", "audio"].includes(category));
}

/**
 * Resolve the exact current text or private media deliverable for an owner.
 * Text and media hashes are checked against owner-scoped private storage metadata.
 */
export async function resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl = fetch }) {
  if (!job || job.status !== "review_required" || job.result?.ok !== true) {
    return { ok: false, status: 409, error: "این تسک خروجی قابل بازبینی ندارد." };
  }

  const stage = Array.isArray(job.result.stages)
    ? job.result.stages.find((entry) => entry?.id === "creative_production")
    : null;
  const output = stage?.output;

  const qualityReview = Array.isArray(job.result.stages)
    ? job.result.stages.find((entry) => entry?.id === "quality_review")
    : null;
  const hasSuccessfulQualityReview = qualityReview?.status === "task_quality_reviewed" &&
    qualityReview.output?.contentPresent === true &&
    typeof qualityReview.output?.review === "string" &&
    qualityReview.output.review.trim().length > 0;

  if (output?.kind === "browser_inspection" && job.result.execution?.outputKind === "browser_report" &&
      job.result.execution.browser?.readOnly === true && job.result.execution.browser?.externallyDelivered === false &&
      job.result.modelExecution?.browserConsentGranted === true) {
    const artifact = output.artifact;
    if (!SHA256.test(String(artifact?.sha256 || "")) || artifact?.storedInProjectAssets !== true ||
        artifact?.storageBucket !== "assistant-task-artifacts" || artifact?.mediaType !== "text/markdown; charset=utf-8" ||
        artifact?.capability !== "browser_task" || artifact?.externallyDelivered !== false ||
        artifact?.humanReviewRequired !== true || artifact?.modelReviewIsNotHumanApproval !== true ||
        !UUID.test(String(ownerId || "")) || !UUID.test(String(job.id || ""))) {
      return { ok: false, status: 409, error: "گزارش مرورگر در فضای خصوصی معتبر و مالکیت‌محور ذخیره نشده است." };
    }
    const pathSegments = String(artifact.storagePath || "").split("/");
    if (pathSegments.length !== 4 || pathSegments[0] !== ownerId || pathSegments[1] !== job.id ||
        !UUID.test(pathSegments[2] || "") || pathSegments[3] !== `${artifact.sha256}.md`) {
      return { ok: false, status: 409, error: "مسیر گزارش خصوصی با مالک، تسک، اجاره اجرا یا اثر انگشت تطبیق ندارد." };
    }
    const storedResponse = await fetchImpl(
      `${base}/storage/v1/object/authenticated/assistant-task-artifacts/${artifact.storagePath.split("/").map(encodeURIComponent).join("/")}`,
      { headers, cache: "no-store" }
    );
    if (!storedResponse.ok) return { ok: false, status: 502, error: "گزارش خصوصی مرورگر در دسترس نیست." };
    let storedBytes;
    try { storedBytes = new Uint8Array(await storedResponse.arrayBuffer()); }
    catch { return { ok: false, status: 502, error: "خواندن گزارش خصوصی مرورگر انجام نشد." }; }
    const storedHash = createHash("sha256").update(storedBytes).digest("hex");
    if (storedHash !== artifact.sha256) return { ok: false, status: 409, error: "اثر انگشت گزارش خصوصی با نسخه ثبت‌شده تطبیق ندارد." };
    let storedContent;
    try { storedContent = new TextDecoder("utf-8", { fatal: true }).decode(storedBytes); }
    catch { return { ok: false, status: 409, error: "گزارش خصوصی مرورگر، متن UTF-8 معتبر نیست." }; }
    return {
      ok: true,
      kind: "browser_report",
      deliveryEligible: false,
      artifactSha256: artifact.sha256,
      output: { ...artifact, content: storedContent }
    };
  }

  if (output?.kind === "text_draft" && typeof output.content === "string" && output.content.trim()) {
    if (!hasSuccessfulQualityReview) return { ok: false, status: 409, error: "خروجی بدون کنترل کیفیت موفق و غیرخالی قابل بازبینی یا تحویل نیست." };
    const hash = createHash("sha256")
      .update(output.content.replace(/\r\n/g, "\n").trim(), "utf8")
      .digest("hex");
    const artifact = output.artifact;
    if (!SHA256.test(String(artifact?.sha256 || "")) || hash !== artifact.sha256 ||
        artifact?.storedInProjectAssets !== true || artifact?.storageBucket !== "assistant-task-artifacts" ||
        artifact?.mediaType !== "text/markdown; charset=utf-8" ||
        !UUID.test(String(ownerId || "")) || !UUID.test(String(job.id || ""))) {
      return { ok: false, status: 409, error: "خروجی متنی در فضای خصوصی معتبر و مالکیت‌محور ذخیره نشده است." };
    }

    const pathSegments = String(artifact.storagePath || "").split("/");
    if (pathSegments.length !== 4 || pathSegments[0] !== ownerId || pathSegments[1] !== job.id ||
        !UUID.test(pathSegments[2] || "") || pathSegments[3] !== `${hash}.md`) {
      return { ok: false, status: 409, error: "مسیر فایل خصوصی با مالک، تسک، اجاره اجرا یا اثر انگشت خروجی تطبیق ندارد." };
    }
    const expectedPath = artifact.storagePath;
    const storedResponse = await fetchImpl(
      `${base}/storage/v1/object/authenticated/assistant-task-artifacts/${expectedPath.split("/").map(encodeURIComponent).join("/")}`,
      { headers, cache: "no-store" }
    );
    if (!storedResponse.ok) {
      return { ok: false, status: 502, error: "فایل خصوصی خروجی متنی در دسترس نیست." };
    }

    let storedBytes;
    try {
      storedBytes = new Uint8Array(await storedResponse.arrayBuffer());
    } catch {
      return { ok: false, status: 502, error: "خواندن فایل خصوصی خروجی متنی انجام نشد." };
    }
    const storedHash = createHash("sha256").update(storedBytes).digest("hex");
    if (storedHash !== hash) {
      return { ok: false, status: 409, error: "اثر انگشت فایل خصوصی با نسخه تأییدشده خروجی تطبیق ندارد." };
    }
    let storedContent;
    try {
      storedContent = new TextDecoder("utf-8", { fatal: true }).decode(storedBytes);
    } catch {
      return { ok: false, status: 409, error: "فایل خصوصی خروجی، متن UTF-8 معتبر نیست." };
    }
    const planOnly = isProductionPlanOnly(job);
    return {
      ok: true,
      kind: planOnly ? "production_plan" : "text",
      deliveryEligible: !planOnly,
      artifactSha256: hash,
      output: { ...output, content: storedContent }
    };
  }

  if (!hasSuccessfulQualityReview) return { ok: false, status: 409, error: "فایل رسانه بدون کنترل کیفیت موفق و غیرخالی قابل بازبینی یا تحویل نیست." };

  const media = job.result.execution?.generatedMedia;
  const outputKind = job.result.execution?.outputKind;
  if (!media || !["image", "design"].includes(media.kind) ||
      outputKind !== media.kind || !UUID.test(String(ownerId || "")) ||
      !UUID.test(String(media.assetId || "")) || !UUID.test(String(media.orderId || "")) ||
      !SHA256.test(String(media.sha256 || "")) || media.externallyDelivered !== false || media.humanVisualReviewRequired !== true) {
    return { ok: false, status: 409, error: "خروجی فعلی تسک معتبر یا قابل تحویل نیست." };
  }

  const orderResponse = await fetchImpl(
    `${base}/rest/v1/production_orders?id=eq.${encodeURIComponent(media.orderId)}&owner_id=eq.${encodeURIComponent(ownerId)}&select=id&limit=1`,
    { headers, cache: "no-store" }
  );
  if (!orderResponse.ok) return { ok: false, status: 502, error: "مالکیت سفارش رسانه قابل بررسی نیست." };
  const orders = await orderResponse.json().catch(() => null);
  if (!Array.isArray(orders) || !orders.length) {
    return { ok: false, status: 404, error: "سفارش رسانه پیدا نشد یا متعلق به این حساب نیست." };
  }

  const assetResponse = await fetchImpl(
    `${base}/rest/v1/assets?id=eq.${encodeURIComponent(media.assetId)}&order_id=eq.${encodeURIComponent(media.orderId)}&owner_id=eq.${encodeURIComponent(ownerId)}&select=id,mime_type,metadata,storage_path,file_size_bytes&limit=1`,
    { headers, cache: "no-store" }
  );
  if (!assetResponse.ok) return { ok: false, status: 502, error: "مشخصات فایل رسانه قابل بررسی نیست." };
  const assets = await assetResponse.json().catch(() => null);
  const asset = Array.isArray(assets) ? assets[0] : null;
  const storagePath = typeof asset?.storage_path === "string" ? asset.storage_path : "";
  const pathSegments = storagePath.split("/");
  if (!asset || !["image/png", "image/jpeg", "image/webp"].includes(asset.mime_type) ||
      asset.metadata?.sha256 !== media.sha256 || asset.metadata?.signature_checked !== true ||
      asset.metadata?.human_visual_review_required !== true ||
      !storagePath.startsWith(`${ownerId}/${media.orderId}/`) ||
      storagePath.includes("\\") || pathSegments.some(segment => !segment || segment === "." || segment === "..")) {
    return { ok: false, status: 409, error: "فایل خصوصی با شناسه، مالکیت یا اثر انگشت خروجی تطبیق ندارد." };
  }

  const storedMediaResponse = await fetchImpl(
    `${base}/storage/v1/object/authenticated/client-deliverables/${storagePath.split("/").map(encodeURIComponent).join("/")}`,
    { headers, cache: "no-store" }
  );
  if (!storedMediaResponse.ok) return { ok: false, status: 502, error: "فایل رسانه خصوصی در دسترس نیست." };
  let storedMediaBytes;
  try {
    storedMediaBytes = new Uint8Array(await storedMediaResponse.arrayBuffer());
  } catch {
    return { ok: false, status: 502, error: "خواندن فایل رسانه خصوصی انجام نشد." };
  }
  const storedMediaHash = createHash("sha256").update(storedMediaBytes).digest("hex");
  if (storedMediaHash !== media.sha256 ||
      !Number.isSafeInteger(Number(asset.file_size_bytes)) ||
      storedMediaBytes.byteLength !== Number(asset.file_size_bytes)) {
    return { ok: false, status: 409, error: "محتوا یا اندازه فایل رسانه با نسخه ثبت‌شده تطبیق ندارد." };
  }

  return { ok: true, kind: media.kind, deliveryEligible: true, artifactSha256: media.sha256, output: media, asset };
}
