const CAPABILITIES = [
  { id: "image", label: "تولید و ویرایش تصویر", inputs: ["brief", "reference_assets"], outputs: ["image"] },
  { id: "video", label: "سناریو، استوری‌بورد و طرح تولید ویدئو", inputs: ["brief", "reference_assets"], outputs: ["production_plan"] },
  { id: "audio", label: "سناریو، گویندگی و طرح تولید صدا", inputs: ["brief", "reference_assets"], outputs: ["production_plan"] },
  { id: "text", label: "مقاله، متن و محتوای تبلیغاتی", inputs: ["brief"], outputs: ["text"] },
  { id: "translation", label: "ترجمه و بومی‌سازی", inputs: ["source_text", "target_language"], outputs: ["text"] },
  { id: "transcription", label: "تبدیل گفتار به متن و زیرنویس", inputs: ["audio_or_video"], outputs: ["text", "subtitle"] },
  { id: "research", label: "پژوهش زنده با منابع عمومی چندزبانه و ارجاع", inputs: ["question"], outputs: ["research_report"] },
  { id: "survey", label: "طراحی پرسش‌نامه و منطق تحلیل پاسخ‌ها", inputs: ["survey_specification"], outputs: ["survey_draft"] },
  { id: "data_labeling", label: "برچسب‌گذاری ردیف‌های متنی (فقط فایل‌های متنی پشتیبانی‌شده)", inputs: ["text_rows", "labeling_rules"], outputs: ["labeled_text_rows"] },
  { id: "document", label: "پیش‌نویس متنی سند (Markdown؛ بدون ساخت DOCX/PDF)", inputs: ["source_text_or_brief"], outputs: ["markdown_draft"] },
  { id: "design", label: "تولید تصویر گرافیکی (خروجی تصویر؛ بدون فایل لایه‌باز یا ارائه)", inputs: ["brief", "brand_assets"], outputs: ["image"] },
  { id: "software_qa", label: "آزمایش وب‌سایت، اپلیکیشن و بازی", inputs: ["target", "test_cases"], outputs: ["test_report"] },
  { id: "browser_task", label: "اجرای کارهای مرورگری و فرم‌ها", inputs: ["task_instructions"], outputs: ["task_evidence"] },
  { id: "coding", label: "برنامه‌نویسی و رفع اشکال", inputs: ["requirements", "repository_or_files"], outputs: ["code_changes"] }
];

const ALIASES = new Map([
  ["photo", "image"], ["picture", "image"], ["عکس", "image"], ["تصویر", "image"],
  ["film", "video"], ["ویدیو", "video"], ["فیلم", "video"],
  ["music", "audio"], ["sound", "audio"], ["موسیقی", "audio"], ["صوت", "audio"],
  ["article", "text"], ["copywriting", "text"], ["مقاله", "text"], ["متن", "text"],
  ["ترجمه", "translation"], ["subtitle", "transcription"], ["زیرنویس", "transcription"],
  ["تحقیق", "research"], ["نظرسنجی", "survey"], ["labeling", "data_labeling"],
  ["برچسب‌گذاری", "data_labeling"], ["document_conversion", "document"], ["سند", "document"],
  ["graphic_design", "design"], ["طراحی", "design"], ["testing", "software_qa"], ["qa", "software_qa"],
  ["تست", "software_qa"], ["browser", "browser_task"], ["مرورگر", "browser_task"],
  ["programming", "coding"], ["کدنویسی", "coding"]
]);
const BY_ID = new Map(CAPABILITIES.map((item) => [item.id, item]));
const MODEL_DRAFT_TYPES = new Set(["video", "audio", "text", "translation", "research", "survey", "data_labeling", "document", "coding"]);

/**
 * Reports provider readiness, not permission to execute a specific job.
 * Per-job consent, budget, rights and human checkpoints remain separate gates.
 */
function readinessFor(capability, providers = {}) {
  if (MODEL_DRAFT_TYPES.has(capability.id)) {
    const configured = providers.modelClient?.status === "ready";
    const verified = providers.modelClient?.connectionVerified === true;
    const researchSourcesConfigured = capability.id !== "research" ||
      (providers.researchSourceProvider?.status === "ready" && typeof providers.researchSourceProvider?.search === "function");
    const providerConnected = verified && researchSourcesConfigured;
    return {
      executionStatus: !configured
        ? "provider_not_connected"
        : !verified
          ? "provider_configured_unverified"
          : !researchSourcesConfigured
            ? "research_sources_not_connected"
            : "provider_ready_requires_job_approval",
      providerConfigured: configured,
      providerConnectionVerified: verified,
      providerConnected,
      ...(capability.id === "research" ? { researchSourcesConfigured } : {}),
      canExecute: false,
      outputMode: ["video", "audio"].includes(capability.id) ? "production_plan_draft" : "text_draft"
    };
  }
  if (["image", "design"].includes(capability.id)) {
    const configured = providers.imageExecutor?.status === "ready";
    const verified = providers.imageExecutor?.connectionVerified === true;
    const storageConnected = typeof providers.persistMedia === "function";
    const ready = configured && verified && storageConnected;
    const executionStatus = !configured
      ? "provider_not_connected"
      : !storageConnected
        ? "storage_not_connected"
        : verified
          ? "provider_ready_requires_job_approval"
          : "provider_configured_unverified";
    return {
      executionStatus,
      providerConfigured: configured,
      providerConnectionVerified: verified,
      providerConnected: verified,
      storageConnected,
      canExecute: false,
      outputMode: capability.id === "design" ? "private_image_draft" : "private_media_draft"
    };
  }
  return {
    executionStatus: "executor_not_connected",
    providerConfigured: false,
    providerConnectionVerified: false,
    providerConnected: false,
    canExecute: false,
    outputMode: "not_available"
  };
}

export function listTaskCapabilities(providers = {}) {
  return CAPABILITIES.map((item) => ({
    ...item,
    ...readinessFor(item, providers),
    humanApprovalRequired: true
  }));
}

export function getTaskCapability(taskType, providers = {}) {
  const raw = String(taskType || "").trim().toLowerCase();
  const id = BY_ID.has(raw) ? raw : ALIASES.get(raw);
  const capability = id ? BY_ID.get(id) : null;
  if (!capability) return { found: false, id: "unknown", executionStatus: "unsupported_task_type", providerConnected: false, canExecute: false };
  return {
    found: true,
    ...capability,
    ...readinessFor(capability, providers),
    humanApprovalRequired: true,
    limitation: "آمادگی ارائه‌دهنده به معنی مجوز اجرای این تسک نیست؛ رضایت پردازش خارجی، بودجه، حقوق محتوا و تأییدهای انسانی در هر تسک جداگانه بررسی می‌شوند."
  };
}
