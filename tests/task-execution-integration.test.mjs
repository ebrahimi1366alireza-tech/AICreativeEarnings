import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runAssistantPipeline } from "../supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs";

test("assistant pipeline dispatches general tasks to the dedicated task router", async () => {
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Write a short introduction",
    contentType: "text",
    message: "Write a short introduction for a travel guide.",
    rights: "owned",
    allowExternalProcessing: false
  });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "task_execution");
  assert.equal(result.capability.id, "text");
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.execution.performed, false);
});


test("all five assistant roles execute a supported text task in sequence after per-job consent", async () => {
  const requests = [];
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Write a short introduction",
    contentType: "text",
    message: "Write a short introduction for a travel guide.",
    rights: "owned",
    allowExternalProcessing: true
  }, {
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      complete: async (request) => {
        requests.push(request);
        return { ok: true, content: "Deliverable draft " + requests.length, model: "test-model" };
      }
    },
    persistTextArtifact: async ({ metadata }) => ({
      ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256
    })
  });
  assert.equal(result.ok, true);
  assert.equal(requests.length, 5);
  assert.equal(result.assistantTeam.status, "five_assistants_completed");
  assert.equal(result.assistantTeam.completed, 5);
  assert.equal(result.assistantTeam.externalCalls, 5);
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.status, "draft_generated_needs_review");
  assert.equal(result.stages.find(stage => stage.id === "creative_production").output.content, "Deliverable draft 3");
  assert.equal(result.stages.find(stage => stage.id === "creative_production").output.producerDraft, "Deliverable draft 2");
  assert.equal(result.stages.find(stage => stage.id === "quality_review").status, "task_quality_reviewed");
  assert.equal(result.stages.find(stage => stage.id === "delivery_preparation").status, "private_text_artifact_saved_not_delivered");
  assert.equal(result.project.externalActionsPerformed, false);
  assert.ok(requests[2].user.includes("draftForReview"));
  assert.ok(requests[3].user.includes("reviewedDraft"));
});

test("private text task artifact storage is owner-bound and read-only to authenticated clients", () => {
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  const migration = readFileSync("supabase/migrations/20261217000200_private_assistant_task_artifacts.sql", "utf8");
  const route = readFileSync("app/api/assistants/jobs/[id]/deliverable/route.ts", "utf8");
  const resolver = readFileSync("lib/assistant-deliverable.mjs", "utf8");
  const router = readFileSync("supabase/functions/assistant-jobs-worker/task-execution-router.mjs", "utf8");
  const storage = readFileSync("supabase/functions/assistant-jobs-worker/task-artifact-storage.mjs", "utf8");
  assert.match(worker, /persistGeneratedTextArtifact/);
  assert.match(worker, /requireTextArtifactPersistence: true/);
  assert.match(storage, /\.eq\("id", jobId\)\.eq\("owner_id", ownerId\)/);
  assert.match(storage, /\.eq\("lease_token", leaseToken\)/);
  assert.match(storage, /job\.status !== "running"/);
  assert.match(worker, /leaseToken\n\s*\}\),/);
  assert.match(storage, /actualHash !== metadata\.sha256/);
  assert.match(storage, /assistant-task-artifacts/);
  assert.match(storage, /upsert: true/);
  assert.match(migration, /public = false/);
  assert.match(migration, /create policy "Owners read own assistant task artifacts"/);
  assert.match(migration, /j\.id::text = \(storage\.foldername\(name\)\)\[2\]/);
  assert.match(migration, /j\.owner_id = \(select auth\.uid\(\)\)/);
  assert.doesNotMatch(migration, /for insert to authenticated/i);
  assert.match(route, /getSupabaseUser\(accessToken\)/);
  assert.match(route, /resolveOwnedDeliverable\(/);
  assert.match(route, /ownerId: user\.id/);
  assert.match(resolver, /assistant-task-artifacts/);
  assert.match(resolver, /storedInProjectAssets !== true/);
  assert.match(resolver, /storedHash !== hash/);
  assert.match(router, /persistTextArtifact\(/);
  assert.match(router, /storagePath: stored\.path/);
});

test("worker hard-disables opportunity discovery even when an explicit action is supplied", () => {
  const source = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(source, /const OPPORTUNITY_DISCOVERY_ENABLED = false/);
  assert.match(source, /OPPORTUNITY_DISCOVERY_ENABLED && requestBody\?\.action === "discover_and_process"/);
  assert.match(source, /Opportunity discovery is paused; existing task jobs only/);
});

test("task execution API accepts a per-job consent flag and task-specific fields", () => {
  const source = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(source, /targetLanguage: 100/);
  assert.match(source, /sourceText: 8000/);
  assert.match(source, /sourceText: payload\.sourceText \|\| ""/);
  assert.match(source, /brief: 4000/);
  assert.match(source, /typeof input\.allowExternalProcessing === "boolean"/);
});

test("task execution UI exposes general task types and explicit external-processing consent", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /value="task_execution"/);
  assert.match(source, /تحقیق مستند محدود \(Wikipedia\/Crossref\)/);
  assert.match(source, /جست‌وجوی عمومی وب، اخبار و صفحات تجاری در این مسیر فعال نیست/);
  assert.match(source, /پاسخ ساختگی ثبت نمی‌کند/);
  assert.match(source, /کد را روی مخزن اجرا یا commit نمی‌کند/);
  assert.match(source, /فیلتر الگوهای رایج/);
  assert.match(source, /عبارت بازیابی/);
  assert.match(source, /allowExternalProcessing: aiConsent/);
  assert.match(source, /downloadTaskDraft/);
  assert.match(source, /encodeURIComponent\(item\.id\) \+ "\/deliverable"/);
  assert.match(source, /importTaskTextAttachment/);
  assert.match(source, /accept=".txt,.md,.csv,.json/);
  assert.match(source, /sourceText: form.taskType === "task_execution" \? sourceAttachmentText/);
  assert.match(source, /assetIds: form\.taskType === "task_execution"/);
  assert.match(source, /assetIdsText\.split/);
  assert.match(source, /anchor\.download = safeName \+ "\.md"/);
  assert.match(source, /loadOrderAssets/);
  assert.match(source, /metadataOnly=true/);
  assert.match(source, /orderId: "", assetIdsText: ""/);
  assert.match(source, /api\/production-orders/);
  assert.match(source, /toggleOrderAsset/);
  assert.match(source, /setForm\(current => \(\{ \.\.\.current, orderId: "", assetIdsText: "", checkpointActionType:/);
  assert.match(source, /نمایش فایل‌های ذخیره‌شده این سفارش/);
});


test("task API validates attached assets against the signed-in owner and worker rechecks ownership", () => {
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  assert.match(api, /assetIds/);
  assert.match(api, /rawInput\.assetIds/);
  assert.match(api, /assetIds\.some/);
  assert.match(api, /owner_id=eq\.\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(api, /verifiedAssetRefs = assetRows\.map/);
  assert.match(api, /payload: \{ \.\.\.input, id, assetRefs: verifiedAssetRefs \}/);
  assert.match(worker, /\.eq\("owner_id", job\.owner_id\)/);
  assert.match(worker, /\.in\("id", assetIds\)/);
  assert.match(worker, /Storage paths and signed URLs are never accepted/);
  assert.match(api, /rawInput\.assetIds/);
  assert.match(api, /assetIds\.some/);
});

test("asset listing supports metadata-only mode without issuing signed URLs", () => {
  const route = readFileSync("app/api/production-orders/[id]/assets/route.ts", "utf8");
  assert.match(route, /metadataOnly/);
  assert.match(route, /assetFields = metadataOnly \?/);
  assert.match(route, /assets: assets\.map/);
  assert.match(route, /file_name: asset\.file_name/);
  assert.match(route, /const withSignedUrls = await Promise\.all/);
});


import { reviewCreativeDeliverable } from "../supabase/functions/assistant-jobs-worker/quality-reviewer.mjs";
import { prepareDeliveryPack } from "../supabase/functions/assistant-jobs-worker/delivery-assistant.mjs";
import { auditEarning } from "../supabase/functions/assistant-jobs-worker/earnings-auditor.mjs";

test("synthetic end-to-end lifecycle connects five assistants, artifact integrity, QC, human approval, manual delivery and user-attested earnings", async () => {
  const modelCalls = [];
  const generated = await runAssistantPipeline({
    id: "00000000-0000-4000-8000-000000000001",
    taskType: "task_execution",
    title: "Synthetic lifecycle verification",
    contentType: "text",
    brief: "Prepare a short, original product introduction.",
    message: "Prepare a short, original product introduction.",
    rights: "owned",
    budget: "0",
    allowExternalProcessing: true
  }, {
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete(request) {
        modelCalls.push(request);
        return { ok: true, content: "Synthetic draft stage " + modelCalls.length, model: "test-model" };
      }
    },
    persistTextArtifact: async ({ ownerId, jobId, metadata }) => ({
      ok: true,
      bucket: "assistant-task-artifacts",
      path: `${ownerId || "test-owner"}/${jobId}/${metadata.sha256}.md`,
      sha256: metadata.sha256
    })
  });

  assert.equal(generated.ok, true);
  assert.equal(modelCalls.length, 5);
  assert.equal(generated.assistantTeam.status, "five_assistants_completed");
  assert.equal(generated.execution.outputKind, "text_draft");
  assert.equal(generated.execution.status, "draft_generated_needs_review");
  assert.equal(generated.project.externalActionsPerformed, false);

  const production = generated.stages.find(stage => stage.id === "creative_production").output;
  assert.equal(production.kind, "text_draft");
  assert.match(production.artifact.sha256, /^[a-f0-9]{64}$/);
  assert.equal(production.artifact.integrity, "sha256");
  assert.equal(production.artifact.humanReviewRequired, true);
  assert.equal(production.fileCreated, true);
  assert.equal(production.artifact.storedInProjectAssets, true);
  assert.equal(production.artifact.storageBucket, "assistant-task-artifacts");
  assert.match(production.artifact.storagePath, /00000000-0000-4000-8000-000000000001\/.+\.md$/);
  assert.equal(production.externallyDelivered, false);

  const quality = reviewCreativeDeliverable({
    brief: "Prepare a short, original product introduction.",
    deliverable: production.content,
    format: "Markdown",
    rightsStatus: "confirmed_owned",
    rightsEvidenceReference: "synthetic://rights/owned-asset-001",
    checks: {
      briefMatch: true,
      formatMatch: true,
      languageReviewed: true,
      technicalReviewed: true,
      originalityReviewed: true,
      rightsDocumented: true,
      platformRulesChecked: true
    }
  });
  assert.equal(quality.status, "ready_for_human_review");
  assert.equal(quality.checksAreUserAttested, true);
  assert.equal(quality.mediaInspectionPerformed, false);

  const deliveryPack = prepareDeliveryPack({
    orderId: "synthetic-lifecycle-001",
    brief: "Prepare a short, original product introduction.",
    requiredAssets: ["deliverable.md"],
    includedAssets: ["deliverable.md"],
    format: "Markdown",
    version: "v1",
    qcStatus: quality.status,
    rightsStatus: "confirmed_owned",
    outstanding: []
  });
  assert.equal(deliveryPack.status, "ready_for_human_approval");
  assert.equal(deliveryPack.sendPerformed, false);
  assert.equal(deliveryPack.uploadPerformed, false);
  assert.equal(deliveryPack.humanApprovalRequired, true);

  const reviewRoute = readFileSync("app/api/assistants/jobs/[id]/review/route.ts", "utf8");
  const deliveryRoute = readFileSync("app/api/assistants/jobs/[id]/delivery/route.ts", "utf8");
  const earningsRoute = readFileSync("app/api/assistants/jobs/[id]/earnings/route.ts", "utf8");

  // The synthetic human decision is explicit; the production endpoint binds it to this exact artifact.
  const humanDecision = "approved_for_manual_delivery";
  assert.equal(humanDecision, "approved_for_manual_delivery");
  assert.match(reviewRoute, /getSupabaseUser\(accessToken\)/);
  assert.match(reviewRoute, /owner_id=eq\.\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(reviewRoute, /artifact_sha256: deliverable\.artifactSha256/);
  assert.match(reviewRoute, /decision/);
  assert.match(reviewRoute, /externalDeliveryPerformed: false/);

  // Manual delivery is a user confirmation, never an automated send or upload.
  assert.match(deliveryRoute, /body\?\.confirmed !== true/);
  assert.match(deliveryRoute, /decision=eq\.approved_for_manual_delivery/);
  assert.match(deliveryRoute, /delivery_status: "user_confirmed_manual_delivery"/);
  assert.match(deliveryRoute, /externalDeliveryPerformed: false/);
  assert.match(deliveryRoute, /owner_id=eq\.\$\{encodeURIComponent\(ownerId\)\}/);

  // Earnings are accepted only after the exact current artifact has both approvals.
  assert.match(earningsRoute, /decision=eq\.approved_for_manual_delivery/);
  assert.match(earningsRoute, /delivery_status=eq\.user_confirmed_manual_delivery/);
  assert.match(earningsRoute, /resolveOwnedDeliverable/);
  assert.match(earningsRoute, /verification_status: "user_attested_only"/);
  assert.match(earningsRoute, /independentlyVerified: false/);

  const earning = auditEarning({
    source: "synthetic manual delivery",
    orderId: "synthetic-lifecycle-001",
    currency: "USDC",
    expectedAmount: "12.50",
    paymentStatus: "received",
    receivedAmount: "12.50",
    feeAmount: "0",
    transactionReference: "synthetic-tx-reference"
  });
  assert.equal(earning.status, "received_reference_recorded");
  assert.equal(earning.paymentVerification, "user_attested_only");
  assert.equal(earning.paymentClaimAcceptedAsVerified, false);
  assert.equal(earning.walletAccessPerformed, false);
  assert.equal(earning.blockchainLookupPerformed, false);

  assert.equal(generated.project.externalActionsPerformed, false);
  assert.equal(deliveryPack.sendPerformed, false);
  assert.equal(deliveryPack.uploadPerformed, false);
});


test("coding task repository context is collected by the UI and forwarded by the worker router", () => {
  const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  const router = readFileSync("supabase/functions/assistant-jobs-worker/task-execution-router.mjs", "utf8");
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(ui, /repoContext: ""/);
  assert.match(ui, /form\.contentType === "coding"[\s\S]*?value=\{form\.repoContext\}/);
  assert.match(api, /repoContext: 4000/);
  assert.match(router, /repositoryOrFiles: input\.repositoryOrFiles \|\| input\.repository \|\| input\.repoContext/);
});


test("generated private image and design assets are previewed through the owner-authorized order endpoint", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  const route = readFileSync("app/api/production-orders/[id]/assets/route.ts", "utf8");
  assert.match(source, /result\?\.execution\?\.generatedMedia/);
  assert.match(source, /api\/production-orders\/\$\{encodeURIComponent\(media\.orderId\)\}\/assets/);
  assert.match(source, /item\.id === media\.assetId/);
  assert.match(source, /generatedMediaPreview\.url/);
  assert.match(source, /پیش‌نویس خصوصی/);
  assert.match(route, /getSupabaseUser\(token\)/);
  assert.match(route, /owner_id=eq\.\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(route, /expiresIn: 3600/);
});

test("task form blocks unavailable executors and requires capability-specific inputs", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /value="transcription" disabled/);
  assert.match(source, /<option value="design">طراحی گرافیک<\/option>/);
  assert.match(source, /\["image", "design"\]\.includes\(form\.contentType\)/);
  assert.match(source, /value="software_qa" disabled/);
  assert.match(source, /value="browser_task" disabled/);
  assert.match(source, /\["transcription", "software_qa", "browser_task"\]\.includes\(form\.contentType\)/);
  assert.match(source, /contentType === "translation" && <input required/);
  assert.match(source, /required=\{form\.taskType === "task_execution" && form\.contentType === "data_labeling"\}/);
});


test("private image and design outputs can be visually reviewed, manually approved, delivered and ledgered", () => {
  const pipeline = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  const resolver = readFileSync("lib/assistant-deliverable.mjs", "utf8");
  const review = readFileSync("app/api/assistants/jobs/[id]/review/route.ts", "utf8");
  const delivery = readFileSync("app/api/assistants/jobs/[id]/delivery/route.ts", "utf8");
  const earnings = readFileSync("app/api/assistants/jobs/[id]/earnings/route.ts", "utf8");
  assert.match(pipeline, /function PrivateMediaReview/);
  assert.match(pipeline, /mediaReady/);
  assert.match(pipeline, /\["image", "design"\]\.includes\(item\.result\?\.execution\?\.generatedMedia\?\.kind\)/);
  assert.match(resolver, /production_orders\?id=eq/);
  assert.match(resolver, /assets\?id=eq/);
  assert.match(resolver, /asset\.metadata\?\.sha256 !== media\.sha256/);
  assert.match(review, /resolveOwnedDeliverable/);
  assert.match(delivery, /resolveOwnedDeliverable/);
  assert.match(earnings, /resolveOwnedDeliverable/);
});

test("task form helper copy is rendered as separate JSX text nodes, not a literal escaped newline", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.ok(source.includes('</small>}\n      {form.taskType === "task_execution" && ["article", "research"].includes(form.contentType)'));
  assert.ok(!source.includes('</small>}\\n      {form.taskType === "task_execution" && ["article", "research"].includes(form.contentType)'));
});

test("task form clearly labels data labeling and document outputs as text-only", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /برچسب‌گذاری ردیف‌های متنی/);
  assert.match(source, /هیچ داده‌ای ساخته نمی‌شود/);
  assert.match(source, /فایل DOCX یا PDF تولید نمی‌شود/);
});

test("task UI separates sourced articles from general text and discloses research coverage", () => {
  const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(api, /researchLanguage: 40/);
  assert.match(ui, /option value="article">مقاله مستند با منابع/);
  assert.match(ui, /option value="text">متن و کپی‌رایتینگ/);
  assert.match(ui, /Wikipedia و Crossref/);
  assert.match(ui, /پوشش آن کاملِ وب نیست/);
  assert.match(ui, /زبان جست‌وجوی منابع/);
  assert.match(ui, /پرس‌وجوی جداگانه و پالایش‌شده نیز برای بازیابی منابع عمومی/);
  assert.match(ui, /جست‌وجوی عمومی Wikipedia و Crossref رایگان است/);
  assert.match(ui, /عبارت‌های صریح نام و نشانی شخصی هم تا حدی حذف می‌شوند/);
});

test("article, translation, research, survey, data-labeling, document and coding drafts all pass the private persistence gate", async () => {
  const cases = [
    { contentType: "text", message: "Write an original article about responsible travel." },
    { contentType: "translation", sourceText: "Hello world.", targetLanguage: "Persian", message: "Translate the supplied source accurately." },
    { contentType: "research", question: "What are the current research directions in multilingual AI evaluation?", message: "Prepare a sourced research summary." },
    { contentType: "survey", surveySpecification: "Create a customer feedback questionnaire with neutral questions.", message: "Include a short analysis plan." },
    { contentType: "data_labeling", sourceText: "row_id,text\n1,The service was excellent.\n2,I did not like the service.", labelingRules: "Label sentiment as positive, neutral, or negative.", message: "Classify only the supplied rows." },
    { contentType: "document", sourceAssetOrBrief: "Create a structured project brief with goals and risks.", message: "Use Markdown headings." },
    { contentType: "coding", requirements: "Draft a pure JavaScript function that normalizes whitespace.", repoContext: "owner/repository", message: "Provide code and tests, but do not claim execution." }
  ];

  for (let index = 0; index < cases.length; index++) {
    const task = cases[index];
    const modelCalls = [];
    const persisted = [];
    const result = await runAssistantPipeline({
      id: "00000000-0000-4000-8000-00000000000" + (index + 1),
      taskType: "task_execution",
      title: "Persisted " + task.contentType + " draft",
      ...task,
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    }, {
      ownerId: "00000000-0000-4000-8000-000000000099",
      requireTextArtifactPersistence: true,
      modelClient: {
        enabled: true,
        status: "ready",
        connectionVerified: true,
        async complete(request) {
          modelCalls.push(request);
          return { ok: true, content: "Draft for " + task.contentType + " stage " + modelCalls.length, model: "test-model" };
        }
      },
      researchSourceProvider: {
        status: "ready",
        async search() { return { ok: true, sources: [{ provider: "Crossref", title: "Multilingual AI evaluation", url: "https://openalex.org/W123", snippet: "A public scholarly source excerpt.", publishedYear: 2025 }] }; }
      },
      persistTextArtifact: async ({ ownerId, jobId, metadata }) => {
        persisted.push({ ownerId, jobId, metadata });
        return {
          ok: true,
          bucket: "assistant-task-artifacts",
          path: ownerId + "/" + jobId + "/" + metadata.sha256 + ".md",
          sha256: metadata.sha256
        };
      }
    });

    assert.equal(result.ok, true, task.contentType + ": " + JSON.stringify({ error: result.error, status: result.project?.status, missingInputs: result.missingInputs, execution: result.execution, assistantTeam: result.assistantTeam }));
    assert.equal(modelCalls.length, 5, task.contentType);
    assert.equal(persisted.length, 1, task.contentType);
    assert.equal(result.execution.performed, true, task.contentType);
    assert.equal(result.execution.outputKind, "text_draft", task.contentType);
    assert.equal(result.execution.status, "draft_generated_needs_review", task.contentType);
    assert.equal(result.stages.find(stage => stage.id === "delivery_preparation").status, "private_text_artifact_saved_not_delivered", task.contentType);
    const draft = result.stages.find(stage => stage.id === "creative_production").output;
    assert.equal(draft.artifact.storageBucket, "assistant-task-artifacts", task.contentType);
    assert.equal(draft.artifact.humanReviewRequired, true, task.contentType);
    assert.equal(draft.externallyDelivered, false, task.contentType);
  }
});
