import { assessOpportunity, parseOpportunityEvidence } from "./opportunity-triage.mjs";
import { buildCreativeProductionPlan } from "./creative-producer.mjs";
import { buildProductionPrompt } from "./production-prompt.mjs";
import { reviewCreativeDeliverable } from "./quality-reviewer.mjs";
import { prepareDeliveryPack } from "./delivery-assistant.mjs";
import { auditEarning } from "./earnings-auditor.mjs";
import { runFiveAssistantReviews } from "./five-assistant-model-reviews.mjs";
import { runProjectOpsAssistant } from "./project-ops-assistant.mjs";

const splitLines = (value) => String(value || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

export async function runAssistantPipeline(input = {}, { modelClient } = {}) {
  const title = String(input.title || "").trim();
  if (!title) return { ok: false, error: "عنوان پروژه الزامی است." };
  if (input.taskType === "project_ops") return runProjectOpsAssistant(input);

  const evidenceByField = parseOpportunityEvidence(input.evidenceText || "");
  const opportunity = assessOpportunity({
    sourceUrl: input.sourceUrl, countryCheck: input.countryCheck,
    citizenshipAcceptance: input.citizenshipAcceptance, payout: input.payout,
    payoutProvider: input.payoutProvider, withdrawalRoute: input.withdrawalRoute,
    deposit: input.deposit, paymentAsset: input.paymentAsset, network: input.network,
    minimum: input.minimum, fee: input.fee, kyc: input.kyc, evidenceByField
  });

  // A hard eligibility rejection must stop the worker pipeline before any
  // production planning, external model call, delivery preparation, or earnings draft.
  // Keep this guard in the deployed Edge Function pipeline as well as the app library.
  if (opportunity.status === "ineligible") {
    const blockedStages = [
      { id: "creative_production", assistant: "Creative Producer", status: "blocked", reason: "فرصت به دلیل عدم احراز شرایط یا مغایرت با سیاست ورود رد شده است؛ تولید اجرا نشد." },
      { id: "quality_review", assistant: "Quality Reviewer", status: "blocked", reason: "به دلیل رد قطعی فرصت، بررسی کیفیت اجرا نشد." },
      { id: "delivery_preparation", assistant: "Delivery Assistant", status: "blocked", reason: "به دلیل رد قطعی فرصت، بسته تحویل ساخته نشد." },
      { id: "earnings_audit", assistant: "Earnings Auditor", status: "blocked", reason: "به دلیل رد قطعی فرصت، پیش‌نویس درآمد ایجاد نشد." }
    ];
    const stages = [
      { id: "opportunity_triage", assistant: "Opportunity Triage", status: "ineligible", output: opportunity, handoff: "رد قطعی ثبت شد؛ همه مراحل بعدی متوقف شدند." },
      ...blockedStages
    ];
    return {
      ok: true,
      project: {
        id: String(input.id || ""),
        title,
        createdAt: new Date().toISOString(),
        currentStage: "opportunity_triage",
        status: "blocked",
        externalActionsPerformed: false
      },
      stages,
      modelExecution: {
        status: "skipped_ineligible",
        providerConfigured: Boolean(modelClient?.enabled),
        externalCalls: 0,
        privacy: "هیچ درخواست خارجی به مدل ارسال نشد."
      },
      eventLog: stages.map(stage => ({
        event: "assistant_blocked",
        assistant: stage.assistant,
        stage: stage.id,
        status: stage.status,
        modelReviewStatus: "not_run",
        at: new Date().toISOString()
      })),
      limitations: [
        "فرصت به دلیل رد قطعی کشور، تابعیت یا هزینه اجباری مسدود شد.",
        "هیچ برنامه یا فایل رسانه‌ای تولید نشد؛ هیچ مدل خارجی فراخوانی نشد.",
        "هیچ بسته تحویل، پیش‌نویس درآمد، پرداخت یا اقدام خارجی ایجاد نشد."
      ]
    };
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
    input, production, quality, delivery, earnings, opportunity, modelClient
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
