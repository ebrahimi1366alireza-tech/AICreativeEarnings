const CAPABILITIES = [
  { id: "image", label: "تولید و ویرایش تصویر", inputs: ["brief", "reference_assets"], outputs: ["image"] },
  { id: "video", label: "تولید و ویرایش ویدئو", inputs: ["brief", "reference_assets"], outputs: ["video"] },
  { id: "audio", label: "تولید موسیقی و صدا", inputs: ["brief", "reference_assets"], outputs: ["audio"] },
  { id: "text", label: "مقاله، متن و محتوای تبلیغاتی", inputs: ["brief"], outputs: ["text"] },
  { id: "translation", label: "ترجمه و بومی‌سازی", inputs: ["source_text", "target_language"], outputs: ["text"] },
  { id: "transcription", label: "تبدیل گفتار به متن و زیرنویس", inputs: ["audio_or_video"], outputs: ["text", "subtitle"] },
  { id: "research", label: "تحقیق و جمع‌آوری اطلاعات", inputs: ["question", "sources"], outputs: ["research_report"] },
  { id: "survey", label: "پرسش‌نامه و نظرسنجی", inputs: ["survey_specification"], outputs: ["survey_response"] },
  { id: "data_labeling", label: "برچسب‌گذاری و ارزیابی داده", inputs: ["dataset", "labeling_rules"], outputs: ["labeled_data"] },
  { id: "document", label: "ساخت، ویرایش و تبدیل اسناد", inputs: ["source_file_or_brief"], outputs: ["document"] },
  { id: "design", label: "طراحی گرافیک و ارائه", inputs: ["brief", "brand_assets"], outputs: ["design_file"] },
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

export function listTaskCapabilities() {
  return CAPABILITIES.map((item) => ({
    ...item, executionStatus: "provider_not_connected", canExecute: false, humanApprovalRequired: true
  }));
}

export function getTaskCapability(taskType) {
  const raw = String(taskType || "").trim().toLowerCase();
  const id = BY_ID.has(raw) ? raw : ALIASES.get(raw);
  const capability = id ? BY_ID.get(id) : null;
  if (!capability) return { found: false, id: "unknown", executionStatus: "unsupported_task_type", canExecute: false };
  return {
    found: true, ...capability, executionStatus: "provider_not_connected", canExecute: false,
    humanApprovalRequired: true,
    limitation: "این رجیستری نوع تسک و قرارداد ورودی/خروجی را مشخص می‌کند؛ اتصال ابزار تولید یا اجرای واقعی را ایجاد نمی‌کند."
  };
}
