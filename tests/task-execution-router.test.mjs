test("image generation fails closed when non-billable provider preflight fails", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "prompt" }; } },
    imageExecutor: { status: "ready", async verifyConnection() { return { ok: false, reason: "image_provider_probe_http_error", status: 403 }; }, async generate() { imageCalls += 1; return { ok: true }; } },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(result.project.status, "provider_unavailable");
  assert.equal(result.execution.performed, false);
  assert.equal(modelCalls, 0);
  assert.equal(imageCalls, 0);
});

import test from "node:test";
import assert from "node:assert/strict";
import { routeTaskExecution } from "../supabase/functions/assistant-jobs-worker/task-execution-router.mjs";
import { createAssistantCheckpoint } from "../supabase/functions/assistant-jobs-worker/job-checkpoint.mjs";

test("general task routes to its own capability instead of opportunity triage", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Translate product page", contentType: "translation", sourceText: "Hello", targetLanguage: "Persian", rights: "owned" });
  assert.equal(result.ok, true);
  assert.equal(result.taskType, "task_execution");
  assert.equal(result.capability.id, "translation");
  assert.equal(result.stages[0].id, "opportunity_triage");
  assert.equal(result.stages[0].assistant, "Task Intake Assistant");
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.execution.performed, false);
});

test("missing task inputs are reported without starting execution", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Translate page", contentType: "translation" });
  assert.equal(result.project.status, "needs_input");
  assert.deepEqual(result.missingInputs, ["sourceText", "targetLanguage"]);
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("nonzero spend is held until explicit budget approval", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Video", contentType: "video", brief: "A short clip", rights: "owned", budget: "3 USD" });
  assert.equal(result.project.status, "awaiting_budget_approval");
  assert.equal(result.budget.approvalRequired, true);
});

test("prohibited rights block a task before execution", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Image", contentType: "image", brief: "A poster", rights: "prohibited" });
  assert.equal(result.project.status, "blocked_rights");
  assert.equal(result.execution.performed, false);
});

test("TinyFish research does not run before explicit budget approval", async () => {
  let researchCalls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research", contentType: "research",
    question: "Public research question", researchLanguage: "en", rights: "owned", allowExternalProcessing: true, budget: "2 USD"
  }, {
    tinyFishClient: { status: "ready", async searchAndFetch() { researchCalls += 1; return { ok: true, sources: [{ url: "https://example.com" }], context: "evidence" }; } },
    modelClient: { status: "ready", connectionVerified: true, async complete() { throw new Error("model must not run"); } }
  });
  assert.equal(researchCalls, 0);
  assert.equal(result.project.status, "awaiting_budget_approval");
  assert.equal(result.execution.performed, false);
});

test("TinyFish research does not run when task rights are blocked", async () => {
  let researchCalls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research", contentType: "research",
    question: "Public research question", researchLanguage: "en", rights: "prohibited", allowExternalProcessing: true
  }, {
    tinyFishClient: { status: "ready", async searchAndFetch() { researchCalls += 1; return { ok: true, sources: [{ url: "https://example.com" }], context: "evidence" }; } },
    modelClient: { status: "ready", connectionVerified: true, async complete() { throw new Error("model must not run"); } }
  });
  assert.equal(researchCalls, 0);
  assert.equal(result.project.status, "blocked_rights");
  assert.equal(result.execution.performed, false);
});

test("unknown task kinds fail closed", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Unknown", contentType: "magic" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "unsupported_task_type");
});

test("external identity and financial actions are explicitly held for the human", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Create account", contentType: "browser_task", taskInstructions: "Fill public profile", externalActions: ["identity_verification", "payment"] });
  assert.equal(result.humanApproval.required, true);
  assert.deepEqual(result.humanApproval.actions, ["identity_verification", "payment"]);
  assert.equal(result.execution.performed, false);
});

test("unknown rights require review before any provider can run", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Image", contentType: "image", brief: "A poster", existingAssets: "client-logo.png" });
  assert.equal(result.project.status, "awaiting_rights_review");
  assert.equal(result.rights.reviewRequired, true);
  assert.equal(result.execution.performed, false);
});

test("client-supplied creative assets require rights evidence review", async () => {
  const result = await routeTaskExecution({ taskType: "task_execution", title: "Edit client video", contentType: "video", brief: "Edit supplied footage", rights: "client_supplied" });
  assert.equal(result.project.status, "awaiting_rights_review");
  assert.equal(result.rights.reviewRequired, true);
  assert.equal(result.execution.performed, false);
});

test("text draft is generated only with per-job consent and a ready provider", async () => {
  let calls = 0;
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      calls += 1;
      assert.match(args.user, /translation/);
      assert.doesNotMatch(args.user, /private@example\.com|\+374 00 123456/);
      return { ok: true, content: "سلام دنیا", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Translate greeting", contentType: "translation",
    sourceText: "Hello world private@example.com +374 00 123456", targetLanguage: "Persian", allowExternalProcessing: true, rights: "owned"
  }, { modelClient });
  assert.equal(calls, 5);
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.outputKind, "text_draft");
  assert.equal(result.capability.canExecute, false);
  assert.equal(result.capability.canGenerateTextDraft, true);
  assert.equal(result.stages[1].output.content, "سلام دنیا");
  assert.equal(result.stages[1].output.deterministicTextScreening.performed, true);
  assert.equal(result.stages[1].output.deterministicTextScreening.status, "revision_required");
  assert.ok(result.stages[1].output.deterministicTextScreening.issues.includes("متن خروجی برای ارزیابی اولیه بسیار کوتاه است."));
  assert.equal(result.stages[2].output.deterministicTextScreening.status, "revision_required");
  assert.equal(result.stages[2].output.humanReviewRequired, true);
  assert.equal(result.stages[3].output.fileCreated, false);
});

test("configured but unverified text provider is blocked before any model call", async () => {
  let calls = 0;
  const modelClient = { enabled: true, status: "ready", async complete() { calls += 1; return { ok: true, content: "unexpected" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Write article", contentType: "text", brief: "Write a short intro",
    rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(calls, 0);
  assert.equal(result.project.status, "provider_unavailable");
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("text execution verifies the provider with a non-generative probe before model calls", async () => {
  let verified = false;
  let probes = 0;
  let calls = 0;
  const modelClient = {
    enabled: true,
    status: "ready",
    get connectionVerified() { return verified; },
    async verifyConnection() {
      probes += 1;
      verified = true;
      return { ok: true, status: 200, modelAvailable: true };
    },
    async complete() {
      calls += 1;
      return { ok: true, content: "Draft ready", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Write article", contentType: "text", brief: "Write a short intro",
    rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(probes, 1);
  assert.equal(calls, 5);
  assert.equal(result.execution.performed, true);
  assert.equal(result.capability.providerConnectionVerified, true);
  assert.equal(result.capability.executionStatus, "provider_ready_requires_job_approval");
});

test("text execution stops after a failed non-generative provider verification", async () => {
  let probes = 0;
  let calls = 0;
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: false,
    async verifyConnection() { probes += 1; return { ok: false, reason: "provider_probe_http_error", status: 401 }; },
    async complete() { calls += 1; return { ok: true, content: "must not run" }; }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Write article", contentType: "text", brief: "Write a short intro",
    rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(probes, 1);
  assert.equal(calls, 0);
  assert.equal(result.project.status, "provider_unavailable");
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("text draft does not call provider without per-job consent", async () => {
  let calls = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "unexpected" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Write article", contentType: "text", brief: "Write a short intro", rights: "owned"
  }, { modelClient });
  assert.equal(calls, 0);
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.modelExecution.externalCalls, 0);
});

test("media task never pretends a text model generated an image", async () => {
  let calls = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "fake image" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Create poster", contentType: "image",
    brief: "A poster", rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(calls, 0);
  assert.equal(result.capability.canExecute, false);
  assert.equal(result.execution.outputKind, "none");
  assert.equal(result.project.status, "media_generation_consent_required");
});

test("Persian phone and identity labels are removed before model processing", async () => {
  let prompt = "";
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      prompt = args.user;
      return { ok: true, content: "ترجمه آماده شد", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate private note",
    contentType: "translation",
    sourceText: "متن برای ترجمه. شماره تماس: ۰۹۱۲۳۴۵۶۷۸۹. کد ملی: ۱۲۳۴۵۶۷۸۹۰.",
    targetLanguage: "English",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.doesNotMatch(prompt, /۰۹۱۲۳۴۵۶۷۸۹|۱۲۳۴۵۶۷۸۹۰/);
  assert.doesNotMatch(prompt, /کد ملی:/);
  assert.match(prompt, /اطلاعات حساس حذف شد/);
  assert.ok(result.limitations.some(item => item.includes("تضمین حذف همه اطلاعات حساس نیست")));
});



test("Persian identity and credential labels redact the full line including dotted values", async () => {
  let prompt = "";
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      prompt = args.user;
      return { ok: true, content: "Draft ready", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate private account notes",
    contentType: "translation",
    sourceText: "متن عادی. رمز عبور: secret.value.123 و اطلاعات بعدی\nکد ملی: ۱۲۳۴۵۶۷۸۹۰. توضیح محرمانه",
    targetLanguage: "English",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.doesNotMatch(prompt, /secret\.value\.123|۱۲۳۴۵۶۷۸۹۰|توضیح محرمانه/);
  assert.ok((prompt.match(/اطلاعات حساس حذف شد/g) || []).length >= 2);
});

test("English credentials and recovery secrets are removed before model processing", async () => {
  let prompt = "";
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      prompt = args.user;
      return { ok: true, content: "Draft ready", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate account notes",
    contentType: "translation",
    sourceText: "Password=hunter2.\nAPI_KEY=sk-live.123456.token\nRecovery phrase: alpha beta gamma delta.",
    targetLanguage: "Persian",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.ok((prompt.match(/sensitive detail omitted/g) || []).length >= 3);
  assert.doesNotMatch(prompt, /hunter2|sk-live\.123456\.token|alpha beta gamma delta/);
});


test("imported text attachment is combined with the brief and sanitized before model processing", async () => {
  let prompt = "";
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      prompt = args.user;
      return { ok: true, content: "خلاصه آماده شد", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Summarize attached notes",
    contentType: "document",
    brief: "Summarize the attached notes.",
    sourceText: "Meeting notes: roadmap and milestones. Email: private@example.com",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.match(prompt, /Summarize the attached notes/);
  assert.match(prompt, /Meeting notes: roadmap and milestones/);
  assert.doesNotMatch(prompt, /private@example\.com/);
  assert.match(prompt, /email omitted/);
});


test("attached asset references are exposed without pretending file contents were extracted", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Review uploaded reference",
    contentType: "document",
    brief: "Review this uploaded reference.",
    rights: "owned",
    assetRefs: [{
      id: "11111111-1111-4111-8111-111111111111",
      fileName: "reference.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
      signatureChecked: true
    }]
  });
  assert.equal(result.attachedAssets.count, 1);
  assert.equal(result.attachedAssets.references[0].fileName, "reference.pdf");
  assert.equal(result.attachedAssets.contentExtraction, "not_available");
  assert.equal(result.attachedAssets.binaryContentSentToModel, false);
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("dataset labeling creates a reviewable text draft from imported data only with consent", async () => {
  let prompt = "";
  const modelClient = {
    enabled: true,
    status: "ready", connectionVerified: true,
    async complete(args) {
      prompt = args.user;
      return { ok: true, content: '[{"row":1,"label":"positive"}]', model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Label short feedback dataset",
    contentType: "data_labeling",
    sourceText: "row,text\\n1,The delivery was fast\\n2,The package was damaged",
    message: "Label sentiment as positive, negative, or unclear.",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.outputKind, "text_draft");
  assert.match(prompt, /The delivery was fast/);
  assert.match(prompt, /sentiment as positive, negative, or unclear/);
  assert.match(prompt, /برچسب‌گذاری کن/);
  assert.equal(result.stages[2].output.humanReviewRequired, true);
  assert.equal(result.stages[3].output.fileCreated, false);
});

test("dataset labeling never calls the provider without per-job consent", async () => {
  let calls = 0;
  const modelClient = { status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "unexpected" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Label dataset",
    contentType: "data_labeling",
    sourceText: "row,text\\n1,Example",
    message: "Mark sentiment."
  }, { modelClient });
  assert.equal(calls, 0);
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.execution.providerInvocationCount, 0);
});


test("image generation requires separate explicit media and budget approval", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  const modelClient = { status: "ready", connectionVerified: true, enabled: true, async complete() { modelCalls += 1; return { ok: true, content: "A clean poster prompt", model: "test-model" }; } };
  const imageExecutor = { status: "ready", connectionVerified: true, async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1,2,3]), mimeType: "image/png", model: "test-image-model" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true
  }, { modelClient, imageExecutor, persistMedia: async () => ({ ok: true, assetId: "asset-1", orderId: "order-1", fileName: "poster.png", sha256: "a".repeat(64), generatedAt: "2026-12-13T00:00:00.000Z" }), ownerId: "owner-1" });
  assert.equal(result.project.status, "media_budget_approval_required");
  assert.equal(modelCalls, 0);
  assert.equal(imageCalls, 0);
});

test("approved image generation requires a successful non-billable provider preflight", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  let imageProbes = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "prompt" }; } };
  const imageExecutor = { status: "ready", async verifyConnection() { imageProbes += 1; return { ok: true, status: 200 }; }, async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1]), mimeType: "image/png", model: "test-image-model" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient, imageExecutor,
    persistMedia: async () => ({ ok: true, assetId: "asset-1", orderId: "order-1", fileName: "poster.png", sha256: "a".repeat(64), generatedAt: "2026-12-13T00:00:00.000Z" })
  });
  assert.equal(imageProbes, 1);
  assert.equal(modelCalls, 5);
  assert.equal(imageCalls, 1);
  assert.equal(result.project.status, "media_generated_needs_human_review");
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.generatedMedia.humanVisualReviewRequired, true);
});

test("approved image task generates and persists a private image asset", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  let persisted = null;
  let checkpointCalls = 0;
  let lastCheckpoint = null;
  const modelClient = { status: "ready", connectionVerified: true, enabled: true, async complete() { modelCalls += 1; return { ok: true, content: "A polished editorial poster prompt", model: "test-text-model" }; } };
  const imageExecutor = { status: "ready", connectionVerified: true, async generate(args) { imageCalls += 1; assert.match(args.prompt, /poster prompt/); assert.equal(args.aspectRatio, "16:9"); return { ok: true, bytes: new Uint8Array([1,2,3,4]), mimeType: "image/png", model: "test-image-model" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true, aspectRatio: "16:9"
  }, {
    requireDurableArtifactPersistence: true,
    modelClient,
    imageExecutor,
    ownerId: "owner-1",
    onCheckpoint: async checkpoint => { checkpointCalls += 1; lastCheckpoint = checkpoint; },
    persistMedia: async input => {
      persisted = input;
      return { ok: true, assetId: "asset-1", orderId: "order-1", fileName: "poster.png", sha256: "a".repeat(64), generatedAt: "2026-12-13T00:00:00.000Z" };
    }
  });
  assert.equal(modelCalls, 5);
  assert.ok(checkpointCalls >= 12);
  assert.equal(lastCheckpoint.stage, "task_execution_review");
  assert.equal(lastCheckpoint.resumeData.imageGenerationPending, false);
  assert.equal(lastCheckpoint.resumeData.generatedMedia.assetId, "asset-1");
  assert.equal(imageCalls, 1);
  assert.equal(persisted.ownerId, "owner-1");
  assert.equal(persisted.mimeType, "image/png");
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.outputKind, "image");
  assert.equal(result.execution.generatedMedia.assetId, "asset-1");
  assert.equal(result.capability.canExecute, true);
  assert.equal(result.stages[2].output.mediaInspectionPerformed, false);
  assert.equal(result.stages[2].output.humanReviewRequired, true);
  assert.equal(result.stages[3].output.uploadPerformed, true);
  assert.equal(result.stages[3].output.sendPerformed, false);
});

test("ambiguous interrupted image submission is not automatically billed a second time", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  const roles = [
    ["opportunity_triage", "advisory_generated"],
    ["creative_production", "advisory_generated"],
    ["quality_review", "advisory_generated"],
    ["delivery_preparation", "advisory_generated"],
    ["earnings_audit", "advisory_generated"]
  ];
  const checkpoint = createAssistantCheckpoint({
    jobId: "11111111-1111-4111-8111-111111111111",
    ownerId: "22222222-2222-4222-8222-222222222222",
    checkpointKey: "image-pending-checkpoint-01",
    stage: "task_execution_review",
    completedStages: ["opportunity_triage", "creative_production", "quality_review", "delivery_preparation", "earnings_audit", "task_execution_prepare"],
    resumeData: {
      imageGenerationPending: true,
      imagePrompt: "A poster prompt",
      modelReviews: roles.map(([id, status]) => ({ id, status, output: "reviewed" }))
    }
  });
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    resumeCheckpoint: checkpoint,
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "unexpected" }; } },
    imageExecutor: { status: "ready", async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1]), mimeType: "image/png" }; } },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(modelCalls, 0);
  assert.equal(imageCalls, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "image_generation_outcome_unknown_requires_human_review");
});

test("saved private image asset is recovered after worker interruption without regenerating", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  const generatedMedia = {
    kind: "image", assetId: "asset-1", orderId: "order-1", fileName: "poster.png",
    mimeType: "image/png", byteSize: 1024, sha256: "a".repeat(64), model: "test-image-model",
    generatedAt: "2026-12-15T00:00:00.000Z", storage: "private_owner_scoped",
    humanVisualReviewRequired: true, mediaInspectionPerformed: false, externallyDelivered: false
  };
  const checkpoint = createAssistantCheckpoint({
    jobId: "11111111-1111-4111-8111-111111111111",
    ownerId: "22222222-2222-4222-8222-222222222222",
    checkpointKey: "image-saved-checkpoint-01",
    stage: "task_execution_review",
    completedStages: ["opportunity_triage", "creative_production", "quality_review", "delivery_preparation", "earnings_audit", "task_execution_prepare"],
    resumeData: {
      imageGenerationPending: false,
      generatedMedia,
      modelReviews: [
        "opportunity_triage", "creative_production", "quality_review", "delivery_preparation", "earnings_audit"
      ].map(id => ({ id, status: "advisory_generated", output: "reviewed" }))
    }
  });
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Poster", contentType: "image", brief: "Make a poster",
    rights: "owned", allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    resumeCheckpoint: checkpoint,
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "unexpected" }; } },
    imageExecutor: { status: "ready", async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1]), mimeType: "image/png" }; } },
    persistMedia: async () => ({ ok: false, reason: "must_not_upload_twice" })
  });
  assert.equal(modelCalls, 0);
  assert.equal(imageCalls, 0);
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.generatedMedia.assetId, "asset-1");
});

test("production text execution fails closed when private artifact persistence is required but unavailable", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Persistence required",
    contentType: "text",
    message: "Write a short product description.",
    rights: "owned",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Draft requiring storage", model: "test-model" }; }
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "task_artifact_storage_unavailable");
  assert.match(result.error, /durably stored/);
});

test("video and audio tasks produce clearly labeled text preproduction plans, never fake media", async () => {
  for (const [contentType, expectedInstruction, output] of [
    ["video", /استوری‌بورد صحنه‌به‌صحنه/, "Storyboard plan"],
    ["audio", /ساختار زمانی/, "Audio production plan"]
  ]) {
    let calls = 0;
    const modelClient = {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete(args) {
        calls += 1;
        assert.match(args.user, expectedInstruction);
        return { ok: true, content: output, model: "test-model" };
      }
    };
    const result = await routeTaskExecution({
      taskType: "task_execution",
      title: contentType === "video" ? "Short promo video" : "Podcast intro",
      contentType,
      brief: contentType === "video" ? "Plan a 20 second product video" : "Plan a 10 second audio intro",
      rights: "owned",
      allowExternalProcessing: true
    }, { modelClient, persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256 }), });

    assert.equal(calls, 5, contentType);
    assert.equal(result.execution.performed, true, contentType);
    assert.equal(result.execution.outputKind, "text_draft", contentType);
    assert.equal(result.execution.generatedMedia, null, contentType);
    assert.equal(result.capability.outputMode, "production_plan_draft", contentType);
    assert.equal(result.capability.outputs[0], "production_plan_draft", contentType);
    assert.equal(result.stages[1].output.content, output, contentType);
    assert.equal(result.stages[2].output.humanReviewRequired, true, contentType);
    assert.equal(result.stages[3].output.fileCreated, true, contentType);
    assert.equal(result.stages[3].output.privateStorageUploadPerformed, true, contentType);
  }
});



test("coding tasks require repository context and pass it into the assistant review", async () => {
  let calls = 0;
  const prompts = [];
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete(request) { calls += 1; prompts.push(request.user); return { ok: true, content: "Reviewed coding draft", model: "test-model" }; } };
  const missing = await routeTaskExecution({
    taskType: "task_execution", title: "Fix a bug", contentType: "coding",
    requirements: "Fix the login validation bug.", rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(missing.project.status, "needs_input");
  assert.deepEqual(missing.missingInputs, ["repositoryOrFiles"]);
  assert.equal(missing.execution.performed, false);
  assert.equal(missing.execution.providerInvocationCount, 0);
  assert.equal(calls, 0);

  const ready = await routeTaskExecution({
    taskType: "task_execution", title: "Fix a bug", contentType: "coding",
    requirements: "Fix the login validation bug.", repositoryOrFiles: "owner/repository",
    rights: "owned", allowExternalProcessing: true
  }, { modelClient, persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256 }), });
  assert.equal(ready.project.status, "draft_generated_needs_review");
  assert.equal(ready.execution.performed, true);
  assert.equal(calls, 5);
  assert.ok(prompts.every(prompt => prompt.includes("owner/repository")));
});


test("text-capable task categories all produce review-gated drafts after per-job consent", async () => {
  const cases = [
    { contentType: "text", message: "Write a product introduction." },
    { contentType: "translation", sourceText: "Hello world", targetLanguage: "Persian" },
    { contentType: "research", question: "Explain the topic using supplied context.", researchLanguage: "fa" },
    { contentType: "survey", surveySpecification: "Create a customer feedback questionnaire." },
    { contentType: "survey_response", surveyQuestions: "What features do you use most?", respondentFacts: "I use the search and export features weekly.", surveyAiAllowed: true },
    { contentType: "data_labeling", datasetReference: "attached-dataset.csv", labelingRules: "Classify sentiment." },
    { contentType: "document", sourceAssetOrBrief: "Create a structured project brief." },
    { contentType: "coding", requirements: "Write a pure function", repoContext: "owner/repository" }
  ];

  for (const task of cases) {
    const requests = [];
    const result = await routeTaskExecution({
      taskType: "task_execution",
      title: "Capability matrix: " + task.contentType,
      ...task,
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    }, {
      modelClient: {
        enabled: true,
        status: "ready",
        connectionVerified: true,
        async complete(request) {
          requests.push(request);
          return { ok: true, content: `Draft ${requests.length} for ${task.contentType}`, model: "test-model" };
        }
      },
      persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256 }),
      ...(task.contentType === "research" ? {
        tinyFishClient: {
          status: "ready",
          async searchAndFetch(query) {
            return { ok: true, status: "completed", query, sources: [{ title: "Test source", url: "https://example.com/source" }], context: "Verified test evidence from https://example.com/source" };
          }
        }
      } : {})
    });

    assert.equal(result.ok, true, task.contentType);
    assert.equal(result.capability.id, task.contentType);
    assert.equal(result.execution.performed, true, task.contentType);
    assert.equal(result.execution.status, "draft_generated_needs_review", task.contentType);
    assert.equal(result.execution.outputKind, "text_draft", task.contentType);
    assert.equal(requests.length, 5, task.contentType);
    assert.equal(result.assistantTeam.status, "five_assistants_completed", task.contentType);
    assert.equal(result.assistantTeam.completed, 5, task.contentType);
    assert.equal(result.project.externalActionsPerformed, false, task.contentType);

    const production = result.stages.find(stage => stage.id === "creative_production").output;
    assert.equal(production.kind, "text_draft", task.contentType);
    assert.match(production.artifact.sha256, /^[a-f0-9]{64}$/, task.contentType);
    assert.equal(production.externallyDelivered, false, task.contentType);
    if (task.contentType === "survey") {
      assert.ok(requests.every(request => request.user.includes("در نظرسنجی پولیِ شخص ثالث شرکت نکن یا پاسخی ارسال نکن")));
      assert.ok(requests.some(request => request.system.includes("create the requested questionnaire and analysis plan only")));
    }
    if (task.contentType === "survey_response") {
      assert.ok(requests.every(request => request.user.includes("I use the search and export features weekly.")));
      assert.ok(requests.every(request => request.user.includes("هرگز تجربه، هویت یا واقعیت شخصی جعل نکن") || request.user.includes("پاسخ پیشنهادی را فقط بر اساس اطلاعات واقعی")));
      assert.ok(requests.every(request => request.user.includes("هیچ پاسخ یا فرمی را ارسال نکن")));
    }
  }
});

test("long translation source text is preserved beyond the generic 1,800-character field cap", async () => {
  let prompts = [];
  const longSource = "متن منبع آزمایشی ".repeat(180) + "END_OF_LONG_SOURCE";
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(args) {
      prompts.push(args.user);
      return { ok: true, content: "ترجمه کامل آزمایشی", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Long translation",
    contentType: "translation",
    sourceText: longSource,
    targetLanguage: "English",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.equal(prompts.length, 5);
  assert.ok(prompts.every(prompt => prompt.includes("END_OF_LONG_SOURCE")));
});

test("credentials are redacted from every assistant role payload, including producer task context", async () => {
  const prompts = [];
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(args) {
      prompts.push(args.user);
      return { ok: true, content: "Draft ready", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate private notes",
    contentType: "translation",
    sourceText: "Public sentence. Password=hunter2.\nAPI_KEY=sk-live.123456.token\nRecovery phrase: alpha beta gamma delta.\nپاسخ عادی. رمز عبور: secret-persian",
    targetLanguage: "Persian",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.equal(prompts.length, 5);
  for (const prompt of prompts) {
    assert.doesNotMatch(prompt, /hunter2|sk-live\.123456\.token|alpha beta gamma delta|secret-persian/);
    assert.match(prompt, /sensitive detail omitted|اطلاعات حساس حذف شد/);
  }
});

test("user-supplied task specifications reach all five assistant roles", async () => {
  const prompts = [];
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(args) {
      prompts.push(args.user);
      return { ok: true, content: "Three concise bullet points.", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Write product copy",
    contentType: "text",
    brief: "Write a product description.",
    specifications: "Use exactly three bullet points. Avoid unsupported performance claims.",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.equal(prompts.length, 5);
  assert.ok(prompts.every(prompt => prompt.includes("Use exactly three bullet points.")));
  assert.ok(prompts.every(prompt => prompt.includes("Avoid unsupported performance claims.")));
});

test("production text execution fails the job when private artifact storage rejects the draft", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Storage rejection",
    contentType: "text",
    message: "Write a short product description.",
    rights: "owned",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Draft requiring storage", model: "test-model" }; }
    },
    persistTextArtifact: async () => ({ ok: false, reason: "task_artifact_storage_failed" })
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "task_artifact_storage_failed");
  assert.match(result.error, /durably stored/);
});

test("authorized production text execution fails instead of entering review when model generation fails", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Provider failure",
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
      async complete() { return { ok: false, reason: "provider_rate_limited" }; }
    },
    persistTextArtifact: async () => {
      throw new Error("storage must not be called without a draft");
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "provider_rate_limited");
  assert.match(result.error, /cannot enter human review/);
});

test("production persistence gate preserves the per-job consent pause without calling the model", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Consent still required",
    contentType: "text",
    message: "Write a short original paragraph.",
    rights: "owned"
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { calls += 1; return { ok: true, content: "unexpected", model: "test-model" }; }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.project.status, "consent_required");
  assert.equal(result.execution.performed, false);
  assert.equal(calls, 0);
});

test("approved production image task fails instead of entering review when generation fails", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Approved poster",
    contentType: "image",
    brief: "Create an original poster.",
    rights: "owned",
    allowExternalProcessing: true,
    mediaGenerationApproved: true,
    budgetApproved: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Poster prompt", model: "test-model" }; }
    },
    imageExecutor: {
      status: "ready",
      connectionVerified: true,
      async generate() { return { ok: false, reason: "image_provider_failed" }; }
    },
    persistMedia: async () => {
      throw new Error("storage must not run without generated media");
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "image_provider_failed");
  assert.match(result.error, /cannot enter human review/);
});

test("approved production image task fails when generated media cannot be privately stored", async () => {
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Unstored poster",
    contentType: "image",
    brief: "Create an original poster.",
    rights: "owned",
    allowExternalProcessing: true,
    mediaGenerationApproved: true,
    budgetApproved: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Poster prompt", model: "test-model" }; }
    },
    imageExecutor: {
      status: "ready",
      connectionVerified: true,
      async generate() { return { ok: true, bytes: new Uint8Array([1,2,3,4]), mimeType: "image/png", model: "test-image-model" }; }
    },
    persistMedia: async () => ({ ok: false, reason: "image_storage_failed" })
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "image_storage_failed");
  assert.match(result.error, /cannot enter human review/);
});

test("Browser task is hard-disabled even when provider and per-job approvals are supplied", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    id: "browser-policy-block",
    taskType: "task_execution",
    title: "Browser task not connected",
    contentType: "browser_task",
    sourceUrl: "https://example.com",
    taskInstructions: "Inspect the supplied public page in read-only mode.",
    message: "Open the supplied site and complete the form.",
    rights: "owned",
    allowExternalProcessing: true,
    browserAutomationApproved: true,
    meteredBrowserUsageApproved: true,
    budgetApproved: true
  }, {
    requireDurableArtifactPersistence: true,
    tinyFishBrowserClient: { status: "ready", configured: true, async runReadOnly() { calls += 1; return { ok: true }; } },
    modelClient: { enabled: true, status: "ready", connectionVerified: true }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "disabled_by_policy");
  assert.equal(calls, 0);
});

test("research requires an explicit language or country and does not call TinyFish or the model without one", async () => {
  let researchCalls = 0;
  let modelCalls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research locale guard", contentType: "research",
    question: "Public research question", rights: "owned", allowExternalProcessing: true, budget: "0"
  }, {
    tinyFishClient: { status: "ready", async searchAndFetch() { researchCalls += 1; return { ok: true, sources: [{ url: "https://example.com" }], context: "evidence" }; } },
    modelClient: { status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "draft" }; } }
  });
  assert.equal(result.project.status, "needs_input");
  assert.ok(result.missingInputs.includes("researchLocationOrLanguage"));
  assert.equal(researchCalls, 0);
  assert.equal(modelCalls, 0);
});

test("research passes the selected language and optional country through to TinyFish", async () => {
  let receivedOptions;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Persian research", contentType: "research",
    question: "موضوع پژوهش عمومی", researchLanguage: "fa", researchLocation: "US,GB,DE",
    rights: "owned", allowExternalProcessing: true, budget: "0"
  }, {
    tinyFishClient: {
      status: "ready",
      async searchAndFetch(query, options) {
        receivedOptions = options;
        return { ok: true, status: "completed", query, sources: [{ title: "Source", url: "https://example.com/source" }], context: "Evidence" };
      }
    },
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { return { ok: true, content: "Draft research evidence summary with citations.", model: "test-model" }; } },
    persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/research.md", sha256: metadata.sha256 })
  });
  assert.equal(receivedOptions.language, "fa");
  assert.equal(receivedOptions.location, "US,GB,DE");
  assert.equal(result.researchEvidence.language, "fa");
  assert.equal(result.researchEvidence.location, "US,GB,DE");
  assert.equal(result.execution.status, "draft_generated_needs_review");
});

test("research rejects malformed country codes even when a valid language was supplied", async () => {
  let researchCalls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Invalid research locale", contentType: "research",
    question: "Public research question", researchLanguage: "fa", researchLocation: "WORLD",
    rights: "owned", allowExternalProcessing: true, budget: "0"
  }, {
    tinyFishClient: { status: "ready", async searchAndFetch() { researchCalls += 1; return { ok: true, sources: [{ url: "https://example.com" }], context: "evidence" }; } },
    modelClient: { status: "ready", connectionVerified: true, async complete() { throw new Error("model must not run"); } }
  });
  assert.equal(result.project.status, "needs_input");
  assert.ok(result.missingInputs.includes("researchLocaleFormat"));
  assert.equal(researchCalls, 0);
});

test("browser task requires external-processing consent even when the provider is disabled", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Inspect public page", contentType: "browser_task", sourceUrl: "https://example.com",
    taskInstructions: "Read the public page", rights: "owned", allowExternalProcessing: false, browserAutomationApproved: true,
    meteredBrowserUsageApproved: true, budgetApproved: true
  }, { tinyFishBrowserClient: { configured: false, async runReadOnly() { calls += 1; } } });
  assert.equal(result.project.status, "browser_consent_required");
  assert.equal(calls, 0);
});


test("text deliverables fail closed when the five-assistant quality review does not complete", async () => {
  let calls = 0;
  let persisted = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "QC must pass", contentType: "text",
    message: "Write a short factual summary.", rights: "owned", allowExternalProcessing: true
  }, {
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        calls += 1;
        if (request.user?.includes("پیش‌نویس تولیدشده را با بریف تطبیق بده")) {
          return { ok: false, reason: "quality_provider_unavailable" };
        }
        return { ok: true, content: "Producer draft", model: "test-model" };
      }
    },
    persistTextArtifact: async () => { persisted += 1; return { ok: true }; }
  });

  assert.equal(calls, 5);
  assert.equal(persisted, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "quality_provider_unavailable");
  assert.equal(result.execution.outputKind, "none");
  assert.equal(result.project.status, "quality_provider_unavailable");
});


test("image generation fails closed when the five-assistant quality review does not complete", async () => {
  let imageCalls = 0;
  let persisted = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "QC must pass before image generation", contentType: "image",
    brief: "Create an original editorial poster.", rights: "owned",
    allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        if (request.user?.includes("پیش‌نویس تولیدشده را با بریف تطبیق بده")) {
          return { ok: false, reason: "quality_provider_unavailable" };
        }
        return { ok: true, content: "A clean original editorial poster prompt.", model: "test-model" };
      }
    },
    imageExecutor: {
      status: "ready", connectionVerified: true,
      async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", model: "test-image-model" }; }
    },
    persistMedia: async () => { persisted += 1; return { ok: true, assetId: "asset-1", orderId: "order-1", sha256: "a".repeat(64) }; },
    requireDurableArtifactPersistence: true,
    ownerId: "owner-1"
  });

  assert.equal(imageCalls, 0);
  assert.equal(persisted, 0);
  assert.equal(result.ok, false);
  assert.equal(result.status, "quality_provider_unavailable");
});


test("image generation fails closed when the creative producer does not return a usable prompt", async () => {
  let imageCalls = 0;
  let persisted = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Producer output is required", contentType: "image",
    brief: "Create an original editorial poster.", rights: "owned",
    allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        if (request.user?.includes("این تسک را با داده‌های ارائه‌شده واقعاً انجام بده")) {
          return { ok: false, reason: "creative_producer_unavailable" };
        }
        return { ok: true, content: "Quality reviewer cannot replace the missing producer output.", model: "test-model" };
      }
    },
    imageExecutor: {
      status: "ready", connectionVerified: true,
      async generate() { imageCalls += 1; return { ok: true, bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", model: "test-image-model" }; }
    },
    persistMedia: async () => { persisted += 1; return { ok: true, assetId: "asset-1", orderId: "order-1", sha256: "a".repeat(64) }; },
    requireDurableArtifactPersistence: true,
    ownerId: "owner-1"
  });

  assert.equal(imageCalls, 0);
  assert.equal(persisted, 0);
  assert.equal(result.ok, false);
  assert.equal(result.status, "creative_producer_unavailable");
});


test("approved graphic-design task generates and persists a private design image", async () => {
  let imageCalls = 0;
  let persisted = null;
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete() { return { ok: true, content: "A polished graphic-design poster prompt.", model: "test-text-model" }; }
  };
  const imageExecutor = {
    status: "ready", connectionVerified: true,
    async generate(args) {
      imageCalls += 1;
      assert.match(args.prompt, /graphic-design poster prompt/);
      return { ok: true, bytes: new Uint8Array([1, 2, 3, 4]), mimeType: "image/png", model: "test-image-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Brand poster", contentType: "design",
    brief: "Create a graphic poster for an original brand.", rights: "owned",
    allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient, imageExecutor, ownerId: "owner-1",
    persistMedia: async input => {
      persisted = input;
      return { ok: true, assetId: "design-asset-1", orderId: "design-order-1", fileName: "brand-poster.png", sha256: "b".repeat(64), generatedAt: "2026-12-21T00:00:00.000Z" };
    }
  });

  assert.equal(imageCalls, 1);
  assert.equal(persisted.capability, "design");
  assert.equal(result.ok, true);
  assert.equal(result.execution.outputKind, "design");
  assert.equal(result.execution.generatedMedia.kind, "design");
  assert.equal(result.execution.generatedMedia.humanVisualReviewRequired, true);
  assert.equal(result.execution.generatedMedia.externallyDelivered, false);
  assert.equal(result.capability.canGenerateDesign, true);
});

test("survey response drafts require platform permission and user-provided non-sensitive facts", async () => {
  let calls = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "Draft", model: "test-model" }; } };
  const missingPermission = await routeTaskExecution({
    taskType: "task_execution", title: "Paid survey response", contentType: "survey_response",
    surveyQuestions: "What features do you use?", respondentFacts: "I use search weekly.",
    allowExternalProcessing: true, rights: "owned"
  }, { modelClient });
  assert.equal(missingPermission.project.status, "needs_input");
  assert.ok(missingPermission.missingInputs.includes("surveyRulesConfirmation"));
  assert.equal(missingPermission.execution.performed, false);

  const sensitive = await routeTaskExecution({
    taskType: "task_execution", title: "Health survey response", contentType: "survey_response",
    surveyQuestions: "Describe your health condition and treatment.",
    respondentFacts: "User-provided facts omitted for privacy.",
    surveyAiAllowed: true, allowExternalProcessing: true, rights: "owned"
  }, { modelClient });
  assert.equal(sensitive.project.status, "needs_input");
  assert.ok(sensitive.missingInputs.includes("sensitiveSurveyContentNotSupported"));
  assert.equal(sensitive.execution.performed, false);

  const localizedSensitive = await routeTaskExecution({
    taskType: "task_execution", title: "Survey response", contentType: "survey_response",
    surveyQuestions: "Sağlık durumunuzu açıklayın.",
    respondentFacts: "Sensitive facts are not provided.",
    surveyAiAllowed: true, allowExternalProcessing: true, rights: "owned"
  }, { modelClient });
  assert.equal(localizedSensitive.project.status, "needs_input");
  assert.ok(localizedSensitive.missingInputs.includes("sensitiveSurveyContentNotSupported"));
  assert.equal(localizedSensitive.execution.performed, false);
  assert.equal(calls, 0);
});


test("standalone Creative Producer runs only its own role and persists its text draft for human review", async () => {
  let calls = 0;
  let persisted = null;
  const result = await routeTaskExecution({
    id: "creative-producer-only-1",
    taskType: "task_execution",
    assistantMode: "creative_producer",
    title: "Standalone producer",
    contentType: "text",
    message: "Write an original short product description using only these facts: ceramic mug, 300 ml.",
    specifications: "Persian, 100 words maximum.",
    rights: "owned",
    budget: "0",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        calls += 1;
        assert.match(request.user, /واقعاً انجام بده/);
        return { ok: true, content: "ماگ سرامیکی ۳۰۰ میلی‌لیتری؛ طراحی ساده برای نوشیدنی روزمره.", model: "free-test-model" };
      }
    },
    persistTextArtifact: async ({ content, metadata }) => {
      persisted = { content, metadata };
      return { ok: true, bucket: "assistant-task-artifacts", path: "owner/job/creative.md", sha256: metadata.sha256 };
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, true);
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.outputKind, "text_draft");
  assert.equal(result.execution.status, "draft_generated_needs_review");
  assert.equal(result.assistantTeam.reviews.length, 1);
  assert.equal(result.assistantTeam.reviews[0].id, "creative_production");
  assert.equal(persisted.content.includes("ماگ سرامیکی"), true);
  assert.equal(result.execution.externallyDelivered, undefined);
});


test("standalone Creative Producer flags unsupported product claims and repeated paragraphs before human review", async () => {
  let calls = 0;
  let saved = null;
  const paragraph = "The fictional desk lamp is ceramic, CE certified and covered by a lifetime warranty. It offers reliable waterproof performance.";
  const result = await routeTaskExecution({
    id: "creative-producer-product-claim-guard",
    taskType: "task_execution",
    assistantMode: "creative_producer",
    title: "Fictional desk lamp product description",
    contentType: "text",
    message: "Write a product description for a fictional desk lamp. Do not invent technical specifications, certifications, warranties or performance claims.",
    specifications: "Persian, 350 words maximum.",
    rights: "owned",
    budget: "0",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete() {
        calls += 1;
        return { ok: true, content: Array(12).fill(paragraph).join("\\n\\n"), model: "free-test-model" };
      }
    },
    persistTextArtifact: async ({ content, metadata }) => {
      saved = { content, metadata };
      return { ok: true, bucket: "assistant-task-artifacts", path: "owner/job/product.md", sha256: metadata.sha256 };
    }
  });

  assert.equal(calls, 1, "standalone Creative Producer must not invoke Quality Reviewer");
  assert.equal(result.ok, true);
  assert.equal(result.execution.status, "draft_generated_needs_review");
  assert.equal(result.assistantTeam.externalCalls, 1);
  assert.deepEqual(result.assistantTeam.reviews.map(review => review.id), ["creative_production"]);
  const screening = result.stages[1].output.deterministicTextScreening;
  assert.equal(screening.status, "revision_required");
  assert.ok(screening.unsupportedProductClaims.includes("جنس و متریال"));
  assert.ok(screening.unsupportedProductClaims.includes("گواهی و استاندارد"));
  assert.ok(screening.unsupportedProductClaims.includes("ضمانت و گارانتی"));
  assert.ok(screening.unsupportedProductClaims.includes("عملکرد و مقاومت"));
  assert.ok(saved.content.length > 0);
  assert.equal(result.project.externalActionsPerformed, false);
});


test("standalone Quality Reviewer reviews only the supplied draft and persists a private QA report", async () => {
  let calls = 0;
  let persisted = null;
  const result = await routeTaskExecution({
    id: "quality-review-only-1",
    taskType: "task_execution",
    assistantMode: "quality_reviewer",
    title: "Standalone quality review",
    contentType: "text",
    message: "Check the draft against this brief: describe a paper notebook in one sentence, without unsupported features.",
    draftForReview: "This waterproof leather notebook has a 500-page capacity.",
    targetLanguage: "English",
    rights: "unknown",
    budget: "0",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        calls += 1;
        assert.match(request.system, /independent quality gate/);
        assert.match(request.user, /waterproof leather notebook/);
        return { ok: true, content: "Corrected draft: A notebook made of paper.\n\nQA verdict: revise. Unsupported waterproof and leather claims were removed." , model: "free-test-model" };
      }
    },
    persistTextArtifact: async ({ content, metadata }) => {
      persisted = { content, metadata };
      return { ok: true, bucket: "assistant-task-artifacts", path: "owner/job/quality-review.md", sha256: metadata.sha256 };
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, true);
  assert.equal(result.project.currentStage, "quality_review");
  assert.equal(result.execution.status, "quality_review_completed_needs_human_approval");
  assert.equal(result.execution.outputKind, "quality_review_report");
  assert.equal(result.assistantTeam.reviews.length, 1);
  assert.equal(result.assistantTeam.reviews[0].id, "quality_review");
  assert.equal(persisted.content.includes("Unsupported waterproof"), true);
  assert.equal(result.execution.externallyDelivered, false);
});

test("standalone Quality Reviewer refuses to call the model without an exact draft", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution",
    assistantMode: "quality_reviewer",
    title: "Missing draft",
    contentType: "text",
    message: "Review this draft against the brief.",
    allowExternalProcessing: true
  }, {
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "should not run" }; } }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "needs_input");
  assert.equal(calls, 0);
});


test("standalone Delivery Assistant prepares a private manifest without sending anything", async () => {
  let calls = 0;
  let persisted = null;
  const result = await routeTaskExecution({
    id: "delivery-assistant-only-1",
    taskType: "task_execution",
    assistantMode: "delivery_preparation",
    title: "Standalone delivery package",
    contentType: "document",
    message: "Prepare a delivery package for a one-sentence paper notebook description. Do not send or upload anything.",
    draftForDelivery: "A notebook made of paper.",
    qualityReview: "QA verdict: revise. Final human approval has not been recorded.",
    requiredAssets: "final-description.md\npreview.png",
    includedAssets: "final-description.md",
    deliveryChannel: "",
    version: "v1",
    targetLanguage: "Persian",
    rights: "unknown",
    budget: "0",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        calls += 1;
        assert.match(request.system, /never attach, upload, transmit, publish/);
        assert.match(request.user, /A notebook made of paper/);
        assert.doesNotMatch(request.user, /preview\.png|final-description\.md/);
        assert.match(request.user, /"requiredAssetCount":2/);
        assert.match(request.user, /"includedAssetCount":1/);
        return { ok: true, content: "وضعیت بسته: revision_required\n*   **مانیفست فایل‌ها:**\n    * Notebook_Description: موجود\n    * Product_Specs_Sheet: مفقود\n*   **وضعیت QC و حقوق:**\nQC: نیازمند تأیید انسانی.\nحقوق: نامشخص.\n**متن شرح:**\n«This high-quality notebook has a leather cover.»\n\nبا احترام، هیچ فایلی ارسال نشده است.", model: "free-test-model" };
      }
    },
    persistTextArtifact: async ({ content, metadata }) => {
      persisted = { content, metadata };
      return { ok: true, bucket: "assistant-task-artifacts", path: "owner/job/delivery-package.md", sha256: metadata.sha256 };
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, true);
  assert.equal(result.project.currentStage, "delivery_preparation");
  assert.equal(result.execution.status, "delivery_package_prepared_needs_human_approval");
  assert.equal(result.execution.outputKind, "delivery_package_manifest");
  assert.equal(result.assistantTeam.reviews.length, 1);
  assert.equal(result.assistantTeam.reviews[0].id, "delivery_preparation");
  assert.equal(persisted.content.includes("نام فایل‌ها"), true);
  assert.equal(persisted.content.includes("A notebook made of paper."), true);
  assert.doesNotMatch(persisted.content, /high-quality|leather cover|Notebook_Description|Product_Specs_Sheet/);
  assert.match(persisted.content, /تعداد اقلام لازم: 2/);
  assert.match(persisted.content, /تعداد اقلام ارائه‌شده: 1/);
  assert.doesNotMatch(persisted.content, /تعداد دارایی‌های مورد نیاز|Product_Specs_Sheet|Notebook_Description/);
  assert.equal((persisted.content.match(/مانیفست فایل‌ها/g) || []).length, 1);
  assert.equal(result.execution.externallyDelivered, false);
  assert.equal(result.humanApproval.required, true);
});


test("standalone Earnings Auditor prepares an audit report but never verifies or posts income", async () => {
  let calls = 0;
  let persisted = null;
  const result = await routeTaskExecution({
    id: "earnings-auditor-only-1",
    taskType: "task_execution",
    assistantMode: "earnings_audit",
    title: "Standalone earnings audit",
    contentType: "document",
    message: "Audit the task delivery and claimed payment state. Do not assume payment was received.",
    draftForAudit: "Work marked complete; customer acceptance has not been confirmed.",
    customerAcceptanceEvidence: "",
    paymentEvidence: "A receipt description was supplied, but no independent provider verification is available.",
    paymentStatus: "claimed_paid",
    amount: "250",
    currency: "USD",
    payout: "crypto",
    taskExecutionStatus: "delivery_review_required",
    allowExternalProcessing: true
  }, {
    requireDurableArtifactPersistence: true,
    modelClient: {
      enabled: true, status: "ready", connectionVerified: true,
      async complete(request) {
        calls += 1;
        assert.match(request.system, /bookkeeping process auditor/);
        assert.match(request.user, /paymentEvidenceProvided/);
        assert.match(request.user, /paymentStatusClaimed/);
        assert.doesNotMatch(request.user, /250|receipt description|0xabc/);
        return { ok: true, content: "وضعیت: پرداخت ادعاشده است اما تأیید مستقل نشده؛ ثبت درآمد متوقف بماند.", model: "free-test-model" };
      }
    },
    persistTextArtifact: async ({ content, metadata }) => {
      persisted = { content, metadata };
      return { ok: true, bucket: "assistant-task-artifacts", path: "owner/job/earnings-audit.md", sha256: metadata.sha256 };
    }
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, true);
  assert.equal(result.project.currentStage, "earnings_audit");
  assert.equal(result.execution.status, "earnings_audit_completed_needs_human_approval");
  assert.equal(result.execution.paymentVerified, false);
  assert.equal(result.execution.ledgerPosted, false);
  assert.equal(result.execution.externallyDelivered, false);
  assert.match(persisted.content, /پرداخت به‌صورت مستقل تأیید نشده است/);
  assert.match(persisted.content, /مجاز به ثبت درآمد به‌عنوان دریافتی: خیر/);
  assert.match(persisted.content, /شناسه تراکنش.*چت وارد نکنید/);
  assert.equal(result.humanApproval.required, true);
});

test("standalone Earnings Auditor refuses to call the model without a task context", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    taskType: "task_execution",
    assistantMode: "earnings_audit",
    contentType: "document",
    allowExternalProcessing: true
  }, {
    modelClient: { enabled: true, status: "ready", connectionVerified: true, async complete() { calls += 1; return { ok: true, content: "should not run" }; } }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, "needs_input");
  assert.equal(calls, 0);
});


test("self-hosted browser relay is called only for fully approved read-only tasks", async () => {
  let calls = 0;
  let persisted = 0;
  const result = await routeTaskExecution({
    id: "browser-policy-block",
    taskType: "task_execution",
    title: "Read public page",
    contentType: "browser_task",
    browserUrl: "https://example.com/public",
    taskInstructions: "Read the public page only.",
    rights: "owned",
    allowExternalProcessing: true,
    browserAutomationApproved: true,
    meteredBrowserUsageApproved: true,
    budgetApproved: true,
    browserProfileUseApproved: true,
    sessionProvider: "instagram",
    sessionAccountId: "chef-account"
  }, {
    ownerId: "39ff2a4a-5852-4a95-8313-984014098dd6",
    jobId: "39ff2a4a-5852-4a95-8313-984014098dd7",
    selfHostedBrowserClient: {
      status: "ready", configured: true, connectionVerified: true,
      async runReadOnly(args) {
        calls++;
        assert.equal(args.readOnly, true);
        assert.equal(args.jobId, "39ff2a4a-5852-4a95-8313-984014098dd7");
        assert.equal(args.browserProfileUseApproved, true);
        assert.equal(args.sessionProvider, "instagram");
        assert.equal(args.sessionAccountId, "chef-account");
        return { ok: true, result: { content: "Public content", finalUrl: "https://example.com/public" }, runId: null, steps: 1 };
      }
    },
    persistTextArtifact: async ({ jobId, content, metadata }) => {
      persisted++;
      assert.equal(jobId, "39ff2a4a-5852-4a95-8313-984014098dd7");
      assert.match(content, /Public content/);
      return { ok: true, sha256: metadata.sha256 };
    }
  });
  assert.equal(calls, 1);
  assert.equal(persisted, 1);
  assert.equal(result.execution.performed, true);
});


test("self-hosted browser relay refuses execution without explicit external-processing consent", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    id: "browser-external-consent-required",
    taskType: "task_execution",
    title: "Read public page",
    contentType: "browser_task",
    browserUrl: "https://example.com/public",
    taskInstructions: "Read the public page only.",
    rights: "owned",
    allowExternalProcessing: false,
    browserAutomationApproved: true,
    meteredBrowserUsageApproved: true,
    budgetApproved: true
  }, {
    ownerId: "39ff2a4a-5852-4a95-8313-984014098dd6",
    jobId: "39ff2a4a-5852-4a95-8313-984014098dd7",
    selfHostedBrowserClient: {
      configured: true,
      async runReadOnly() { calls++; return { ok: true }; }
    }
  });
  assert.equal(calls, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "browser_consent_required");
});


test("configured but unverified self-hosted relay cannot execute browser tasks", async () => {
  let calls = 0;
  const result = await routeTaskExecution({
    id: "browser-relay-unverified",
    taskType: "task_execution",
    title: "Read public page",
    contentType: "browser_task",
    browserUrl: "https://example.com/public",
    taskInstructions: "Read the public page only.",
    rights: "owned",
    allowExternalProcessing: true,
    browserAutomationApproved: true,
    meteredBrowserUsageApproved: true,
    budgetApproved: true
  }, {
    ownerId: "39ff2a4a-5852-4a95-8313-984014098dd6",
    jobId: "39ff2a4a-5852-4a95-8313-984014098dd7",
    selfHostedBrowserClient: {
      configured: true,
      connectionVerified: false,
      async runReadOnly() { calls++; return { ok: true }; }
    }
  });
  assert.equal(calls, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "browser_provider_unavailable");
  assert.equal(result.capability.providerConnectionVerified, false);
});
