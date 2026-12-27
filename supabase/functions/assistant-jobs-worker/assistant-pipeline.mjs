import { assessOpportunity, parseOpportunityEvidence } from "./opportunity-triage.mjs";
import { auditOpportunityEvidence } from "./opportunity-evidence-audit.mjs";
import { verifyOfficialSanctionsEvidence } from "./official-evidence-verifier.mjs";
import { buildCreativeProductionPlan } from "./creative-producer.mjs";
import { buildProductionPrompt } from "./production-prompt.mjs";
import { reviewCreativeDeliverable } from "./quality-reviewer.mjs";
import { prepareDeliveryPack } from "./delivery-assistant.mjs";
import { auditEarning } from "./earnings-auditor.mjs";
import { runFiveAssistantReviews } from "./five-assistant-model-reviews.mjs";
import { runProjectOpsAssistant } from "./project-ops-assistant.mjs";
import { assessPlatformReview } from "./platform-review-quality.mjs";
import { evaluateAutomationPolicy } from "./automation-policy.mjs";
import { routeTaskExecution } from "./task-execution-router.mjs";

const splitLines = (value) => String(value || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

function validateOpportunityIntake(input = {}) {
  const currency = String(input.currency || "").trim().toUpperCase();
  const amount = String(input.expectedAmount ?? "").trim();
  const amountValid = /^(?:0|[1-9]\d*)(?:\.\d{1,8})?$/.test(amount) && Number(amount) > 0;
  const currencyValid = /^[A-Z]{3,10}$/.test(currency);
  const missingBeforeAudit = [];
  if (!currencyValid) missingBeforeAudit.push("currency");
  if (!amountValid) missingBeforeAudit.push("expectedAmount");
  const rightsEvidenceReference = String(input.rightsEvidenceReference || "").trim();
  return {
    status: missingBeforeAudit.length ? "needs_input" : "intake_complete_for_audit",
    missingBeforeAudit,
    deliveryPrerequisites: rightsEvidenceReference
      ? ["rights_evidence_human_review"]
      : ["rightsEvidenceReference", "rights_evidence_human_review"],
    rightsEvidenceReferenceRecorded: Boolean(rightsEvidenceReference),
    rightsEvidenceVerification: rightsEvidenceReference ? "reference_recorded_not_verified" : "not_provided",
    externalVerificationPerformed: false
  };
}


async function opportunityTriageOnlyResult(input, opportunity, modelClient, checkpointOptions = {}, tinyFishClient = null) {
  const intakeValidation = validateOpportunityIntake(input);
  const title = String(input.title || "").trim();
  const brief = [input.message, input.specifications].filter(Boolean).join("\n") || title;
  const officialEvidenceVerification = input.syntheticTest === true
    ? { status: "synthetic_test_skipped", independentlyFetched: false, quoteMatched: false, reason: "synthetic_test_skipped" }
    : await verifyOfficialSanctionsEvidence({
      url: input.evidenceByField?.sanctions,
      quote: input.sanctionsEvidenceQuote
    });

  // Public, privacy-filtered research uses TinyFish Search/Fetch Hobby only.
  // Research is attached as unverified evidence; it never changes deterministic eligibility.
  let webResearch = {
    status: tinyFishClient?.status === "ready" ? "not_run" : "not_configured",
    sources: [],
    context: "",
    independentVerificationPerformed: false
  };
  if (input.syntheticTest === true) {
    webResearch.status = "synthetic_test_skipped";
  } else if (tinyFishClient?.status === "ready" && typeof tinyFishClient.searchAndFetch === "function") {
    try {
      let sourceHost = "";
      try {
        const source = new URL(String(input.sourceUrl || ""));
        if (source.protocol === "https:" && !source.username && !source.password) sourceHost = source.hostname;
      } catch {}
      const publicQuery = [
        title,
        String(input.platform || ""),
        sourceHost ? "site:" + sourceHost + " official website " + sourceHost : "",
        "official terms of service terms of use help center FAQ eligibility policy supported countries country of residence identity documents KYC phone verification",
        "payout and withdrawal policies payment methods cryptocurrency wallet USDT USDC withdrawal minimum fees",
        "mandatory deposit registration fee subscription upfront purchase"
      ].filter(Boolean).join(" ").slice(0, 500);
      const evidencePriority = ["citizenship", "kyc", "phoneVerification", "payout", "minimum", "fee", "entryCost", "asset", "network", "provider", "withdrawalRoute"];
      const evidenceUrls = [
        ...(typeof input.sourceUrl === "string" ? [{ field: "listing", url: input.sourceUrl }] : []),
        ...evidencePriority
          .filter(field => typeof input.evidenceByField?.[field] === "string")
          .map(field => ({ field, url: input.evidenceByField[field] }))
      ];
      const language = /^[a-z]{2}$/i.test(String(input.researchLanguage || "")) ? String(input.researchLanguage).toLowerCase() : "en";
      const research = await tinyFishClient.searchAndFetch(publicQuery, { language, evidenceUrls, allowedHost: sourceHost });
      if (research?.ok === true) {
        const researchSources = Array.isArray(research.sources) ? research.sources.slice(0, 5) : [];
        webResearch = {
          status: research.status || "completed",
          sources: researchSources.map(({ title, url, fetchStatus, location, evidenceField }) => ({
            title, url, fetchStatus, location, ...(evidenceField ? { evidenceField } : {})
          })),
          context: String(research.context || "").slice(0, 8000),
          independentVerificationPerformed: false,
          evidenceAudit: auditOpportunityEvidence({
            sourceUrl: input.sourceUrl,
            sources: researchSources
          })
        };
      } else {
        webResearch.status = research?.status || "research_unavailable";
      }
    } catch {
      webResearch.status = "research_unavailable";
    }
  }
  const production = buildCreativeProductionPlan({
    contentType: input.contentType || "other", platform: input.platform,
    product: input.product || title, audience: input.audience || "مشتری سفارش‌دهنده",
    message: brief, specifications: input.specifications || "طبق شرح آگهی اصلی",
    existingAssets: input.existingAssets, rights: input.rights || "unknown", budget: "0"
  });
  const productionPrompt = buildProductionPrompt(input);
  production.productionPrompt = productionPrompt;
  production.executionAllowed = false;
  production.executionGate = "opportunity_acceptance_required";

  const quality = reviewCreativeDeliverable({
    brief, deliverable: production.stages.join("\n"),
    format: input.specifications || "طبق شرح آگهی اصلی",
    rightsStatus: "unknown", rightsEvidenceReference: intakeValidation.rightsEvidenceReferenceRecorded ? String(input.rightsEvidenceReference).trim() : "", checks: {}
  });
  const delivery = prepareDeliveryPack({
    orderId: `opportunity-review:${String(input.id || title)}`,
    brief, clientName: "", deliveryChannel: "", version: "preview",
    requiredAssets: splitLines(input.requiredAssets || input.existingAssets),
    includedAssets: splitLines(input.includedAssets),
    format: input.specifications || "طبق شرح آگهی اصلی",
    qcStatus: quality.status, rightsStatus: "unknown",
    rightsEvidenceReference: intakeValidation.rightsEvidenceReferenceRecorded ? String(input.rightsEvidenceReference).trim() : "",
    outstanding: quality.unchecked.map((item) => item.label).concat(quality.missing)
  });
  delivery.previewOnly = true;
  delivery.sendPerformed = false;
  delivery.uploadPerformed = false;

  const earnings = auditEarning({
    source: String(input.platform || title),
    orderId: `opportunity-review:${String(input.id || title)}`,
    currency: input.currency, expectedAmount: input.expectedAmount,
    paymentStatus: "pending", receivedAmount: "", feeAmount: "0",
    notes: "پیش‌نمایش حسابداری فرصت؛ تا زمان پذیرش سفارش و ثبت و راستی‌آزمایی دریافت، درآمد محسوب نمی‌شود."
  });
  earnings.previewOnly = true;
  earnings.paymentClaimAcceptedAsVerified = false;

  const automationPolicy = evaluateAutomationPolicy({
    eligibilityStatus: opportunity.status,
    evidenceVerification: opportunity.evidenceVerification,
    missingEvidence: opportunity.missingEvidence,
    mandatoryUpfrontCost: input.deposit === "سپرده یا خرید اجباری دارد" ? true : input.deposit === "بدون هزینه ثبت‌نام/اشتراک، سپرده یا خرید اجباری" ? false : null,
    costEvidenceVerified: opportunity.evidenceVerification === "verified"
  });

  // The five model advisers run only when this specific job has explicit external-processing consent.
  // Their output is advisory only and cannot override deterministic eligibility, rights, QC or payment gates.
  const modelReviews = await runFiveAssistantReviews({
    input, production, quality, delivery, earnings, opportunity, modelClient,
    resumeReviews: checkpointOptions.resumeCheckpoint?.resumeData?.modelReviews || [],
    pendingAssistantId: checkpointOptions.resumeCheckpoint?.resumeData?.pendingAssistantId || null,
    onCheckpoint: checkpointOptions.onCheckpoint
  });
  const modelReviewById = new Map(modelReviews.reviews.map(review => [review.id, review]));
  const stages = [
    { id: "opportunity_triage", assistant: "Opportunity Triage", status: opportunity.status, output: opportunity, handoff: "وضعیت کشور، تابعیت، KYC، تلفن، هزینه و پرداخت فقط بر پایه شواهد موجود ارزیابی شد." },
    { id: "creative_production", assistant: "Creative Producer", status: production.ready ? "plan_ready_after_acceptance" : "needs_input", output: production, handoff: "فقط پیش‌نویس برنامه تولید؛ اجرای واقعی تا پذیرش فرصت متوقف است." },
    { id: "quality_review", assistant: "Quality Reviewer", status: "blocked_pending_acceptance", output: quality, handoff: "کنترل برنامه انجام شد؛ فایل نهایی و حقوق محتوا هنوز بررسی نشده‌اند." },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: "blocked_pending_acceptance", output: delivery, handoff: "چک‌لیست تحویل پیش‌نویس است؛ هیچ فایل یا پیامی ارسال نمی‌شود." },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: "not_started_no_accepted_order", output: earnings, handoff: "فقط پیش‌نمایش دفتر درآمد؛ هیچ درآمدی ثبت یا دریافت‌شده فرض نشده است." }
  ].map(stage => ({ ...stage, modelReview: modelReviewById.get(stage.id) || null }));

  return {
    ok: true, taskType: input.taskType, automationPolicy,
    project: {
      id: String(input.id || ""), title, createdAt: new Date().toISOString(),
      currentStage: "opportunity_triage", status: opportunity.status,
      externalActionsPerformed: false
    },
    stages,
    intakeValidation,
    webResearch,
    officialEvidenceVerification,
    modelExecution: {
      status: modelReviews.status,
      providerConfigured: modelReviews.providerConfigured,
      externalCalls: modelReviews.externalCalls,
      privacy: modelReviews.privacy
    },
    eventLog: stages.map(stage => ({
      event: "assistant_executed", assistant: stage.assistant,
      stage: stage.id, status: stage.status,
      modelReviewStatus: stage.modelReview?.status || "not_run",
      at: new Date().toISOString()
    })),
    limitations: [
      "هر پنج ماژول برای غربال و آماده‌سازی پیش‌نویس اجرا شدند؛ هیچ‌کدام فرصت را خودکار قبول یا ارسال نمی‌کنند.",
      "مدل‌های کمکی فقط در صورت رضایت صریح همین کار اجرا می‌شوند؛ خروجی آن‌ها تأیید مستقل یا مدرک رسمی نیست.",
      "منبع تحریم فقط از دامنه رسمی OFAC و با fetch مستقیم محدود بررسی می‌شود؛ تطبیق نقل‌قول، تصمیم حقوقی یا احراز واجدشرایط‌بودن نیست و وضعیت همچنان نیازمند بررسی انسانی می‌ماند.",
      "برنامه تولید، کنترل کیفیت و تحویل فقط پیش‌نویس‌اند و تا پذیرش فرصت و تأیید حقوق/فایل اجرا نمی‌شوند.",
      "هیچ ثبت‌نام، هزینه، اتصال کیف پول، آپلود، ارسال پیام، پذیرش سفارش یا اقدام مالی انجام نمی‌شود."
    ]
  };
}

async function platformReviewOnlyResult(input) {
  const title = String(input.title || "").trim();
  const assessment = assessPlatformReview({ facts: input.platformReviewFacts || {} });
  const automationPolicy = evaluateAutomationPolicy({
    eligibilityStatus: assessment.status === "ineligible" ? "ineligible" : "review_required",
    evidenceVerification: "not_verified",
    missingEvidence: assessment.missingEvidence,
    mandatoryUpfrontCost: assessment.hardStops?.mandatoryCost === true ? true : null,
    costEvidenceVerified: false
  });
  const stages = [
    { id: "opportunity_triage", assistant: "Opportunity Triage", status: assessment.status, output: assessment,
      handoff: "شرایط تابعیت، اقامت، IP، مدرک هویتی، ثبت‌نام، انجام کار و برداشت به‌صورت مستقل ارزیابی شدند." },
    { id: "creative_production", assistant: "Creative Producer", status: "blocked_pending_platform_fit",
      output: { executionAllowed: false }, handoff: "تا تأیید تناسب پلتفرم، تولید یا انجام تسک آغاز نمی‌شود." },
    { id: "quality_review", assistant: "Quality Reviewer", status: assessment.invalidEvidence.length ? "evidence_quality_failed" : "evidence_quality_checked",
      output: { missingEvidence: assessment.missingEvidence, invalidEvidence: assessment.invalidEvidence }, handoff: "کیفیت ساختار شواهد و موارد نامشخص کنترل شد؛ محتوای وب مستقلاً مرور نشده است." },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: "blocked_pending_payout_verification",
      output: { sendPerformed: false, uploadPerformed: false }, handoff: "هیچ ثبت‌نام، ارسال، اتصال کیف پول یا تحویلی انجام نمی‌شود." },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: assessment.payoutProofValid ? "payout_evidence_present" : "payout_evidence_missing",
      output: { payoutProofValid: assessment.payoutProofValid }, handoff: "کیف پول داخلی از اثبات برداشت واقعی جدا نگه داشته شد." }
  ];
  return {
    ok: true, taskType: "platform_review", automationPolicy,
    project: { id: String(input.id || ""), title, createdAt: new Date().toISOString(), currentStage: "opportunity_triage", status: assessment.status, externalActionsPerformed: false },
    stages,
    assessment,
    modelExecution: { status: "not_run", providerConfigured: false, externalCalls: 0, privacy: "no external model processing" },
    eventLog: stages.map(stage => ({ event: "assistant_executed", assistant: stage.assistant, stage: stage.id, status: stage.status, modelReviewStatus: "not_run", at: new Date().toISOString() })),
    limitations: [
      "این مسیر اختصاصی platform_review است و دیگر به‌اشتباه وارد مسیر عمومی تولید محتوا نمی‌شود.",
      "این ارزیابی ساختار شواهد ذخیره‌شده را کنترل می‌کند؛ خودش مرور زنده وب یا ورود به صفحه احراز هویت‌شده Wallet/Withdraw انجام نمی‌دهد.",
      "کیف پول داخلی یا ادعای تبلیغاتی سایت، اثبات برداشت نیست؛ شواهد مستقل TXID یا گزارش‌های دست‌اول لازم است.",
      "نتیجه eligible_candidate تأیید نهایی نیست و به بازبینی انسانی نیاز دارد."
    ]
  };
}

export async function runAssistantPipeline(input = {}, { modelClient, tinyFishClient, tinyFishBrowserClient, imageExecutor, persistMedia, persistTextArtifact, requireDurableArtifactPersistence = false, ownerId, resumeCheckpoint = null, onCheckpoint, onBrowserPreview, opportunityWorkflowEnabled = false } = {}) {
  const taskType = typeof input.taskType === "string" ? input.taskType.trim() : "";
  const opportunityTypes = new Set(["opportunity", "client_opportunity", "platform_review", "opportunity_scan"]);
  const supportedTypes = new Set(["task_execution", "creative_task", "general_task", "project_ops", ...opportunityTypes]);
  if (!taskType || !supportedTypes.has(taskType)) {
    return { ok: false, status: "unsupported_workflow_type", error: "Assistant worker rejected a missing or unsupported workflow type." };
  }
  input = { ...input, taskType };
  if (opportunityTypes.has(taskType) && opportunityWorkflowEnabled !== true) {
    return { ok: false, status: "opportunity_workflow_paused", error: "Opportunity workflows are paused until task execution is complete and verified." };
  }
  const checkpointOptions = { resumeCheckpoint, onCheckpoint, onBrowserPreview };
  const title = String(input.title || "").trim();
  if (!title) return { ok: false, error: "عنوان پروژه الزامی است." };
  if (input.taskType === "project_ops") return runProjectOpsAssistant(input);
  if (input.taskType === "platform_review") return await platformReviewOnlyResult(input);
  if (input.taskType === "task_execution" || input.taskType === "creative_task" || input.taskType === "general_task") {
    const result = await routeTaskExecution(input, { modelClient, tinyFishClient, tinyFishBrowserClient, imageExecutor, persistMedia, persistTextArtifact, requireDurableArtifactPersistence, ownerId, ...checkpointOptions });
    if (!result?.ok) return result;
    const earningsDraft = auditEarning({
      source: String(input.platform || input.sourceUrl || title),
      orderId: String(input.orderId || input.id || title),
      currency: input.currency,
      expectedAmount: input.expectedAmount,
      paymentStatus: "pending",
      receivedAmount: "",
      feeAmount: input.feeAmount || "0",
      notes: "پیش‌نویس خودکار حساب درآمد؛ تا ثبت و راستی‌آزمایی دریافت، درآمد واقعی محسوب نمی‌شود."
    });
    const missingBeforeAudit = earningsDraft.missing.filter((field) => ["currency", "expectedAmount"].includes(field));
    const deliveryStage = result.stages?.find((stage) => stage.id === "delivery_preparation");
    const rightsEvidenceVerification = deliveryStage?.output?.rightsEvidenceVerification ||
      (String(input.rightsEvidenceReference || "").trim() ? "reference_recorded_not_verified" : "not_provided");
    const stages = (result.stages || []).map((stage) => stage.id === "earnings_audit" ? {
      ...stage,
      status: missingBeforeAudit.length ? "needs_payment_inputs" : "pending_payment_audit",
      output: { ...(stage.output || {}), structuredLedgerDraft: earningsDraft, paymentVerificationPerformed: false }
    } : stage);
    return {
      ...result,
      stages,
      earningsDraft,
      intakeValidation: {
        status: missingBeforeAudit.length ? "needs_input" : "intake_complete_for_audit",
        missingBeforeAudit,
        deliveryPrerequisites: rightsEvidenceVerification === "reference_recorded_not_verified"
          ? ["rights_evidence_human_review"]
          : ["rightsEvidenceReference", "rights_evidence_human_review"],
        rightsEvidenceReferenceRecorded: Boolean(String(input.rightsEvidenceReference || "").trim()),
        rightsEvidenceVerification,
        externalVerificationPerformed: false
      }
    };
  }

  const evidenceByField = input.evidenceByField && typeof input.evidenceByField === "object"
    ? input.evidenceByField
    : parseOpportunityEvidence(input.evidenceText || "");
  const opportunity = assessOpportunity({
    sourceUrl: input.sourceUrl, countryCheck: input.countryCheck,
    citizenshipAcceptance: input.citizenshipAcceptance,
    passportAcceptance: input.passportAcceptance,
    identityDocumentAcceptance: input.identityDocumentAcceptance,
    sanctionsStatus: input.sanctionsStatus,
    sanctionsScope: input.sanctionsScope,
    sanctionsEvidenceOfficial: input.sanctionsEvidenceOfficial === true,
    sanctionsEvidenceQuote: input.sanctionsEvidenceQuote, phoneVerification: input.phoneVerification, payout: input.payout,
    payoutProvider: input.payoutProvider, withdrawalRoute: input.withdrawalRoute,
    deposit: input.deposit, paymentAsset: input.paymentAsset, network: input.network,
    minimum: input.minimum, fee: input.fee, kyc: input.kyc, evidenceByField
  });

  // Discovered opportunity jobs are triage-only and must never call external models.
  if (input.taskType === "opportunity" || input.taskType === "opportunity_scan") {
    return await opportunityTriageOnlyResult({ ...input, evidenceByField }, opportunity, modelClient, checkpointOptions, tinyFishClient);
  }

  const production = buildCreativeProductionPlan({
    contentType: input.contentType, platform: input.platform, product: input.product,
    audience: input.audience, message: input.message, specifications: input.specifications,
    existingAssets: input.existingAssets, rights: input.rights, budget: input.budget || "0"
  });
  const productionPrompt = buildProductionPrompt(input);
  production.productionPrompt = productionPrompt;
  production.summary = production.ready
    ? "برنامه و دستور آماده تولید ساخته شد؛ تولید رسانه فقط پس از اتصال ابزار مربوطه ممکن است."
    : production.summary;

  const rightsEvidenceReference = String(input.rightsEvidenceReference || "").trim();
  const rightsStatus = input.rights === "owned" ? "owned" : input.rights === "licensed" ? "licensed" : input.rights === "client_supplied" ? "client_supplied" : "unknown";
  const quality = reviewCreativeDeliverable({
    brief: [input.message, input.specifications].filter(Boolean).join("\n"),
    deliverable: production.stages.join("\n"), format: input.specifications,
    rightsStatus, rightsEvidenceReference, checks: {}
  });

  const requiredAssets = splitLines(input.requiredAssets || input.existingAssets);
  const deliveryRights = rightsStatus === "owned" ? "confirmed_owned" : rightsStatus === "client_supplied" ? "client_permission" : rightsStatus;
  const delivery = prepareDeliveryPack({
    orderId: String(input.orderId || title), brief: [input.message, input.specifications].filter(Boolean).join("\n"),
    clientName: input.clientName, deliveryChannel: input.deliveryChannel, version: input.version || "v1",
    requiredAssets, includedAssets: splitLines(input.includedAssets), format: input.specifications,
    qcStatus: quality.status, rightsStatus: deliveryRights,
    rightsEvidenceReference,
    outstanding: quality.unchecked.map((item) => item.label).concat(quality.missing)
  });

  const earnings = auditEarning({
    source: String(input.platform || title), orderId: String(input.orderId || title),
    currency: input.currency, expectedAmount: input.expectedAmount, paymentStatus: "pending",
    receivedAmount: "", feeAmount: input.feeAmount || "0",
    notes: "پیش‌نویس خودکار؛ تا زمان ثبت و راستی‌آزمایی دریافت، درآمد محسوب نمی‌شود."
  });

  // Each assistant receives a separate, privacy-filtered advisory request.
  // Model output can never override deterministic eligibility, QC, delivery, or payment gates.
  const modelReviews = await runFiveAssistantReviews({
    input, production, quality, delivery, earnings, opportunity, modelClient,
    resumeReviews: resumeCheckpoint?.resumeData?.modelReviews || [],
    pendingAssistantId: resumeCheckpoint?.resumeData?.pendingAssistantId || null,
    onCheckpoint
  });
  const modelReviewById = new Map(modelReviews.reviews.map(review => [review.id, review]));

  const stages = [
    { id: "opportunity_triage", assistant: "Opportunity Triage", status: opportunity.status, output: opportunity, handoff: "اطلاعات کشور، تابعیت، KYC، پرداخت و مدارک به پرونده پروژه منتقل شد." },
    { id: "creative_production", assistant: "Creative Producer", status: production.ready ? "plan_created" : "needs_input", output: production, handoff: "بریف و محدودیت‌های تولید برای بازبینی کیفیت ارسال شد." },
    { id: "quality_review", assistant: "Quality Reviewer", status: quality.status, output: quality, handoff: "چک‌لیست ناقص به آماده‌سازی تحویل منتقل شد؛ فایل رسانه‌ای مستقلاً بررسی نشده است." },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: delivery.status, output: delivery, handoff: "بسته تحویل ساخته شد؛ ارسال و آپلود غیرفعال است." },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: earnings.status, output: earnings, handoff: "دفتر درآمد به‌صورت پیش‌نویس در انتظار پرداخت ساخته شد." }
  ].map(stage => ({
    ...stage,
    modelReview: modelReviewById.get(stage.id) || null
  }));

  return {
    ok: true,
    project: { id: String(input.id || ""), title, createdAt: new Date().toISOString(), currentStage: "opportunity_triage", status: "review_required", externalActionsPerformed: false },
    stages,
    modelExecution: {
      status: modelReviews.status,
      providerConfigured: modelReviews.providerConfigured,
      externalCalls: modelReviews.externalCalls,
      privacy: modelReviews.privacy
    },
    eventLog: stages.map((stage) => ({
      event: "assistant_executed", assistant: stage.assistant, stage: stage.id,
      status: stage.status, modelReviewStatus: stage.modelReview?.status || "not_run",
      at: new Date().toISOString()
    })),
    limitations: [
      "پنج ماژول قواعدمحور همچنان مرجع وضعیت‌ها و گیت‌های ایمنی هستند؛ خروجی مدل فقط نظر کمکی است و نمی‌تواند واجدشرایط‌بودن، کیفیت، تحویل یا دریافت وجه را تأیید کند.",
      "مدل متصل‌شده در این مرحله دسترسی وب ندارد؛ فرصت‌ها، لینک‌ها، KYC، کشورها، حقوق محتوا و پرداخت‌ها مستقلاً راستی‌آزمایی نمی‌شوند.",
      "اطلاعات هویتی، تابعیت، محل اقامت، گذرنامه، جزئیات KYC، شناسه حساب، مبالغ دقیق، آدرس کیف پول و شناسه تراکنش به مدل ارسال نمی‌شوند.",
      "هیچ ثبت‌نام، هزینه، اتصال کیف پول، آپلود، ارسال پیام، پذیرش سفارش یا اقدام خارجی انجام نمی‌شود."
    ]
  };
}
