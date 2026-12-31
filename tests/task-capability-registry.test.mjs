import test from "node:test";
import assert from "node:assert/strict";
import { getTaskCapability, listTaskCapabilities } from "../lib/task-capability-registry.mjs";
import { getTaskCapability as getWorkerTaskCapability } from "../supabase/functions/assistant-jobs-worker/task-capability-registry.mjs";

test("catalog covers creative, knowledge, operational and technical task families", () => {
  const ids = listTaskCapabilities().map((item) => item.id);
  for (const id of ["image", "video", "audio", "text", "translation", "transcription", "research", "survey", "survey_response", "data_labeling", "document", "design", "software_qa", "browser_task", "coding"]) {
    assert.ok(ids.includes(id), `missing capability: ${id}`);
  }
});

test("Persian and English aliases resolve to canonical task types", () => {
  assert.equal(getTaskCapability("عکس").id, "image");
  assert.equal(getTaskCapability("موسیقی").id, "audio");
  assert.equal(getTaskCapability("نظرسنجی").id, "survey");
  assert.equal(getTaskCapability("پاسخ نظرسنجی").id, "survey_response");
  assert.equal(getTaskCapability("paid_survey").id, "survey_response");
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
    assert.ok(["provider_not_connected", "executor_not_connected", "disabled_by_policy"].includes(item.executionStatus));
    assert.equal(item.humanApprovalRequired, true);
  }
});

test("reports model-backed draft readiness without bypassing per-job approval", () => {
  const providers = { modelClient: { status: "ready" } };
  for (const id of ["video", "audio", "text", "translation", "research", "survey", "data_labeling", "document", "coding"]) {
    const item = getTaskCapability(id, providers);
    assert.equal(item.providerConfigured, true, id);
    assert.equal(item.providerConnectionVerified, false, id);
    assert.equal(item.providerConnected, false, id);
    assert.equal(item.executionStatus, "provider_configured_unverified", id);
    assert.equal(item.canExecute, false, id);
    assert.equal(item.outputMode, ["video", "audio"].includes(id) ? "production_plan_draft" : "text_draft", id);
    assert.equal(item.humanApprovalRequired, true, id);
  }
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
    assert.deepEqual(item.outputs, ["production_plan_draft"], id);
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
    assert.equal(item.executionStatus, id === "browser_task" ? "disabled_by_policy" : "executor_not_connected", id);
  }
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
    { imageExecutor: { status: "ready" } },
    { imageExecutor: { status: "ready", connectionVerified: true } },
    { imageExecutor: { status: "ready" }, persistMedia: async () => ({ ok: true }) },
    { imageExecutor: { status: "ready", connectionVerified: true }, persistMedia: async () => ({ ok: true }) }
  ];
  for (const providers of providerCases) {
    for (const id of ["image", "video", "audio", "text", "translation", "research", "survey", "data_labeling", "document", "design", "software_qa", "browser_task", "coding"]) {
      const client = getTaskCapability(id, providers);
      const worker = getWorkerTaskCapability(id, providers);
      for (const field of ["executionStatus", "providerConfigured", "providerConnectionVerified", "providerConnected", "canExecute", "outputMode"]) {
        assert.equal(client[field], worker[field], `${id} ${field}`);
      }
    }
  }
});


test("capability outputs describe draft artifacts instead of claiming completed external deliverables", () => {
  const expected = {
    video: ["production_plan_draft"],
    audio: ["production_plan_draft"],
    text: ["text_draft"],
    translation: ["text_draft"],
    research: ["research_report_draft"],
    survey: ["questionnaire_design_draft"],
    survey_response: ["survey_response_draft"],
    data_labeling: ["labeled_data_draft"],
    document: ["document_text_draft"],
    design: ["image"],
    coding: ["code_draft"]
  };
  for (const [id, outputs] of Object.entries(expected)) {
    assert.deepEqual(getTaskCapability(id).outputs, outputs, id);
    assert.deepEqual(getWorkerTaskCapability(id).outputs, outputs, id);
  }
  assert.notDeepEqual(getTaskCapability("survey").outputs, ["survey_response"]);
  assert.deepEqual(getTaskCapability("survey_response").outputs, ["survey_response_draft"]);
  assert.equal(getTaskCapability("survey_response").humanApprovalRequired, true);
  assert.notDeepEqual(getTaskCapability("coding").outputs, ["code_changes"]);
});

test("unavailable task families expose no deliverable outputs until executors exist", () => {
  for (const id of ["transcription", "software_qa", "browser_task"]) {
    assert.deepEqual(getTaskCapability(id).outputs, [], id);
    assert.deepEqual(getWorkerTaskCapability(id).outputs, [], id);
    const expectedStatus = id === "browser_task" ? "disabled_by_policy" : "executor_not_connected";
    assert.equal(getTaskCapability(id).executionStatus, expectedStatus, id);
    assert.equal(getWorkerTaskCapability(id).executionStatus, expectedStatus, id);
  }
});


test("graphic design is routed to the verified private image executor with separate approvals", () => {
  const design = getTaskCapability("design", {
    imageExecutor: { status: "ready", connectionVerified: true },
    persistMedia: async () => ({ ok: true })
  });
  assert.equal(design.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(design.providerConnectionVerified, true);
  assert.equal(design.storageConnected, true);
  assert.equal(design.outputMode, "private_image_draft");
  assert.equal(design.canExecute, false);
  assert.deepEqual(design.outputs, ["image"]);
});

test("Browser capability remains disabled even when the provider is configured and approved", () => {
  for (const registry of [getTaskCapability, getWorkerTaskCapability]) {
    const item = registry("browser_task", {
      tinyFishBrowserClient: { status: "ready", configured: true },
      browserAutomationApproved: true,
      meteredBrowserUsageApproved: true,
      budgetApproved: true
    });
    assert.equal(item.executionStatus, "disabled_by_policy");
    assert.equal(item.providerConfigured, false);
    assert.equal(item.providerConnected, false);
    assert.equal(item.canExecute, false);
    assert.equal(item.outputMode, "not_available");
  }
});


test("configured self-hosted relay is not reported live until an explicit connection check succeeds", () => {
  const disconnected = getWorkerTaskCapability("browser_task");
  assert.equal(disconnected.executionStatus, "disabled_by_policy");
  assert.equal(disconnected.providerConnected, false);
  assert.equal(disconnected.canExecute, false);

  const configured = getWorkerTaskCapability("browser_task", {
    selfHostedBrowserClient: { configured: true, status: "ready" }
  });
  assert.equal(configured.executionStatus, "provider_configured_unverified");
  assert.equal(configured.providerConfigured, true);
  assert.equal(configured.providerConnectionVerified, false);
  assert.equal(configured.providerConnected, false);
  assert.equal(configured.canExecute, false);
  assert.equal(configured.outputMode, "not_available");

  const verified = getWorkerTaskCapability("browser_task", {
    selfHostedBrowserClient: { configured: true, connectionVerified: true }
  });
  assert.equal(verified.executionStatus, "provider_ready_requires_job_approval");
  assert.equal(verified.providerConnectionVerified, true);
  assert.equal(verified.providerConnected, true);
  assert.equal(verified.canExecute, false);
  assert.equal(verified.outputMode, "read_only_browser_inspection");
});
