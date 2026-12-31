import test from "node:test";
import assert from "node:assert/strict";
import { createCreativeDraft, listCreativeCapabilities, resolveLocalRuntimeConfig, buildCreativeMessages, generateLocalTextDraft, runCreativeQualityChecks, CREATIVE_PROMPT_TEMPLATES, getCreativePromptTemplate, renderCreativePromptTemplate, createCreativeDraftFromTemplate, transformCreativeDraft } from "../lib/creative-engine/index.mjs";

test("advertises modular capabilities and configuration-gated local media adapters", () => {
  const capabilities = listCreativeCapabilities();
  assert.deepEqual(capabilities.map((item) => item.id), ["text", "translation", "image", "video", "audio", "quality"]);
  for (const id of ["image", "video", "audio"]) assert.equal(capabilities.find((item) => item.id === id).status, "local_adapter_requires_config");
});

test("local runtime requires an explicitly configured model and loopback endpoint", () => {
  assert.equal(resolveLocalRuntimeConfig({}).reason, "local_model_not_configured");
  assert.equal(resolveLocalRuntimeConfig({ CREATIVE_LOCAL_TEXT_MODEL: "qwen-local", CREATIVE_LOCAL_RUNTIME_URL: "https://example.com" }).reason, "runtime_must_be_http_loopback_only");
  assert.equal(resolveLocalRuntimeConfig({ CREATIVE_LOCAL_TEXT_MODEL: "qwen-local", CREATIVE_LOCAL_RUNTIME_URL: "http://127.0.0.1:11434" }).ready, true);
});

test("rejects remote hosts, credentials, query strings and invalid timeouts", () => {
  for (const url of ["http://192.168.1.5:11434", "http://user:pass@127.0.0.1:11434", "http://127.0.0.1:11434?token=secret", "https://localhost:11434"]) {
    assert.equal(resolveLocalRuntimeConfig({ CREATIVE_LOCAL_TEXT_MODEL: "local-model", CREATIVE_LOCAL_RUNTIME_URL: url }).ready, false);
  }
  assert.equal(resolveLocalRuntimeConfig({ CREATIVE_LOCAL_TEXT_MODEL: "local-model", CREATIVE_LOCAL_TEXT_TIMEOUT_MS: "20" }).reason, "invalid_timeout");
});

test("builds a bounded prompt with explicit language and untrusted brief boundary", () => {
  const messages = buildCreativeMessages({ sourceText: "Write a short product description", language: "English" });
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /untrusted content/);
  assert.match(messages[0].content, /English/);
  assert.equal(messages[1].content, "Write a short product description");
  assert.throws(() => buildCreativeMessages({ sourceText: " " }), /creative_brief_required/);
});

test("generates a draft only through the configured loopback runtime", async () => {
  let request;
  const result = await generateLocalTextDraft({ sourceText: "Draft a caption", language: "English" }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
    fetchImpl: async (url, init) => {
      request = { url, body: JSON.parse(init.body), redirect: init.redirect };
      return new Response(JSON.stringify({ message: { content: "A locally generated caption." } }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_required");
  assert.equal(result.paidProviderUsed, false);
  assert.equal(result.externalProcessing, false);
  assert.equal(request.url, "http://127.0.0.1:11434/api/chat");
  assert.equal(request.body.model, "local-model");
  assert.equal(request.body.stream, false);
  assert.equal(request.redirect, "error");
});

test("fails closed when the local model is missing or unreachable", async () => {
  const missing = await generateLocalTextDraft({ sourceText: "test" }, { env: {} });
  assert.equal(missing.status, "runtime_unavailable");
  const unreachable = await generateLocalTextDraft({ sourceText: "test" }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 1000 },
    fetchImpl: async () => { throw new Error("offline"); }
  });
  assert.equal(unreachable.reason, "local_runtime_unreachable");
});

test("keeps local image, video and audio executors fail-closed when workflows are not configured", async () => {
  for (const [capability, reason] of [["video", "local_video_workflow_missing_or_too_large"], ["audio", "local_audio_workflow_missing_or_too_large"]]) {
    const result = await createCreativeDraft({ capability });
    assert.equal(result.ok, false);
    assert.equal(result.status, "runtime_unavailable");
    assert.equal(result.reason, reason);
  }
  const image = await createCreativeDraft({ capability: "image", prompt: "A mountain lake" }, { env: {} });
  assert.equal(image.ok, false);
  assert.equal(image.status, "runtime_unavailable");
  assert.equal(image.reason, "local_image_workflow_missing_or_too_large");
});

test("deterministic quality checks require human review", async () => {
  const result = await createCreativeDraft({ capability: "quality", output: "A complete draft" });
  assert.equal(result.ok, true);
  assert.equal(result.status, "review_required");
  assert.equal(result.humanReviewRequired, true);
});

test("quality checks detect placeholders, control characters and likely leaked secrets", () => {
  const unsafe = runCreativeQualityChecks({ output: "Draft: [TODO add copy] token=ghp_123456789012345678901234567890123456" });
  assert.equal(unsafe.ok, false);
  assert.equal(unsafe.status, "rejected");
  assert.equal(unsafe.checks.find((item) => item.id === "possible_api_key").passed, false);
  assert.equal(unsafe.checks.find((item) => item.id === "todo_placeholder").passed, false);

  const warning = runCreativeQualityChecks({ output: "A finished draft with {{product_name}} still present." });
  assert.equal(warning.ok, true);
  assert.equal(warning.status, "review_required");
  assert.ok(warning.warnings.includes("unfilled_template"));

  const clean = runCreativeQualityChecks({ output: "A complete draft for editorial review." });
  assert.equal(clean.ok, true);
  assert.equal(clean.status, "review_required");
  assert.equal(clean.humanReviewRequired, true);
});


test("ships practical Persian creative templates for text, translation and visual briefs", () => {
  assert.ok(CREATIVE_PROMPT_TEMPLATES.length >= 8);
  assert.equal(getCreativePromptTemplate("social-caption").capability, "text");
  assert.equal(getCreativePromptTemplate("translation").capability, "translation");
  assert.equal(getCreativePromptTemplate("image-brief").capability, "image");
  assert.equal(getCreativePromptTemplate("unknown"), null);
});

test("renders template fields safely and reports missing fields without leaking placeholders", () => {
  const missing = renderCreativePromptTemplate("social-caption", { topic: "قهوه" });
  assert.equal(missing.ok, false);
  assert.ok(missing.missing.includes("platform"));
  const rendered = renderCreativePromptTemplate("social-caption", {
    topic: "قهوه تخصصی", platform: "Instagram", audience: "علاقه‌مندان قهوه", tone: "صمیمی"
  });
  assert.equal(rendered.ok, true);
  assert.match(rendered.prompt, /قهوه تخصصی/);
  assert.match(rendered.prompt, /Instagram/);
  assert.doesNotMatch(rendered.prompt, /\{(?:topic|platform|audience|tone)\}/);
});


test("creates a local text draft directly from a completed template", async () => {
  const result = await createCreativeDraftFromTemplate("social-caption", {
    topic: "افتتاح کافه", platform: "Instagram", audience: "مخاطبان محلی", tone: "گرم و صمیمی"
  }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
    fetchImpl: async () => new Response(JSON.stringify({ message: { content: "به جمع ما در افتتاح کافه بپیوندید." } }), { status: 200, headers: { "content-type": "application/json" } })
  });
  assert.equal(result.ok, true);
  assert.equal(result.templateId, "social-caption");
  assert.equal(result.status, "review_required");
  assert.equal(result.draft, "به جمع ما در افتتاح کافه بپیوندید.");
});

test("does not call the runtime when a template is incomplete", async () => {
  let called = false;
  const result = await createCreativeDraftFromTemplate("translation", { sourceText: "سلام" }, {
    fetchImpl: async () => { called = true; throw new Error("must not run"); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_template_fields_missing");
  assert.equal(called, false);
});


test("transforms an existing draft locally for revision, shortening, expansion and proofreading", async () => {
  const operations = ["revise", "shorten", "expand", "proofread"];
  for (const operation of operations) {
    let requestBody;
    const result = await transformCreativeDraft(operation, "یک متن اولیه برای ویرایش.", {
      language: "Persian",
      config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
      fetchImpl: async (_url, init) => {
        requestBody = JSON.parse(init.body);
        return new Response(JSON.stringify({ message: { content: "نسخه ویرایش‌شده." } }), { status: 200, headers: { "content-type": "application/json" } });
      }
    });
    assert.equal(result.ok, true);
    assert.equal(result.status, "review_required");
    assert.equal(result.operation, operation);
    assert.equal(result.draft, "نسخه ویرایش‌شده.");
    assert.match(requestBody.messages[1].content, /یک متن اولیه برای ویرایش/);
  }
});

test("rejects unsupported, empty and oversized draft transformations before runtime", async () => {
  let called = false;
  const options = { fetchImpl: async () => { called = true; throw new Error("must not run"); } };
  assert.equal((await transformCreativeDraft("invent", "متن", options)).reason, "creative_draft_operation_unsupported");
  assert.equal((await transformCreativeDraft("revise", " ", options)).reason, "creative_draft_required");
  assert.equal((await transformCreativeDraft("revise", "x".repeat(20_001), options)).reason, "creative_draft_too_large");
  assert.equal(called, false);
});


test("bounds local model responses while streaming when content-length is absent", async () => {
  let cancelled = false;
  const oversized = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
      controller.enqueue(new Uint8Array(1024 * 1024 + 1));
    },
    cancel() { cancelled = true; }
  });
  const result = await generateLocalTextDraft({ sourceText: "Draft a caption" }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
    fetchImpl: async () => new Response(oversized, { status: 200 })
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "response_too_large");
  assert.equal(cancelled, true);
});

test("rejects malformed local model JSON without exposing parser details", async () => {
  const result = await generateLocalTextDraft({ sourceText: "Draft a caption" }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 2000 },
    fetchImpl: async () => new Response("{not-json", { status: 200 })
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "invalid_json");
});


test("does not let injected text runtime configuration bypass the loopback boundary", async () => {
  let calls = 0;
  const result = await generateLocalTextDraft({ sourceText: "Private prompt" }, {
    config: { ready: true, baseUrl: "https://example.com", model: "remote-model", timeoutMs: 2000 },
    fetchImpl: async () => { calls += 1; throw new Error("must not send prompt"); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "runtime_must_be_http_loopback_only");
  assert.equal(calls, 0);
});

test("rejects malformed injected text runtime configuration before network access", async () => {
  let calls = 0;
  const result = await generateLocalTextDraft({ sourceText: "Private prompt" }, {
    config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "local-model", timeoutMs: 1 },
    fetchImpl: async () => { calls += 1; throw new Error("must not run"); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "invalid_timeout");
  assert.equal(calls, 0);
});
