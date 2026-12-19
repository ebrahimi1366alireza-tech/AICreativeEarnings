import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getTaskCapability, listTaskCapabilities } from "../lib/task-capability-registry.mjs";
import { getTaskCapability as getWorkerTaskCapability } from "../supabase/functions/assistant-jobs-worker/task-capability-registry.mjs";

test("catalog covers creative, knowledge, operational and technical task families", () => {
  const ids = listTaskCapabilities().map((item) => item.id);
  for (const id of ["image", "video", "audio", "text", "translation", "transcription", "research", "survey", "data_labeling", "document", "design", "software_qa", "browser_task", "coding"]) {
    assert.ok(ids.includes(id), `missing capability: ${id}`);
  }
});

test("Persian and English aliases resolve to canonical task types", () => {
  assert.equal(getTaskCapability("عکس").id, "image");
  assert.equal(getTaskCapability("موسیقی").id, "audio");
  assert.equal(getTaskCapability("نظرسنجی").id, "survey");
  assert.equal(getTaskCapability("browser").id, "browser_task");
  assert.equal(getTaskCapability("ترجمه").id, "translation");
});

test("unknown task types are not silently routed to another executor", () => {
  const result = getTaskCapability("mystery-task");
  assert.equal(result.found, false);
  assert.equal(result.canExecute, false);
  assert.equal(result.executionStatus, "unsupported_task_type");
});

test("catalog never claims a job can execute before per-job approvals", () => {
  for (const item of listTaskCapabilities()) {
    assert.equal(item.canExecute, false);
    assert.ok(["provider_not_connected", "executor_not_connected"].includes(item.executionStatus));
    assert.equal(item.humanApprovalRequired, true);
  }
});

test("reports model-backed draft readiness without bypassing per-job approval", () => {
  const providers = { modelClient: { status: "ready" } };
  for (const id of ["video", "audio", "text", "translation", "survey", "data_labeling", "document", "coding"]) {
    const item = getTaskCapability(id, providers);
    assert.equal(item.providerConfigured, true, id);
    assert.equal(item.providerConnectionVerified, false, id);
    assert.equal(item.providerConnected, false, id);
    assert.equal(item.executionStatus, "provider_configured_unverified", id);
    assert.equal(item.canExecute, false, id);
    assert.equal(item.outputMode, ["video", "audio"].includes(id) ? "production_plan_draft" : "text_draft", id);
    assert.equal(item.humanApprovalRequired, true, id);
  }
  const research = getWorkerTaskCapability("research", providers);
  assert.equal(research.providerConfigured, true);
  assert.equal(research.researchSourcesConfigured, false);
  assert.equal(research.executionStatus, "provider_configured_unverified");
  assert.equal(research.providerConnected, false);
  assert.equal(research.canExecute, false);
});

test("research readiness requires a connected public source provider as well as the model", () => {
  const researchSourceProvider = { status: "ready", async search() { return { ok: true, sources: [] }; } };
  const configured = getWorkerTaskCapability("research", { modelClient: { status: "ready", connectionVerified: true } });
  assert.equal(configured.executionStatus, "research_sources_not_connected");
  assert.equal(getTaskCapability("research", { modelClient: { status: "ready", connectionVerified: true } }).executionStatus, "research_sources_not_connected");
  const ready = getWorkerTaskCapability("research", {
    modelClient: { status: "ready", connectionVerified: true },
    researchSourceProvider
  });
  assert.equal(ready.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(ready.researchSourcesConfigured, true);
  assert.equal(ready.providerConnected, true);
  assert.equal(ready.canExecute, false);
  assert.equal(ready.humanApprovalRequired, true);
});

test("image readiness requires both a configured generator and private storage, independently", () => {
  const configuredWithoutStorage = getWorkerTaskCapability("image", { imageExecutor: { status: "ready" } });
  assert.equal(configuredWithoutStorage.executionStatus, "storage_not_connected");
  assert.equal(configuredWithoutStorage.providerConfigured, true);
  assert.equal(configuredWithoutStorage.providerConnectionVerified, false);
  assert.equal(configuredWithoutStorage.canExecute, false);

  const generatorOnly = getWorkerTaskCapability("image", { imageExecutor: { status: "ready", connectionVerified: true } });
  assert.equal(generatorOnly.executionStatus, "storage_not_connected");
  assert.equal(generatorOnly.providerConnected, true);
  assert.equal(generatorOnly.canExecute, false);

  const ready = getWorkerTaskCapability("image", {
    imageExecutor: { status: "ready" },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(ready.executionStatus, "provider_configured_unverified");
  assert.equal(ready.providerConfigured, true);
  assert.equal(ready.providerConnectionVerified, false);
  assert.equal(ready.providerConnected, false);
  assert.equal(ready.canExecute, false);
  assert.equal(ready.outputMode, "private_media_draft");
});

test("video and audio model routes create production plans, not media files", () => {
  for (const id of ["video", "audio"]) {
    const item = getTaskCapability(id, { modelClient: { status: "ready", connectionVerified: true } });
    assert.equal(item.executionStatus, "provider_ready_requires_job_approval", id);
    assert.equal(item.outputMode, "production_plan_draft", id);
    assert.deepEqual(item.outputs, ["production_plan"], id);
    assert.equal(item.canExecute, false, id);
    assert.equal(item.humanApprovalRequired, true, id);
  }
});

test("worker registry leaves browser, video, audio and binary transcription disconnected", () => {
  for (const id of ["browser_task", "transcription", "software_qa"]) {
    const item = getWorkerTaskCapability(id, {
      modelClient: { status: "ready" },
      imageExecutor: { status: "ready" },
      persistMedia: async () => ({ ok: true })
    });
    assert.equal(item.providerConnected, false, id);
    assert.equal(item.canExecute, false, id);
    assert.equal(item.executionStatus, "executor_not_connected", id);
  }
});

test("graphic design reuses the image executor but remains approval-gated", () => {
  const unconfigured = getWorkerTaskCapability("design");
  assert.equal(unconfigured.executionStatus, "provider_not_connected");
  assert.equal(unconfigured.outputMode, "private_image_draft");
  assert.deepEqual(unconfigured.outputs, ["image"]);
  assert.match(unconfigured.label, /بدون فایل لایه‌باز یا ارائه/);

  const configured = getWorkerTaskCapability("design", {
    imageExecutor: { status: "ready" },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(configured.executionStatus, "provider_configured_unverified");
  assert.equal(configured.providerConfigured, true);
  assert.equal(configured.storageConnected, true);
  assert.equal(configured.canExecute, false);

  const verified = getWorkerTaskCapability("design", {
    imageExecutor: { status: "ready", connectionVerified: true },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(verified.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(verified.providerConnected, true);
  assert.equal(verified.canExecute, false);
  assert.equal(verified.humanApprovalRequired, true);
  assert.equal(verified.outputMode, "private_image_draft");
});

test("only an explicit successful connection verification can report a provider as verified", () => {
  const model = getTaskCapability("text", { modelClient: { status: "ready", connectionVerified: true } });
  assert.equal(model.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(model.providerConfigured, true);
  assert.equal(model.providerConnectionVerified, true);
  assert.equal(model.providerConnected, true);
  assert.equal(model.canExecute, false);

  const image = getWorkerTaskCapability("image", {
    imageExecutor: { status: "ready", connectionVerified: true },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(image.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(image.providerConnectionVerified, true);
  assert.equal(image.canExecute, false);
});

test("client image readiness distinguishes missing private storage from provider verification", () => {
  const configuredWithoutStorage = getTaskCapability("image", {
    imageExecutor: { status: "ready" }
  });
  assert.equal(configuredWithoutStorage.executionStatus, "storage_not_connected");
  assert.equal(configuredWithoutStorage.providerConfigured, true);
  assert.equal(configuredWithoutStorage.providerConnectionVerified, false);
  assert.equal(configuredWithoutStorage.canExecute, false);

  const configuredWithStorage = getTaskCapability("image", {
    imageExecutor: { status: "ready" },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(configuredWithStorage.executionStatus, "provider_configured_unverified");
  assert.equal(configuredWithStorage.storageConnected, true);
  assert.equal(configuredWithStorage.canExecute, false);
});

test("client and worker capability registries expose matching execution gates", () => {
  const providerCases = [
    {},
    { modelClient: { status: "ready" } },
    { modelClient: { status: "ready", connectionVerified: true } },
    { modelClient: { status: "ready", connectionVerified: true }, researchSourceProvider: { status: "ready", async search() { return { ok: true, sources: [] }; } } },
    { imageExecutor: { status: "ready" } },
    { imageExecutor: { status: "ready", connectionVerified: true } },
    { imageExecutor: { status: "ready" }, persistMedia: async () => ({ ok: true }) },
    { imageExecutor: { status: "ready", connectionVerified: true }, persistMedia: async () => ({ ok: true }) }
  ];
  for (const providers of providerCases) {
    for (const id of ["image", "video", "audio", "text", "translation", "research", "survey", "data_labeling", "document", "design", "software_qa", "browser_task", "coding"]) {
      const client = getTaskCapability(id, providers);
      const worker = getWorkerTaskCapability(id, providers);
      for (const field of ["executionStatus", "providerConfigured", "providerConnectionVerified", "providerConnected", "researchSourcesConfigured", "canExecute", "outputMode"]) {
        assert.equal(client[field], worker[field], `${id} ${field}`);
      }
    }
  }
});


test("research UI copy accurately describes limited Wikipedia and Crossref discovery", () => {
  const ui = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");
  assert.match(ui, /تحقیق مستند محدود \(Wikipedia\/Crossref\)/);
  assert.match(ui, /تحقیق فقط بر پایه بریف و منابع عمومی بازیابی‌شده از Wikipedia و Crossref انجام می‌شود/);
  assert.doesNotMatch(ui, /تحلیل متنی \(بدون جست‌وجوی زنده\)/);
  assert.doesNotMatch(ui, /جست‌وجوی زنده وب در این مسیر فعال نیست/);
});


test("text attachment UI copy matches the actual file and extracted-text limits", () => {
  const ui = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");
  assert.match(ui, /TXT، Markdown، CSV و JSON تا ۱ مگابایت/);
  assert.match(ui, /متن استخراج‌شده حداکثر ۷۰۰۰ نویسه/);
  assert.doesNotMatch(ui, /تا ۱۲ کیلوبایت/);
});
