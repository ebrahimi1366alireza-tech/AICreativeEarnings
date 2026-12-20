import { routeTaskExecution } from "../supabase/functions/assistant-jobs-worker/task-execution-router.mjs";
import { createAssistantModelClient } from "../supabase/functions/assistant-jobs-worker/ai-model-adapter.mjs";

if (process.env.AI_MODEL_FREE_TIER_CONFIRMED !== "true") {
  throw new Error("This smoke test is restricted to an explicitly confirmed Gemini Free Tier project.");
}
if (process.env.AI_MODEL_PAID_USAGE_APPROVED === "true") {
  throw new Error("Paid model usage is not approved for this smoke test.");
}

const apiKey = process.env.GEMINI_API_KEY || "";
const modelName = process.env.AI_MODEL_NAME || "gemini-3.1-flash-lite";
const modelClient = createAssistantModelClient({
  enabled: Boolean(apiKey),
  apiKey,
  model: modelName,
  baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
  timeoutMs: 60_000
});
if (!modelClient.enabled) throw new Error("Free-tier Gemini provider is not configured.");

const connection = await modelClient.verifyConnection();
if (!connection?.ok) {
  throw new Error("Gemini model verification failed: " + String(connection?.reason || "unknown"));
}
console.log(JSON.stringify({
  test: "live-task-execution-smoke",
  model: modelName,
  providerConnection: "verified",
  freeTierConfirmed: true,
  paidUsageApproved: false,
  persistence: "mocked; no production Storage write",
  externalDelivery: "disabled",
  pacing: "20-second pause between task types to stay below Free Tier RPM"
}));

const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const testLeaseToken = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const tasks = [
  {
    name: "article_text",
    input: {
      id: "11111111-1111-4111-8111-111111111111",
      title: "مقاله آزمایشی بهره‌وری انرژی",
      contentType: "text",
      brief: "یک مقاله فارسی ساختارمند و کاربردی درباره کاهش مصرف انرژی در خانه بنویس. عنوان، مقدمه، سه بخش عملی، جمع‌بندی و نکات قابل اجرا داشته باشد. ادعای آماری بدون منبع نساز.",
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    },
    outputCheck: /[\u0600-\u06FF]/
  },
  {
    name: "translation",
    input: {
      id: "22222222-2222-4222-8222-222222222222",
      title: "ترجمه آزمایشی",
      contentType: "translation",
      sourceText: "The delivery is ready for review. Please check the draft carefully and share your feedback by Friday.",
      targetLanguage: "Persian",
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    },
    outputCheck: /[\u0600-\u06FF]/
  },
  {
    name: "survey_questionnaire",
    input: {
      id: "33333333-3333-4333-8333-333333333333",
      title: "پرسش‌نامه رضایت مشتری",
      contentType: "survey",
      surveySpecification: "یک پرسش‌نامه فارسی شش‌سؤالی برای سنجش رضایت مشتریان از خرید اینترنتی طراحی کن. انواع سؤال، گزینه‌های پاسخ، یک سؤال باز و روش کوتاه تحلیل نتایج را مشخص کن. پاسخ جعلی نساز.",
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    },
    outputCheck: /سؤال|پرسش|گزینه|مقیاس|تحلیل/
  }
];

const expectedStatuses = {
  opportunity_triage: "advisory_generated",
  creative_production: "task_output_generated",
  quality_review: "task_quality_reviewed",
  delivery_preparation: "delivery_pack_prepared",
  earnings_audit: "advisory_generated"
};
const report = [];
let failures = 0;
let totalExternalCalls = 0;

for (let taskIndex = 0; taskIndex < tasks.length; taskIndex++) {
  const task = tasks[taskIndex];
  if (taskIndex > 0) await new Promise(resolve => setTimeout(resolve, 20_000));

  const result = await routeTaskExecution(task.input, {
    modelClient,
    tinyFishClient: { status: "authorization_required", configured: false },
    ownerId,
    requireDurableArtifactPersistence: true,
    // This mock mirrors the owner/job/lease/hash path contract without writing to production Storage.
    persistTextArtifact: async (artifact) => ({
      ok: true,
      sha256: artifact.metadata.sha256,
      bucket: "assistant-task-artifacts",
      path: ownerId + "/" + artifact.jobId + "/" + testLeaseToken + "/" + artifact.metadata.sha256 + ".md"
    })
  });

  const producer = result?.stages?.find(stage => stage.id === "creative_production")?.output;
  const delivery = result?.stages?.find(stage => stage.id === "delivery_preparation")?.output;
  const earnings = result?.stages?.find(stage => stage.id === "earnings_audit")?.output;
  const reviews = new Map((result?.assistantTeam?.reviews || []).map(item => [item.id, item]));
  const roleChecks = Object.entries(expectedStatuses).map(([id, expected]) => ({
    assistant: id,
    expected,
    actual: reviews.get(id)?.status || "missing",
    passed: reviews.get(id)?.status === expected
  }));
  const pathParts = String(producer?.artifact?.storagePath || "").split("/");
  const checks = [
    { check: "pipeline completed", passed: result?.ok === true && result?.assistantTeam?.status === "five_assistants_completed" },
    { check: "five role calls", passed: result?.assistantTeam?.externalCalls === 5 },
    { check: "real text draft generated", passed: result?.execution?.performed === true && result?.execution?.outputKind === "text_draft" && typeof producer?.content === "string" && producer.content.length >= 120 },
    { check: "durable-artifact contract and SHA-256", passed: producer?.fileCreated === true && producer?.artifact?.storageBucket === "assistant-task-artifacts" && /^[a-f0-9]{64}$/.test(String(producer?.artifact?.sha256 || "")) && pathParts.length === 4 && pathParts[0] === ownerId && pathParts[1] === task.input.id && /^[0-9a-f-]{36}$/.test(pathParts[2]) && pathParts[3] === producer.artifact.sha256 + ".md" },
    { check: "task-specific content", passed: typeof producer?.content === "string" && task.outputCheck.test(producer.content) },
    { check: "no external delivery or payment", passed: result?.project?.externalActionsPerformed === false && producer?.externallyDelivered === false && delivery?.sendPerformed === false && earnings?.paymentVerificationPerformed === false },
    ...roleChecks.map(({assistant,passed}) => ({check: "assistant " + assistant, passed}))
  ];
  const passed = checks.every(item => item.passed);
  if (!passed) failures++;
  totalExternalCalls += Number(result?.assistantTeam?.externalCalls || 0);
  report.push({
    task: task.name,
    status: result?.execution?.status || result?.status || "unknown",
    assistantTeamStatus: result?.assistantTeam?.status || "missing",
    outputLength: typeof producer?.content === "string" ? producer.content.length : 0,
    artifactSha256: producer?.artifact?.sha256 || null,
    externalCalls: result?.assistantTeam?.externalCalls || 0,
    roleDetails: [...reviews.values()].map(item => ({
      assistant: item.id,
      status: item.status,
      error: item.error || null,
      providerStatus: item.providerStatus || null,
      providerMessage: item.providerMessage || null
    })),
    checks,
    passed
  });
}

console.log(JSON.stringify({
  test: "live-task-execution-smoke",
  model: modelName,
  totalTasks: tasks.length,
  totalExternalCalls: totalExternalCalls,
  expectedExternalCalls: tasks.length * 5,
  passed: report.filter(item => item.passed).length,
  failed: failures,
  tasks: report
}, null, 2));

if (failures || totalExternalCalls !== tasks.length * 5) process.exit(1);
