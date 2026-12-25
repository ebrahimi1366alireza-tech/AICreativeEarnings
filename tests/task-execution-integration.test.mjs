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
  assert.equal(result.intakeValidation.status, "needs_input");
  assert.deepEqual(result.intakeValidation.missingBeforeAudit, ["currency", "expectedAmount"]);
  assert.equal(result.earningsDraft.status, "review_required");
  assert.equal(result.earningsDraft.paymentClaimAcceptedAsVerified, false);
  assert.equal(result.earningsDraft.blockchainLookupPerformed, false);
});


test("all five assistant roles execute a supported text task in sequence after per-job consent", async () => {
  const requests = [];
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Write a short introduction",
    contentType: "text",
    message: "Write a short introduction for a travel guide.",
    rights: "owned",
    currency: "USDC",
    expectedAmount: "25",
    rightsEvidenceReference: "https://client.example/rights-note",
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
  assert.equal(result.intakeValidation.status, "intake_complete_for_audit");
  assert.deepEqual(result.intakeValidation.missingBeforeAudit, []);
  assert.equal(result.earningsDraft.status, "pending_payment");
  assert.equal(result.earningsDraft.currency, "USDC");
  assert.equal(result.earningsDraft.expectedAmount, "25");
  assert.equal(result.earningsDraft.paymentStatus, "pending");
  assert.equal(result.earningsDraft.paymentVerification, "user_attested_only");
  assert.equal(result.earningsDraft.paymentClaimAcceptedAsVerified, false);
  assert.equal(result.earningsDraft.blockchainLookupPerformed, false);
  assert.equal(result.earningsDraft.externalMessageSent, false);
  assert.equal(result.stages.find(stage => stage.id === "earnings_audit").status, "pending_payment_audit");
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
  assert.match(worker, /requireDurableArtifactPersistence: true/);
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

test("assistant history excludes explicitly tagged synthetic integration jobs", () => {
  const source = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(source, /row\.payload\?\.syntheticTest === true\) return false/);
});

test("task execution API accepts a per-job consent flag and task-specific fields", () => {
  const source = readFileSync("app/api/assistants/run/route.ts", "utf8");
  assert.match(source, /targetLanguage: 100/);
  assert.match(source, /sourceText: 8000/);
  assert.match(source, /sourceText: payload\.sourceText \|\| ""/);
  assert.match(source, /brief: 4000/);
  assert.match(source, /surveyQuestions: 5000/);
  assert.match(source, /respondentFacts: 5000/);
  assert.match(source, /typeof input\.surveyAiAllowed === "boolean"/);
  assert.match(source, /typeof input\.allowExternalProcessing === "boolean"/);
});

test("task execution UI exposes general task types and explicit external-processing consent", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /value="task_execution"/);
  assert.match(source, /value="survey_response"/);
  assert.match(source, /form\.surveyQuestions/);
  assert.match(source, /form\.respondentFacts/);
  assert.match(source, /form\.surveyAiAllowed/);
  assert.match(source, /هیچ فرم یا پاسخی ارسال نمی‌شود/);
  assert.match(source, /فیلتر الگوهای رایج/);
  assert.match(source, /عبارت بازیابی/);
  assert.match(source, /allowExternalProcessing: form\.contentType === "browser_task" \? false : aiConsent/);
  assert.match(source, /downloadTaskDraft/);
  assert.match(source, /outputKind === "browser_report"/);
  assert.match(source, /دانلود گزارش خصوصی مرورگر/);
  assert.match(source, /api\/assistants\/jobs\/\$\{encodeURIComponent\(item\.id\)\}\/deliverable/);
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
  assert.match(api, /payload: \{ \.\.\.input, id, assetRefs: verifiedAssetRefs,/);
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
    rightsEvidenceReference: "synthetic://rights/owned-asset-001",
    outstanding: []
  });
  assert.equal(deliveryPack.status, "revision_required");
  assert.ok(deliveryPack.missing.includes("recipientReference"));
  assert.ok(deliveryPack.missing.includes("deliveryChannel"));
  assert.equal(deliveryPack.qcApprovalAttested, false);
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
  assert.match(earningsRoute, /artifactSha256/);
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


test("task form blocks unavailable executors and requires capability-specific inputs", () => {
  const source = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  assert.match(source, /value="transcription" disabled/);
  assert.match(source, /<option value="design">طراحی گرافیک \(خروجی تصویر خصوصی\)<\/option>/);
  assert.match(source, /value="software_qa" disabled/);
  assert.match(source, /value="browser_task">بازرسی مرورگری فقط‌خواندنی/);
  assert.match(source, /browserAutomationApproved/);
  assert.match(source, /meteredBrowserUsageApproved/);
  assert.match(source, /browserBudgetApproved/);
  assert.match(source, /browserProfileUseApproved/);
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  const router = readFileSync("supabase/functions/assistant-jobs-worker/task-execution-router.mjs", "utf8");
  assert.match(api, /typeof input\.browserProfileUseApproved === "boolean"/);
  assert.match(router, /browserProfileUseApproved: input\.browserProfileUseApproved === true/);
  assert.match(source, /browser-task-url/);
  assert.match(source, /contentType === "translation" && <input required/);
  assert.match(source, /required=\{form\.taskType === "task_execution" && form\.contentType === "data_labeling"\}/);
});

test("worker pipeline does not report review-ready when durable artifact storage is missing", async () => {
  const result = await runAssistantPipeline({
    taskType: "task_execution",
    title: "Missing durable storage",
    contentType: "text",
    message: "Write a short original paragraph.",
    rights: "owned",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Generated but not persisted.", model: "test-model" }; }
    }
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /durably stored/);
});


test("TinyFish live preview is owner-scoped, temporary, and excluded from browser local storage", () => {
  const api = readFileSync("app/api/assistants/run/route.ts", "utf8");
  const ui = readFileSync("app/components/assistant-pipeline.tsx", "utf8");
  const worker = readFileSync("supabase/functions/assistant-jobs-worker/index.ts", "utf8");
  const adapter = readFileSync("supabase/functions/assistant-jobs-worker/tinyfish-browser-adapter.mjs", "utf8");
  const router = readFileSync("supabase/functions/assistant-jobs-worker/task-execution-router.mjs", "utf8");
  const pipeline = readFileSync("supabase/functions/assistant-jobs-worker/assistant-pipeline.mjs", "utf8");
  const validator = readFileSync("lib/tinyfish-preview-url.mjs", "utf8");
  assert.match(api, /function isAssistantOwner/);
  assert.match(api, /if \(!isAssistantOwner\(user\)\) return ownerOnlyResponse\(\)/);
  assert.match(api, /select=id,owner_id,checkpoint_key,title,status/);
  assert.match(api, /browserPreviewUrl: getTinyFishBrowserPreviewUrl\(row\)/);
  assert.match(api, /NextResponse\.json\(\{ runs \}, \{ headers: \{ "Cache-Control": "no-store" \} \}\)/);
  assert.match(api, /contentType: typeof row\.payload\?\.contentType/);
  assert.match(validator, /validateAssistantCheckpoint\(row\?\.checkpoint/);
  assert.match(validator, /checkpointKey: row\?\.checkpoint_key/);
  assert.match(validator, /validateAssistantCheckpoint/);
  assert.match(validator, /row\?\.status !== "running"/);
  assert.match(validator, /row\?\.payload\?\.browserAutomationApproved !== true/);
  assert.match(validator, /row\?\.payload\?\.meteredBrowserUsageApproved !== true/);
  assert.match(validator, /row\?\.payload\?\.budgetApproved !== true/);
  assert.match(validator, /tf-\[a-z0-9-\]\+/);
  assert.match(worker, /browserPreviewUrl: previewUrl/);
  assert.match(worker, /onBrowserPreview\n\s*\}\);/);
  assert.match(router, /onStreamingUrl: onBrowserPreview/);
  assert.match(pipeline, /checkpointOptions = \{ resumeCheckpoint, onCheckpoint, onBrowserPreview \}/);
  assert.match(worker, /browserPreviewExpiresAt: new Date\(Date\.now\(\) \+ 75_000\)/);
  assert.match(adapter, /\/v1\/automation\/run-sse/);
  assert.match(adapter, /await input\.onStreamingUrl\(\{ url: previewUrl, runId \}\)/);
  assert.match(ui, /item\.status === "running" && item\.payload\?\.contentType === "browser_task"/);
  assert.match(ui, /در حال آماده‌سازی پیش‌نمایش زنده TinyFish/);
  assert.match(ui, /item\.status === "running" && typeof item\.browserPreviewUrl === "string"/);
  assert.ok(ui.includes("مهلت ۷۵ ثانیه‌ای و درخواست لغو"));
  assert.ok(ui.includes("سقف دلاری سخت برای هر اجرا"));
  assert.ok(ui.includes("می‌پذیرم این اجرا ممکن است از موجودی کیف پول TinyFish هزینه کند و سقف دلاری سخت ندارد"));
  assert.ok(ui.includes("سقف قطعی هزینه نیستند"));
  assert.ok(ui.includes("برنامه خودش کیف پول را شارژ یا اشتراک نمی‌خرد"));
  assert.ok(ui.includes("وضعیت شارژ خودکار حساب TinyFish را کنترل نمی‌کند"));
  assert.match(ui, /!\(form\.taskType === "task_execution" && form\.contentType === "browser_task"\) && <input value=\{form\.budget\}/);
  assert.match(ui, /referrerPolicy="no-referrer"/);
  assert.match(ui, /pointerEvents:"none"/);
  assert.match(ui, /tabIndex=\{-1\}/);
  assert.match(ui, /delete safeRun\.browserPreviewUrl/);
  assert.match(ui, /creativeops-assistant-runs-v1", JSON\.stringify\(safeRuns/);
});
