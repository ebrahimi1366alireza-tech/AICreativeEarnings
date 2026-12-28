import { NextRequest, NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/supabase-auth";
import { isDuplicateAssistantJob } from "@/lib/assistant-job-dedupe.mjs";
import { evaluateAssistantWorkflowType } from "@/lib/assistant-workflow-policy.mjs";
import { getTinyFishBrowserPreviewUrl } from "@/lib/tinyfish-preview-url.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS_COOKIE = "creativeops_supabase_access";
const WINDOW_MS = 60_000;
const MAX_RUNS_PER_WINDOW = 10;
const runCounts = new Map<string, { count: number; resetAt: number }>();

function isAssistantOwner(user: { email?: string | null }) {
  const ownerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(ownerEmail && user.email?.trim().toLowerCase() === ownerEmail);
}

function ownerOnlyResponse() {
  return NextResponse.json({ error: "این بخش فقط برای حساب مالک فعال است." }, { status: 403 });
}

function isLimited(userId: string) {
  const now = Date.now();
  const current = runCounts.get(userId);
  if (!current || current.resetAt <= now) {
    runCounts.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  if (current.count >= MAX_RUNS_PER_WINDOW) return true;
  current.count += 1;
  return false;
}

function cleanInput(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowed: Record<string, number> = {
    id: 100, title: 180, taskType: 40, assistantMode: 40, draftForReview: 8000, draftForDelivery: 8000, qualityReview: 8000, draftForAudit: 8000, paymentEvidence: 8000, customerAcceptanceEvidence: 8000, projectGoal: 2400, projectConstraints: 2000, repoContext: 4000, sourceUrl: 1000, countryCheck: 500, citizenshipAcceptance: 500,
    payout: 500, payoutProvider: 180, withdrawalRoute: 500, deposit: 300, paymentAsset: 80, network: 100, minimum: 120, fee: 120,
    kyc: 300, phoneVerification: 180, evidenceText: 5000, contentType: 40, targetLanguage: 100, researchLocation: 20, researchLanguage: 2, sourceText: 8000, brief: 4000, platform: 120, product: 180,
    audience: 300, message: 2000, specifications: 2000, existingAssets: 1000,
    requiredAssets: 1000, includedAssets: 1000, rights: 40, rightsEvidenceReference: 1000, aspectRatio: 10,
    budget: 40, currency: 20, expectedAmount: 40, orderId: 120, clientName: 120,
    deliveryChannel: 120, version: 40, feeAmount: 40, surveyQuestions: 5000, respondentFacts: 5000
  };
  const input = value as Record<string, unknown>;
  const output: Record<string, string | boolean | string[] | Record<string, string>> = {};
  for (const [key, max] of Object.entries(allowed)) {
    const field = input[key];
    if (typeof field === "string") output[key] = field.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
  }
  if (typeof input.aspectRatio === "string" && ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "4:5", "5:4"].includes(input.aspectRatio)) output.aspectRatio = input.aspectRatio;
  if (typeof input.allowExternalProcessing === "boolean") output.allowExternalProcessing = input.allowExternalProcessing;
  if (typeof input.allowFreeWebResearch === "boolean") output.allowFreeWebResearch = input.allowFreeWebResearch;
  if (typeof input.humanVerifiedEligibility === "boolean") output.humanVerifiedEligibility = input.humanVerifiedEligibility;
  if (typeof input.userAcceptedOrder === "boolean") output.userAcceptedOrder = input.userAcceptedOrder;
  if (typeof input.surveyAiAllowed === "boolean") output.surveyAiAllowed = input.surveyAiAllowed;
  if (typeof input.mediaGenerationApproved === "boolean") output.mediaGenerationApproved = input.mediaGenerationApproved;
  if (typeof input.budgetApproved === "boolean") output.budgetApproved = input.budgetApproved;
  if (typeof input.browserAutomationApproved === "boolean") output.browserAutomationApproved = input.browserAutomationApproved;
  if (typeof input.meteredBrowserUsageApproved === "boolean") output.meteredBrowserUsageApproved = input.meteredBrowserUsageApproved;
  if (typeof input.browserProfileUseApproved === "boolean") output.browserProfileUseApproved = input.browserProfileUseApproved;
  if (input.humanCheckpoint !== undefined) {
    const checkpoint = input.humanCheckpoint;
    const allowedActions = new Set(["gmail_login_or_google_consent","phone_verification","passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof","captcha","legal_consent","permission_consent","final_confirmation","other_human_action"]);
    if (!checkpoint || typeof checkpoint !== "object" || Array.isArray(checkpoint)) return null;
    const value = checkpoint as Record<string, unknown>;
    let provider: URL;
    try { provider = new URL(typeof value.providerUrl === "string" ? value.providerUrl : ""); } catch { return null; }
    if (typeof value.actionType !== "string" || !allowedActions.has(value.actionType) ||
        typeof value.title !== "string" || !value.title.trim() || value.title.length > 180 ||
        typeof value.description !== "string" || value.description.length > 1000 ||
        provider.protocol !== "https:" || !provider.hostname || provider.username || provider.password ||
        (value.platform !== undefined && (typeof value.platform !== "string" || value.platform.length > 120)) ||
        (value.opportunityId !== undefined && (typeof value.opportunityId !== "string" || value.opportunityId.length > 160)) ||
        (value.expiresAt !== undefined && value.expiresAt !== null && (typeof value.expiresAt !== "string" || !Number.isFinite(Date.parse(value.expiresAt))))) return null;
    const isKycAction = ["passport_upload_or_scan","face_liveness","kyc_identity_details","kyc_address_proof"].includes(value.actionType);
    let eligibilityEvidenceUrl: URL | null = null;
    if (isKycAction) {
      try { eligibilityEvidenceUrl = new URL(typeof value.eligibilityEvidenceUrl === "string" ? value.eligibilityEvidenceUrl : ""); } catch { return null; }
      const unsafeParams = (url: URL) => url.hash || /(?:^|\/)(?:session|token|auth|challenge)\/[A-Za-z0-9_-]{16,}(?:\/|$)/i.test(url.pathname) || [...url.searchParams.keys()].some(key => /token|session|auth|code|otp|secret|signature|ticket|jwt|api.?key/i.test(key));
      if (value.eligibilityReviewed !== true || typeof input.kyc !== "string" || !input.kyc.trim() ||
          eligibilityEvidenceUrl.protocol !== "https:" || !eligibilityEvidenceUrl.hostname || eligibilityEvidenceUrl.username || eligibilityEvidenceUrl.password ||
          unsafeParams(eligibilityEvidenceUrl) || eligibilityEvidenceUrl.toString().length > 2048 || provider.toString().length > 2048 || unsafeParams(provider)) return null;
    }
    const cleanCheckpoint: Record<string, string> = {
      actionType: value.actionType,
      title: value.title.trim(),
      description: isKycAction ? ["کاربر اعلام کرده منبع رسمی پذیرش تابعیت و کشور محل اقامت را بررسی کرده است. مدرک و تصویر چهره فقط در صفحه رسمی پلتفرم وارد می‌شوند؛ این اپ هیچ تصویر یا داده زیست‌سنجی دریافت یا ذخیره نمی‌کند. اعلام انجام مرحله تأیید رسمی پلتفرم نیست.", "منبع رسمی شرایط پذیرش: " + eligibilityEvidenceUrl!.toString()].join("\n").slice(0, 1000) : value.description,
      providerUrl: provider.toString()
    };
    if (typeof value.platform === "string") cleanCheckpoint.platform = value.platform;
    if (typeof value.opportunityId === "string") cleanCheckpoint.opportunityId = value.opportunityId;
    if (typeof value.expiresAt === "string") cleanCheckpoint.expiresAt = value.expiresAt;
    if (isKycAction) output.kyc = "kyc_checkpoint_required";
    output.humanCheckpoint = cleanCheckpoint;
  }
  if (Array.isArray(input.assetIds)) output.assetIds = [...new Set(input.assetIds.filter((id): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)))].slice(0, 10);
  return output;
}

function supabaseHeaders(accessToken: string, key: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json"
  };
}

function stablePayload(value: Record<string, unknown>) {
  const { id: _ignoredId, ...rest } = value;
  const normalized = { ...rest, allowExternalProcessing: rest.allowExternalProcessing === true };
  return JSON.stringify(Object.fromEntries(Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b))));
}

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) {
    return NextResponse.json({ error: "برای مشاهده صف دستیارها ابتدا وارد حساب شو." }, { status: 401 });
  }
  if (!isAssistantOwner(user)) return ownerOnlyResponse();

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });

  const response = await fetch(
    `${base}/rest/v1/assistant_jobs?owner_id=eq.${encodeURIComponent(user.id)}&select=id,owner_id,checkpoint_key,title,status,created_at,updated_at,result,error,attempts,payload,checkpoint&order=created_at.desc&limit=50`,
    { headers: supabaseHeaders(accessToken, key), cache: "no-store" }
  );
  if (!response.ok) return NextResponse.json({ error: "خواندن صف دستیارها انجام نشد." }, { status: 502 });

  const rows = await response.json();
  // Collapse repeated active submissions of the same brief in the UI, regardless of age.
  // Keep every database row intact; only the newest matching active run is shown.
  const seenBriefs = new Set<string>();
  const visibleRows = (Array.isArray(rows) ? rows : []).filter((row: any) => {
    // Internal synthetic integration tests must never appear as user work in the assistant history.
    if (row.payload?.syntheticTest === true) return false;
    if (!["queued", "running", "review_required", "paused_for_human"].includes(row.status)) return true;
    const createdAt = new Date(row.created_at).getTime();
    if (!Number.isFinite(createdAt)) return true;
    const needsModelConsent =
      row.status === "review_required" &&
      row.result?.ok === true &&
      (row.result?.modelExecution?.status === "consent_required" || row.result?.modelExecution == null) &&
      row.payload?.allowExternalProcessing !== true;
    // Consent is scoped to the actual non-sensitive brief sent to the model.
    // Older retries can differ in private/internal metadata while presenting the same consent action.
    const payload = row.payload || {};
    const key = needsModelConsent
      ? JSON.stringify({
          kind: "model-consent-brief",
          title: payload.title || "",
          contentType: payload.contentType || "",
          platform: payload.platform || "",
          product: payload.product || "",
          audience: payload.audience || "",
          message: payload.message || "",
          sourceText: payload.sourceText || "",
          specifications: payload.specifications || "",
          researchLocation: payload.researchLocation || "",
          researchLanguage: payload.researchLanguage || ""
        })
      : stablePayload(payload);
    if (seenBriefs.has(key)) return false;
    seenBriefs.add(key);
    return true;
  });
  // Older successful runs may predate modelExecution metadata; they still require fresh per-job consent before requeue.
  const runs = visibleRows.map((row: any) => ({
    id: row.id,
    title: row.title,
    canEnableModelConsent: row.status === "review_required" && row.result?.ok === true && row.payload?.taskType === "task_execution" && row.result?.taskType === "task_execution" && (row.result?.modelExecution?.status === "consent_required" || row.result?.modelExecution == null) && row.payload?.allowExternalProcessing !== true,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    result: row.result || undefined,
    browserPreviewUrl: getTinyFishBrowserPreviewUrl(row),
    payload: {
      taskType: typeof row.payload?.taskType === "string" ? row.payload.taskType.slice(0, 40) : "",
      contentType: typeof row.payload?.contentType === "string" ? row.payload.contentType.slice(0, 40) : "",
      sourceUrl: typeof row.payload?.sourceUrl === "string" ? row.payload.sourceUrl.slice(0, 1000) : "",
      platform: typeof row.payload?.platform === "string" ? row.payload.platform.slice(0, 120) : "",
      message: typeof row.payload?.message === "string" ? row.payload.message.slice(0, 2400) : "",
      specifications: typeof row.payload?.specifications === "string" ? row.payload.specifications.slice(0, 1200) : "",
      countryCheck: typeof row.payload?.countryCheck === "string" ? row.payload.countryCheck.slice(0, 300) : "",
      citizenshipAcceptance: typeof row.payload?.citizenshipAcceptance === "string" ? row.payload.citizenshipAcceptance.slice(0, 300) : "",
      payout: typeof row.payload?.payout === "string" ? row.payload.payout.slice(0, 400) : "",
      payoutProvider: typeof row.payload?.payoutProvider === "string" ? row.payload.payoutProvider.slice(0, 120) : "",
      withdrawalRoute: typeof row.payload?.withdrawalRoute === "string" ? row.payload.withdrawalRoute.slice(0, 300) : "",
      deposit: typeof row.payload?.deposit === "string" ? row.payload.deposit.slice(0, 200) : "",
      paymentAsset: typeof row.payload?.paymentAsset === "string" ? row.payload.paymentAsset.slice(0, 100) : "",
      network: typeof row.payload?.network === "string" ? row.payload.network.slice(0, 100) : "",
      minimum: typeof row.payload?.minimum === "string" ? row.payload.minimum.slice(0, 120) : "",
      fee: typeof row.payload?.fee === "string" ? row.payload.fee.slice(0, 120) : "",
      kyc: typeof row.payload?.kyc === "string" ? row.payload.kyc.slice(0, 240) : "",
      phoneVerification: typeof row.payload?.phoneVerification === "string" ? row.payload.phoneVerification.slice(0, 160) : ""
    },
    error: row.error || undefined,
    attempts: row.attempts
  }));
  return NextResponse.json({ runs }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر رد شد." }, { status: 403 });
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) {
    return NextResponse.json({ error: "برای اجرای دستیارها ابتدا وارد حساب شو." }, { status: 401 });
  }
  if (!isAssistantOwner(user)) return ownerOnlyResponse();
  if (isLimited(user.id)) {
    return NextResponse.json({ error: "حداکثر ده اجرای زنجیره در هر دقیقه مجاز است." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > 40_000) return NextResponse.json({ error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "ساختار درخواست معتبر نیست." }, { status: 400 });
  }
  const rawInput = body as Record<string, unknown>;
  if (rawInput.assetIds !== undefined) {
    if (!Array.isArray(rawInput.assetIds) || rawInput.assetIds.length > 10 ||
      rawInput.assetIds.some((assetId) => typeof assetId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId))) {
      return NextResponse.json({ error: "شناسه فایل‌های پیوست نامعتبر است یا بیش از ۱۰ فایل انتخاب شده." }, { status: 400 });
    }
  }
  const input = cleanInput(body);
  if (input?.taskType === "task_execution" && input.contentType === "browser_task") {
    return NextResponse.json({ error: "مرورگر TinyFish طبق سیاست اجرای رایگان غیرفعال است.", reason: "browser_disabled_by_policy" }, { status: 503 });
  }
  if (typeof input?.title !== "string" || !input.title) return NextResponse.json({ error: "عنوان پروژه الزامی است." }, { status: 400 });
  if (input.assistantMode !== undefined && !["full_pipeline", "creative_producer", "quality_reviewer", "delivery_preparation", "earnings_audit"].includes(String(input.assistantMode))) {
    return NextResponse.json({ error: "حالت اجرای دستیار معتبر نیست." }, { status: 400 });
  }
  const opportunityTriageTestAllowed = input.taskType === "opportunity" &&
    rawInput.opportunityTriageTestMode === true &&
    process.env.ASSISTANT_OPPORTUNITY_TRIAGE_TEST_MODE === "true";
  const workflowDecision = evaluateAssistantWorkflowType(input.taskType, {
    opportunityTriageTestMode: opportunityTriageTestAllowed
  });
  if (!workflowDecision.ok) {
    const message = workflowDecision.reason === "opportunity_workflow_paused"
      ? "گردش‌کار فرصت‌های درآمدی تا تکمیل و آزمایش بسته اجرای تسک متوقف است."
      : "نوع گردش‌کار معتبر نیست؛ نوع تسک را صریحاً مشخص کن.";
    return NextResponse.json({ error: message, reason: workflowDecision.reason }, { status: workflowDecision.status });
  }

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });

  // Resolve uploaded asset IDs against this authenticated owner. Never accept client storage paths or signed URLs.
  const requestedAssetIds = Array.isArray(input.assetIds) ? input.assetIds : [];
  if (requestedAssetIds.length > 10) {
    return NextResponse.json({ error: "حداکثر ۱۰ فایل را می‌توان به یک تسک پیوست کرد." }, { status: 400 });
  }
  let verifiedAssetRefs: Array<Record<string, unknown>> = [];
  if (requestedAssetIds.length) {
    if (requestedAssetIds.some((assetId) => typeof assetId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId))) {
      return NextResponse.json({ error: "شناسه یکی از فایل‌های پیوست معتبر نیست." }, { status: 400 });
    }
    const assetFilter = requestedAssetIds.map((assetId) => assetId).join(",");
    const assetResponse = await fetch(
      `${base}/rest/v1/assets?id=in.(${assetFilter})&owner_id=eq.${encodeURIComponent(user.id)}&select=id,order_id,asset_type,file_name,mime_type,file_size_bytes,metadata&limit=10`,
      { headers: supabaseHeaders(accessToken, key), cache: "no-store" }
    );
    const assetRows = await assetResponse.json().catch(() => null);
    if (!assetResponse.ok || !Array.isArray(assetRows) || assetRows.length !== requestedAssetIds.length) {
      return NextResponse.json({ error: "حداقل یکی از فایل‌ها پیدا نشد یا متعلق به این حساب نیست." }, { status: 403 });
    }
    const requestedOrderId = typeof input.orderId === "string" ? input.orderId : "";
    if (requestedOrderId && assetRows.some((asset: any) => asset.order_id !== requestedOrderId)) {
      return NextResponse.json({ error: "فایل پیوست باید متعلق به همان سفارش باشد." }, { status: 409 });
    }
    verifiedAssetRefs = assetRows.map((asset: any) => ({
      id: asset.id,
      orderId: asset.order_id,
      assetType: asset.asset_type,
      fileName: asset.file_name,
      mimeType: asset.mime_type,
      sizeBytes: asset.file_size_bytes,
      sha256: typeof asset.metadata?.sha256 === "string" ? asset.metadata.sha256 : null,
      signatureChecked: asset.metadata?.signature_checked === true
    }));
  }

  const candidateId = typeof input.id === "string" ? input.id : "";
  const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidateId)
    ? candidateId
    : crypto.randomUUID();

  // Prevent repeat submissions while a matching active job exists, regardless of age.
  // Consent remains part of the comparison, so consented and non-consented jobs stay separate.

  try {
    const recentResponse = await fetch(
      `${base}/rest/v1/assistant_jobs?owner_id=eq.${encodeURIComponent(user.id)}&select=id,title,status,created_at,payload&order=created_at.desc&limit=50`,
      { headers: supabaseHeaders(accessToken, key), cache: "no-store" }
    );
    if (recentResponse.ok) {
      const recentJobs = await recentResponse.json();
      const duplicate = Array.isArray(recentJobs) ? recentJobs.find((job: any) =>
        isDuplicateAssistantJob(job, input)
      ) : null;
      if (duplicate) {
        return NextResponse.json({
          ok: true,
          runId: duplicate.id,
          queueStatus: duplicate.status,
          deduplicated: true,
          message: "درخواست مشابه همین حالا ثبت شده است؛ همان کار قبلی نمایش داده می‌شود."
        }, { headers: { "Cache-Control": "no-store" } });
      }
    }

    const response = await fetch(`${base}/rest/v1/assistant_jobs`, {
      method: "POST",
      headers: {
        ...supabaseHeaders(accessToken, key),
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        id,
        owner_id: user.id,
        title: input.title,
        payload: { ...input, id, assetRefs: verifiedAssetRefs, ...(opportunityTriageTestAllowed ? { opportunityTriageTestMode: true } : {}), ...(opportunityTriageTestAllowed && input.allowFreeWebResearch === true ? { allowFreeWebResearch: true } : {}) },
        status: "queued"
      }),
      cache: "no-store"
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return NextResponse.json({
        error: detail.includes("duplicate key")
          ? "این شناسه اجرا قبلاً ثبت شده است؛ دوباره تلاش کن."
          : "ثبت کار در صف ابری انجام نشد."
      }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      runId: id,
      queueStatus: "queued",
      message: "کار با موفقیت در صف پایدار ثبت شد."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ارتباط با صف ابری برقرار نشد." }, { status: 503 });
  }
}


export async function PATCH(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر رد شد." }, { status: 403 });
  }
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const user = await getSupabaseUser(accessToken);
  if (!user || !accessToken) {
    return NextResponse.json({ error: "برای تغییر رضایت پردازش ابتدا وارد حساب شو." }, { status: 401 });
  }
  if (!isAssistantOwner(user)) return ownerOnlyResponse();
  const raw = await request.text();
  if (raw.length > 2_000) return NextResponse.json({ error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  let body: any;
  try { body = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "ساختار درخواست معتبر نیست." }, { status: 400 });
  }
  const isValidRunId = (value: unknown): value is string =>
    typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  const batchIds = Array.isArray(body?.runIds) ? [...new Set(body.runIds.filter(isValidRunId))] : [];
  const runId = typeof body?.runId === "string" ? body.runId : "";
  const batchMode = body?.confirmExternalProcessingBatch === true && batchIds.length > 0 && batchIds.length <= 50;
  const singleMode = isValidRunId(runId) && body?.confirmExternalProcessing === true;
  if (!batchMode && !singleMode) {
    return NextResponse.json({ error: "شناسه کار یا تأیید رضایت معتبر نیست. حداکثر ۵۰ کار را می‌توان در یک مرحله انتخاب کرد." }, { status: 400 });
  }
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) return NextResponse.json({ error: "تنظیمات ذخیره‌سازی ابری کامل نیست." }, { status: 503 });
  const ids = batchMode ? batchIds : [runId];
  const authorizedIds: string[] = [];
  const skippedIds: string[] = [];
  try {
    for (const id of ids) {
      // Only resume explicit production/task-execution jobs. Historical opportunity,
      // platform-review, and unknown legacy jobs remain paused while discovery is disabled.
      const jobResponse = await fetch(
        `${base}/rest/v1/assistant_jobs?id=eq.${encodeURIComponent(id)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id,status,payload,result&limit=1`,
        { headers: supabaseHeaders(accessToken, key), cache: "no-store" }
      );
      if (!jobResponse.ok) { skippedIds.push(id); continue; }
      const ownedJobs = await jobResponse.json().catch(() => []);
      const job = Array.isArray(ownedJobs) ? ownedJobs[0] : null;
      if (!job || job.status !== "review_required" ||
          job.payload?.taskType !== "task_execution" ||
          job.result?.taskType !== "task_execution") {
        skippedIds.push(id);
        continue;
      }
      const response = await fetch(`${base}/rest/v1/rpc/authorize_assistant_job_model_processing`, {
        method: "POST",
        headers: supabaseHeaders(accessToken, key),
        body: JSON.stringify({ p_job_id: id }),
        cache: "no-store"
      });
      if (!response.ok) {
        skippedIds.push(id);
        continue;
      }
      const authorized = await response.json();
      (authorized === true ? authorizedIds : skippedIds).push(id);
    }
    if (authorizedIds.length === 0) {
      return NextResponse.json({ error: "هیچ‌کدام از کارهای انتخاب‌شده واجد شرایط نبودند یا وضعیتشان تغییر کرده است.", authorized: 0, skipped: skippedIds.length }, { status: 409 });
    }
    return NextResponse.json({
      ok: true,
      runId: batchMode ? undefined : runId,
      authorized: authorizedIds.length,
      skipped: skippedIds.length,
      queueStatus: "queued",
      message: batchMode ? "رضایت برای کارهای انتخاب‌شده ثبت شد و همان کارها به صف اجرا برگشتند." : "رضایت برای همین کار ثبت شد و همان کار به صف اجرا برگشت."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ارتباط با صف ابری برقرار نشد.", authorized: authorizedIds.length, skipped: skippedIds.length }, { status: 503 });
  }
}
