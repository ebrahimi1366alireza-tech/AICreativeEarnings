const clean = (value, max = 2400) => String(value ?? "").replace(/[\\u0000-\\u001F\\u007F]/g, " ").trim().slice(0, max);

const STAGES = [
  {
    id: "opportunity_triage",
    assistant: "Opportunity Triage",
    title: "تعیین کار بعدی با بیشترین اثر",
    build: (ctx) => ({
      objective: ctx.goal,
      blockers: ctx.constraints ? [ctx.constraints] : [],
      requiredEvidence: ["وضعیت فعلی مخزن و شاخه اصلی", "فایل‌ها و تست‌های مرتبط", "محدودیت‌های دسترسی و هزینه"],
      nextAction: "ابتدا شواهد مخزن و CI بررسی شود؛ هیچ وضعیت نامعلوم، موفق فرض نشود."
    })
  },
  {
    id: "creative_production",
    assistant: "Creative Producer",
    title: "تبدیل هدف به بسته اجرایی",
    build: (ctx) => ({
      workPackage: ctx.goal,
      executionOrder: ["بازبینی کد و وابستگی‌ها", "انتخاب کوچک‌ترین تغییر قابل‌تست", "پیاده‌سازی روی شاخه مستقل", "افزودن تست رگرسیون"],
      acceptanceCriteria: ["تغییر با هدف کاربر منطبق باشد", "تست مرتبط اضافه شود", "هیچ هزینه یا سرویس پولی فعال نشود"]
    })
  },
  {
    id: "quality_review",
    assistant: "Quality Reviewer",
    title: "کنترل کیفیت و ریسک",
    build: () => ({
      checks: ["Lint", "TypeScript/build", "تست واحد مرتبط", "بررسی diff و اسرار", "بررسی عدم تغییر رفتارهای ایمنی"],
      blockConditions: ["تست ناموفق", "نیاز به secret یا هزینه بدون مجوز", "تغییر خارج از دامنه"],
      status: "pending_execution"
    })
  },
  {
    id: "delivery_preparation",
    assistant: "Delivery Assistant",
    title: "آماده‌سازی تحویل قابل بازبینی",
    build: () => ({
      deliveryTarget: "شاخه مستقل و Pull Request پیش‌نویس",
      requiredArtifacts: ["کد و تست", "خلاصه تغییرات", "نتیجه واقعی CI", "محدودیت‌ها و کارهای باقی‌مانده"],
      externalActions: "بدون merge، deploy یا اقدام روی حساب‌های بیرونی"
    })
  },
  {
    id: "earnings_audit",
    assistant: "Earnings Auditor",
    title: "کنترل هزینه و مجوز",
    build: () => ({
      costPolicy: "فقط ابزارها و سهمیه‌های رایگانِ تأییدشده؛ هیچ خرید یا API پولی",
      approvalGates: ["هزینه جدید", "دسترسی یا secret جدید", "merge", "deploy"],
      status: "no_spend_no_release"
    })
  }
];

export function runProjectOpsAssistant(input = {}) {
  const title = clean(input.title, 180);
  const goal = clean(input.projectGoal || input.message || title);
  if (!title || !goal) return { ok: false, error: "عنوان و هدف کار پروژه الزامی است." };
  const context = {
    goal,
    constraints: clean(input.projectConstraints || input.specifications),
    repoContext: clean(input.repoContext, 4000)
  };
  const stages = STAGES.map((stage) => ({
    id: stage.id,
    assistant: stage.assistant,
    status: "ready_for_execution",
    output: { title: stage.title, ...stage.build(context) },
    handoff: "خروجی این مرحله برای مرحله بعدی ثبت شد؛ اقدام خارجی انجام نشده است.",
    externalActionPerformed: false
  }));
  return {
    ok: true,
    taskType: "project_ops",
    project: { title, status: "execution_plan_ready", externalActionsPerformed: false },
    stages,
    modelExecution: { status: "not_applicable", providerConfigured: false, externalCalls: 0, privacy: "این گردش‌کار قواعدمحور است و هیچ داده‌ای به مدل خارجی ارسال نمی‌کند." },
    limitations: ["این گردش‌کار برنامه و معیارهای اجرا می‌سازد؛ عامل کدنویسی متصل به GitHub باید تغییرات واقعی را انجام دهد.", "بدون merge، deploy، خرید یا فعال‌سازی سرویس پولی."],
    executionBoundary: "این گردش‌کار برنامه اجرایی می‌سازد؛ خودش به GitHub دسترسی نوشتن، اجرای کد، merge یا deploy ندارد. اجرای واقعی باید توسط عامل کدنویسی متصل به مخزن انجام و با شواهد CI ثبت شود."
  };
}
