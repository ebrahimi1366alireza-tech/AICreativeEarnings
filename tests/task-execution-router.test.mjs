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
      assert.doesNotMatch(args.user, /private@example\.com|\+374 00 123456|Alireza|private address/i);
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
  assert.equal(result.stages[2].output.humanReviewRequired, true);
  assert.equal(result.stages[3].output.fileCreated, false);
});

test("research task discovers public sources and persists source citations in its draft", async () => {
  let modelCalls = 0;
  let searchedQuery = "";
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete(args) {
      modelCalls += 1;
      assert.match(args.user, /Retrieved public sources/);
      assert.match(args.user, /https:\/\/en\.wikipedia\.org\/wiki\/Artificial_intelligence/);
      assert.doesNotMatch(args.user, /private@example\.com|\+374 00 123456/);
      return { ok: true, content: "Research report with [1] citation.", model: "test-model" };
    }
  };
  const researchSourceProvider = {
    status: "ready",
    async search(args) {
      searchedQuery = args.query;
      assert.equal(args.limit, 6);
      return {
        ok: true,
        sources: [{
          provider: "Wikipedia",
          type: "encyclopedia",
          title: "Artificial intelligence",
          url: "https://en.wikipedia.org/wiki/Artificial_intelligence",
          snippet: "An overview of artificial intelligence.",
          publishedYear: null
        }]
      };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Research multilingual AI evaluation",
    contentType: "research",
    question: "How do open-source language models support multilingual AI evaluation? private@example.com +374 00 123456. My name is Alireza and my address is private.",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient, researchSourceProvider });
  assert.equal(modelCalls, 5);
  assert.doesNotMatch(searchedQuery, /private@example\.com|\+374 00 123456/);
  assert.equal(result.project.status, "draft_generated_needs_review");
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.researchSourcesCount, 1);
  assert.equal(result.modelExecution.researchSourcesRetrieved, 1);
  assert.match(result.stages[1].output.content, /## منابع بازیابی‌شده/);
  assert.match(result.stages[1].output.content, /https:\/\/en\.wikipedia\.org\/wiki\/Artificial_intelligence/);
});

test("article alias uses source-backed research by default", async () => {
  let modelCalls = 0;
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete() { modelCalls += 1; return { ok: true, content: "Article draft with [1] citation.", model: "test-model" }; }
  };
  const researchSourceProvider = {
    status: "ready",
    async search() {
      return { ok: true, sources: [{ provider: "Crossref", title: "A paper", url: "https://openalex.org/W1", snippet: "A research abstract.", publishedYear: 2024 }] };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Write a sourced article", contentType: "article",
    brief: "Write an article about multilingual AI evaluation", rights: "owned", allowExternalProcessing: true
  }, { modelClient, researchSourceProvider });
  assert.equal(modelCalls, 5);
  assert.equal(result.execution.researchSourcesCount, 1);
  assert.match(result.stages[1].output.content, /https:\/\/openalex\.org\/W1/);
});

test("research task fails closed when public source discovery returns no sources", async () => {
  let modelCalls = 0;
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete() { modelCalls += 1; return { ok: true, content: "must not run" }; }
  };
  const researchSourceProvider = {
    status: "ready",
    async search() { return { ok: false, reason: "public_research_sources_unavailable", sources: [] }; }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research a niche topic", contentType: "research",
    question: "A highly specific topic with no public sources", rights: "owned", allowExternalProcessing: true
  }, { modelClient, researchSourceProvider });
  assert.equal(modelCalls, 0);
  assert.equal(result.project.status, "research_sources_unavailable");
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.providerInvocationCount, 0);
});

test("research draft flags missing in-text citations for human correction", async () => {
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete() { return { ok: true, content: "Research report with no numbered references.", model: "test-model" }; }
  };
  const researchSourceProvider = {
    status: "ready",
    async search() { return { ok: true, sources: [{ provider: "Crossref", title: "A paper", url: "https://doi.org/10.1234/example", snippet: "A source excerpt." }] }; }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research topic", contentType: "research",
    question: "Research a topic with public sources", rights: "owned", allowExternalProcessing: true
  }, { modelClient, researchSourceProvider });
  assert.equal(result.project.status, "draft_generated_needs_review");
  assert.equal(result.execution.citationValidation.valid, false);
  assert.equal(result.execution.citationValidation.missingCitations, true);
  assert.match(result.stages[1].output.content, /بازبینی ارجاع/);
});

test("research task fails closed when the public source provider is not connected", async () => {
  let modelCalls = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete() { modelCalls += 1; return { ok: true, content: "must not run" }; } };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Research topic", contentType: "research",
    question: "Research a topic", rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(modelCalls, 0);
  assert.equal(result.project.status, "research_sources_unavailable");
  assert.equal(result.execution.performed, false);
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

test("text task execution cannot override the worker's model consent and cost gate", async () => {
  let calls = 0;
  const modelClient = {
    enabled: true, status: "ready", connectionVerified: true,
    async complete() { calls += 1; return { ok: true, content: "unexpected external draft", model: "test-model" }; }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Consent-gated text draft",
    contentType: "text",
    brief: "Write a short original introduction.",
    rights: "owned",
    allowExternalProcessing: false
  }, { modelClient });
  assert.equal(calls, 0);
  assert.equal(result.assistantTeam.externalCalls, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.outputKind, "none");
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

test("image media approval cannot override the external-processing consent and cost gate", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  const modelClient = {
    status: "ready", connectionVerified: true, enabled: true,
    async complete() { modelCalls += 1; return { ok: true, content: "unexpected model output", model: "test-model" }; }
  };
  const imageExecutor = {
    status: "ready", connectionVerified: true,
    async generate() {
      imageCalls += 1;
      return { ok: true, bytes: new Uint8Array([1, 2, 3, 4]), mimeType: "image/png", model: "test-image-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Approved poster", contentType: "image",
    brief: "Make a poster", rights: "owned",
    allowExternalProcessing: false, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient, imageExecutor,
    persistMedia: async () => ({ ok: true, assetId: "asset-1", orderId: "order-1", fileName: "poster.png", sha256: "a".repeat(64), generatedAt: "2026-12-18T00:00:00.000Z" })
  });
  assert.equal(modelCalls, 0);
  assert.equal(imageCalls, 0);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "consent_required");
});

test("approved graphic design uses the private image executor and persists a design asset", async () => {
  let modelCalls = 0;
  let imageCalls = 0;
  let persisted = null;
  const modelClient = {
    status: "ready", connectionVerified: true, enabled: true,
    async complete() { modelCalls += 1; return { ok: true, content: "A polished editorial graphic design prompt", model: "test-text-model" }; }
  };
  const imageExecutor = {
    status: "ready", connectionVerified: true,
    async generate(args) {
      imageCalls += 1;
      assert.match(args.prompt, /graphic design prompt/);
      return { ok: true, bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", model: "test-image-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution", title: "Create event poster", contentType: "design",
    brief: "Design an editorial event poster", rights: "owned",
    allowExternalProcessing: true, mediaGenerationApproved: true, budgetApproved: true
  }, {
    modelClient, imageExecutor,
    persistMedia: async input => {
      persisted = input;
      return { ok: true, assetId: "design-asset-1", orderId: "order-design-1", fileName: "event-poster.png", sha256: "b".repeat(64), generatedAt: "2026-12-18T00:00:00.000Z" };
    }
  });
  assert.equal(modelCalls, 5);
  assert.equal(imageCalls, 1);
  assert.equal(persisted.capability, "design");
  assert.equal(result.project.status, "media_generated_needs_human_review");
  assert.equal(result.execution.performed, true);
  assert.equal(result.execution.outputKind, "design");
  assert.equal(result.execution.generatedMedia.kind, "design");
  assert.equal(result.capability.canGenerateDesign, true);
  assert.equal(result.capability.canGenerateImage, false);
  assert.equal(result.execution.generatedMedia.humanVisualReviewRequired, true);
  assert.equal(result.execution.generatedMedia.externallyDelivered, false);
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
    requireTextArtifactPersistence: true,
    modelClient: {
      enabled: true,
      status: "ready",
      connectionVerified: true,
      async complete() { return { ok: true, content: "Draft requiring storage", model: "test-model" }; }
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.execution.performed, false);
  assert.equal(result.execution.status, "task_artifact_storage_unavailable");
  assert.equal(result.execution.outputKind, "none");
  assert.equal(result.stages.find(stage => stage.id === "creative_production").output.kind, undefined);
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
    assert.equal(result.capability.outputs[0], "production_plan", contentType);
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
    { contentType: "research", question: "Explain the topic using supplied context." },
    { contentType: "survey", surveySpecification: "Create a customer feedback questionnaire." },
    { contentType: "data_labeling", sourceText: "row_id,text\n1,This is excellent.\n2,I dislike it.", labelingRules: "Classify sentiment." },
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
      researchSourceProvider: {
        status: "ready",
        async search() { return { ok: true, sources: [{ provider: "Wikipedia", title: "Research topic", url: "https://en.wikipedia.org/wiki/Research", snippet: "Public research source excerpt." }] }; }
      },
      persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256 }),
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
  }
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

test("data labeling requires actual text rows and never treats a filename as dataset content", async () => {
  let calls = 0;
  const modelClient = { enabled: true, status: "ready", connectionVerified: true, async complete(request) { calls++; return { ok: true, content: "Labeled supplied rows", model: "test-model" }; } };
  const missing = await routeTaskExecution({
    taskType: "task_execution", contentType: "data_labeling",
    datasetReference: "attached-dataset.csv", labelingRules: "Classify sentiment.",
    rights: "owned", allowExternalProcessing: true
  }, { modelClient });
  assert.equal(missing.project.status, "needs_input");
  assert.deepEqual(missing.missingInputs, ["datasetRows"]);
  assert.equal(calls, 0);

  const rows = "row_id,text\n1,This is excellent.\n2,I dislike it.";
  const ready = await routeTaskExecution({
    taskType: "task_execution", contentType: "data_labeling",
    sourceText: rows, labelingRules: "Classify sentiment.",
    rights: "owned", allowExternalProcessing: true
  }, {
    modelClient: { ...modelClient, async complete(request) { calls++; assert.ok(request.user.includes("This is excellent.")); assert.ok(request.user.includes("I dislike it.")); return { ok: true, content: "Labeled only supplied rows", model: "test-model" }; } },
    persistTextArtifact: async ({ metadata }) => ({ ok: true, bucket: "assistant-task-artifacts", path: "test/artifact.md", sha256: metadata.sha256 })
  });
  assert.equal(ready.project.status, "draft_generated_needs_review");
  assert.equal(ready.execution.performed, true);
  assert.equal(calls, 5);
});


test("all five assistant payloads redact English and Persian credentials in role-specific task fields", async () => {
  const prompts = [];
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(request) {
      prompts.push(request.user);
      return { ok: true, content: "ترجمه آماده شد", model: "test-model" };
    }
  };
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate private account notes",
    contentType: "translation",
    sourceText: [
      "Translate the ordinary sentence.",
      "Password: hunter2-secret",
      "API_KEY=sk-live-987654-token",
      "Recovery phrase: alpha beta gamma delta",
      "رمز عبور: secret.value.123",
      "شماره تماس: ۰۹۱۲۳۴۵۶۷۸۹",
      "کد ملی: ۱۲۳۴۵۶۷۸۹۰"
    ].join("\n"),
    targetLanguage: "Persian",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });

  assert.equal(result.execution.performed, true);
  assert.equal(prompts.length, 5);
  for (const prompt of prompts) {
    assert.doesNotMatch(prompt, /hunter2-secret|sk-live-987654-token|alpha beta gamma delta|secret\.value\.123|۰۹۱۲۳۴۵۶۷۸۹|۱۲۳۴۵۶۷۸۹۰/);
  }
});

test("transcription, browser automation and software QA stay disconnected until dedicated executors exist", async () => {
  const cases = [
    { contentType: "transcription", sourceAsset: "uploaded-audio.mp3" },
    { contentType: "browser_task", taskInstructions: "Fill a public profile form." },
    { contentType: "software_qa", target: "https://example.invalid", testCases: "Check the landing page." }
  ];
  for (const task of cases) {
    const result = await routeTaskExecution({
      taskType: "task_execution",
      title: "Executor readiness check: " + task.contentType,
      ...task,
      rights: "owned",
      budget: "0",
      allowExternalProcessing: true
    }, {
      modelClient: {
        enabled: true,
        status: "ready",
        connectionVerified: true,
        async complete() {
          throw new Error("A disconnected capability must not invoke a text model.");
        }
      }
    });
    assert.equal(result.capability.executionStatus, "executor_not_connected", task.contentType);
    assert.equal(result.capability.canExecute, false, task.contentType);
    assert.equal(result.execution.performed, false, task.contentType);
    assert.equal(result.execution.providerInvocationCount, 0, task.contentType);
  }
});


test("document drafts include the text attachment as source content", async () => {
  const observed = [];
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(args) {
      observed.push(args.user);
      return { ok: true, content: "A document draft based on the supplied source.", model: "test-model" };
    }
  };
  const sourceText = "DOCUMENT SOURCE ATTACHMENT: preserve the original section headings.";
  const result = await routeTaskExecution({
    taskType: "task_execution",
    title: "Prepare a document",
    contentType: "document",
    message: "Turn the attached source into a clean Markdown document.",
    sourceText,
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(result.execution.performed, true);
  assert.equal(result.capability.id, "document");
  assert.equal(observed.length, 5);
  assert.ok(observed.some(prompt => prompt.includes(sourceText)));
});


test("wallet addresses are removed before numeric phone redaction can leave address fragments", async () => {
  const prompts = [];
  const modelClient = {
    enabled: true,
    status: "ready",
    connectionVerified: true,
    async complete(request) {
      prompts.push(request.user);
      return { ok: true, content: "متن آماده شد", model: "test-model" };
    }
  };
  const walletAddresses = [
    "0xdeadbeef12345678deadbeef12345678deadbeef",
    "bc1qz9walletsecret1234567890walletsecret1234567890walletsecret",
    "TWalletSecret1234567890WalletSecre"
  ];
  await routeTaskExecution({
    taskType: "task_execution",
    title: "Translate wallet notes",
    contentType: "translation",
    sourceText: walletAddresses.join("\n"),
    targetLanguage: "Persian",
    rights: "owned",
    allowExternalProcessing: true
  }, { modelClient });
  assert.equal(prompts.length, 5);
  for (const prompt of prompts) {
    assert.doesNotMatch(prompt, /deadbeef|walletsecret|WalletSecret/i);
  }
});
