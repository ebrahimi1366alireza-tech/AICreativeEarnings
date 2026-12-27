import { assessOpportunity, parseOpportunityEvidence } from "./opportunity-triage.mjs";
import { buildCreativeProductionPlan } from "./creative-producer.mjs";
import { reviewCreativeDeliverable } from "./quality-reviewer.mjs";
import { prepareDeliveryPack } from "./delivery-assistant.mjs";
import { auditEarning } from "./earnings-auditor.mjs";
import { evaluatePlatformEligibility } from "./platform-eligibility.mjs";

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


function opportunityTriageOnlyResult(input, opportunity) {
  const intakeValidation = validateOpportunityIntake(input);
  const title = String(input.title || "").trim();
  const brief = [input.message, input.specifications].filter(Boolean).join("\n") || title;
  const production = buildCreativeProductionPlan({
    contentType: input.contentType || "other", platform: input.platform,
    product: input.product || title, audience: input.audience || "مشتری سفارش‌دهنده",
    message: brief, specifications: input.specifications || "طبق شرح آگهی اصلی",
    existingAssets: input.existingAssets, rights: input.rights || "unknown", budget: "0"
  });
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

  const stages = [
    { id: "opportunity_triage", assistant: "Opportunity Triage", status: opportunity.status, output: opportunity, handoff: "وضعیت کشور، تابعیت، KYC، تلفن، هزینه و پرداخت فقط بر پایه شواهد موجود ارزیابی شد." },
    { id: "creative_production", assistant: "Creative Producer", status: production.ready ? "plan_ready_after_acceptance" : "needs_input", output: production, handoff: "فقط پیش‌نویس برنامه تولید؛ اجرای واقعی تا پذیرش فرصت متوقف است." },
    { id: "quality_review", assistant: "Quality Reviewer", status: "blocked_pending_acceptance", output: quality, handoff: "کنترل برنامه انجام شد؛ فایل نهایی و حقوق محتوا هنوز بررسی نشده‌اند." },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: "blocked_pending_acceptance", output: delivery, handoff: "چک‌لیست تحویل پیش‌نویس است؛ هیچ فایل یا پیامی ارسال نمی‌شود." },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: "not_started_no_accepted_order", output: earnings, handoff: "فقط پیش‌نمایش دفتر درآمد؛ هیچ درآمدی ثبت یا دریافت‌شده فرض نشده است." }
  ];
  return {
    ok: true,
    taskType: input.taskType,
    project: {
      id: String(input.id || ""), title, createdAt: new Date().toISOString(),
      currentStage: "opportunity_triage", status: opportunity.status,
      externalActionsPerformed: false
    },
    stages,
    intakeValidation,
    eventLog: stages.map((stage) => ({
      event: "assistant_executed", assistant: stage.assistant,
      stage: stage.id, status: stage.status, at: new Date().toISOString()
    })),
    limitations: [
      "هر پنج ماژول برای غربال و آماده‌سازی پیش‌نویس اجرا شدند؛ هیچ‌کدام فرصت را خودکار قبول یا ارسال نمی‌کنند.",
      "لینک و محتوای منابع خارجی مستقلاً راستی‌آزمایی نشده‌اند؛ موارد نامشخص همچنان نیازمند بررسی انسانی‌اند.",
      "برنامه تولید، کنترل کیفیت و تحویل فقط پیش‌نویس‌اند و تا پذیرش فرصت و تأیید حقوق/فایل اجرا نمی‌شوند.",
      "هیچ ثبت‌نام، هزینه، اتصال کیف پول، آپلود، ارسال پیام، پذیرش سفارش یا اقدام مالی انجام نمی‌شود."
    ]
  };
}


function platformReviewOnlyResult(input) {
  const evidence = input.platformEvidence && typeof input.platformEvidence === "object"
    ? input.platformEvidence
    : {};
  const eligibility = evaluatePlatformEligibility({ nationality: "Iran" }, evidence);
  return {
    ok: true,
    taskType: "platform_review",
    project: {
      id: String(input.id || ""),
      title: String(input.title || input.platform || "Platform review"),
      createdAt: new Date().toISOString(),
      currentStage: "platform_evidence_review",
      status: eligibility.status,
      externalActionsPerformed: false
    },
    stages: [{
      id: "platform_evidence_review",
      assistant: "Opportunity Triage",
      status: eligibility.status,
      output: {
        platform: String(input.platform || ""),
        sourceUrl: String(input.sourceUrl || ""),
        category: String(input.category || (/rollercoin/i.test(String(input.platform || input.sourceUrl || "")) ? "browser_game" : "unknown")),
        eligibility,
        requiredEvidence: [
          "explicit passport/nationality acceptance with exact scope",
          "explicit Iranian passport/nationality restrictions and sanctions scope; IP and residence country are not eligibility gates",
          "internal wallet and official Withdraw page",
          "crypto assets, networks, minimum withdrawal and platform/network fees",
          "independent real-user payout reports, preferably verifiable transaction IDs",
          "mandatory deposit, subscription, stake, purchase and withdrawal-unlock fee checks"
        ],
        researchNotPerformedByWorker: true
      },
      handoff: "بررسی ساختاریافته فقط بر اساس شواهد پیوست‌شده؛ این Worker خودش وب‌گردی یا تأیید برداشت انجام نمی‌دهد."
    }],
    eventLog: [{
      event: "platform_evidence_review",
      assistant: "Opportunity Triage",
      stage: "platform_evidence_review",
      status: eligibility.status,
      at: new Date().toISOString()
    }],
    limitations: [
      "این مسیر برای platform_review از مسیر تولید محتوای عمومی جدا شده است.",
      "Worker به‌تنهایی وب‌گردی نمی‌کند؛ شواهد رسمی و گزارش‌های کاربران باید پیش از ارسال در platformEvidence ثبت شوند.",
      "فهرست کشورها بدون scope صریح، ممنوعیت پاسپورت ایرانی محسوب نمی‌شود.",
      "وجود کیف پول داخلی اثبات پرداخت واقعی نیست؛ گزارش مستقل کاربران و در صورت امکان TXID لازم است.",
      "اطلاعات نامشخص review_required می‌ماند؛ هیچ ثبت‌نام، اتصال کیف پول یا تراکنشی انجام نمی‌شود."
    ]
  };
}
export function runAssistantPipeline(input = {}) {
  if (input.taskType === "platform_review") return platformReviewOnlyResult(input);
  const title = String(input.title || "").trim();
  if (!title) return { ok: false, error: "عنوان پروژه الزامی است." };

  // Stage 1 -> 2: the opportunity decision and evidence are carried into the production brief.
  const evidenceByField = input.evidenceByField && typeof input.evidenceByField === "object"\n    ? input.evidenceByField\n    : parseOpportunityEvidence(input.evidenceText || "");
  const opportunity = assessOpportunity({
    sourceUrl: input.sourceUrl,
    countryCheck: input.countryCheck,
    citizenshipAcceptance: input.citizenshipAcceptance,\n    passportAcceptance: input.passportAcceptance,\n    identityDocumentAcceptance: input.identityDocumentAcceptance,\n    sanctionsStatus: input.sanctionsStatus,\n    sanctionsScope: input.sanctionsScope,\n    sanctionsEvidenceOfficial: input.sanctionsEvidenceOfficial === true,\n    sanctionsEvidenceQuote: input.sanctionsEvidenceQuote,
    phoneVerification: input.phoneVerification,
    payout: input.payout,
    payoutProvider: input.payoutProvider,
    withdrawalRoute: input.withdrawalRoute,
    deposit: input.deposit,
    paymentAsset: input.paymentAsset,
    network: input.network,
    minimum: input.minimum,
    fee: input.fee,
    kyc: input.kyc,
    evidenceByField
  });

  // Discovered opportunity jobs are triage-only, not creative production orders.
  if (input.taskType === "opportunity" || input.taskType === "opportunity_scan") {
    return opportunityTriageOnlyResult(input, opportunity);
  }

  const production = buildCreativeProductionPlan({
    contentType: input.contentType,
    platform: input.platform,
    product: input.product,
    audience: input.audience,
    message: input.message,
    specifications: input.specifications,
    existingAssets: input.existingAssets,
    rights: input.rights,
    budget: input.budget || "0"
  });

  // Stage 3: downstream assistant receives the exact brief and rights state.
  const rightsEvidenceReference = String(input.rightsEvidenceReference || "").trim();
  const rightsStatus = input.rights === "owned" ? "owned" : input.rights === "licensed" ? "licensed" : input.rights === "client_supplied" ? "client_supplied" : "unknown";
  const quality = reviewCreativeDeliverable({
    brief: [input.message, input.specifications].filter(Boolean).join("\n"),
    deliverable: production.stages.join("\n"),
    format: input.specifications,
    rightsStatus,
    rightsEvidenceReference,
    checks: {}
  });

  // Stage 4: delivery receives the production manifest and QC gate. Nothing is uploaded or sent.
  const requiredAssets = splitLines(input.requiredAssets || input.existingAssets);
  const deliveryRights = rightsStatus === "owned" ? "confirmed_owned" : rightsStatus === "client_supplied" ? "client_permission" : rightsStatus;
  const delivery = prepareDeliveryPack({
    orderId: String(input.orderId || title),
    brief: [input.message, input.specifications].filter(Boolean).join("\n"),
    clientName: input.clientName,
    deliveryChannel: input.deliveryChannel,
    version: input.version || "v1",
    requiredAssets,
    includedAssets: splitLines(input.includedAssets),
    format: input.specifications,
    qcStatus: quality.status,
    rightsStatus: deliveryRights,
    rightsEvidenceReference,
    outstanding: quality.unchecked.map((item) => item.label).concat(quality.missing)
  });

  // Stage 5: create an honest pending ledger draft; never treat it as received income.
  const earnings = auditEarning({
    source: String(input.platform || title),
    orderId: String(input.orderId || title),
    currency: input.currency,
    expectedAmount: input.expectedAmount,
    paymentStatus: "pending",
    receivedAmount: "",
    feeAmount: input.feeAmount || "0",
    notes: "پیش‌نویس خودکار؛ تا زمان ثبت و راستی‌آزمایی دریافت، درآمد محسوب نمی‌شود."
  });

  const stages = [
    { id: "opportunity_triage", assistant: "Opportunity Triage", status: opportunity.status, output: opportunity, handoff: "اطلاعات کشور، تابعیت، KYC، پرداخت و مدارک به پرونده پروژه منتقل شد." },
    { id: "creative_production", assistant: "Creative Producer", status: production.ready ? "plan_created" : "needs_input", output: production, handoff: "بریف و محدودیت‌های تولید برای بازبینی کیفیت ارسال شد." },
    { id: "quality_review", assistant: "Quality Reviewer", status: quality.status, output: quality, handoff: "چک‌لیست ناقص به آماده‌سازی تحویل منتقل شد؛ هیچ فایل یا مجوزی مستقل بررسی نشده است." },
    { id: "delivery_preparation", assistant: "Delivery Assistant", status: delivery.status, output: delivery, handoff: "بسته تحویل ساخته شد؛ ارسال و آپلود غیرفعال است." },
    { id: "earnings_audit", assistant: "Earnings Auditor", status: earnings.status, output: earnings, handoff: "دفتر درآمد به‌صورت پیش‌نویس در انتظار پرداخت ساخته شد." }
  ];

  return {
    ok: true,
    project: { id: String(input.id || ""), title, createdAt: new Date().toISOString(), currentStage: "opportunity_triage", status: "review_required", externalActionsPerformed: false },
    stages,
    eventLog: stages.map((stage) => ({ event: "assistant_executed", assistant: stage.assistant, stage: stage.id, status: stage.status, at: new Date().toISOString() })),
    limitations: [
      "این زنجیره پنج ماژول محلی را به‌صورت ترتیبی اجرا و خروجی ساختاریافته را بین آن‌ها منتقل می‌کند؛ عامل‌های مستقل ابری یا مدل زبانی در این نسخه اجرا نمی‌شوند.",
      "منابع، حقوق محتوا، فایل‌ها و دریافت وجه به‌طور مستقل راستی‌آزمایی نمی‌شوند.",
      "هیچ ثبت‌نام، هزینه، اتصال کیف پول، آپلود، ارسال پیام یا اقدام خارجی انجام نمی‌شود."
    ]
  };
}
