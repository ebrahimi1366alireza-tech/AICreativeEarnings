import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolveOwnedDeliverable } from "../lib/assistant-deliverable.mjs";

const response = (body, ok = true) => ({ ok, async json() { return body; } });
const binaryResponse = (bytes, ok = true) => ({ ok, async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); } });
const ownerId = "11111111-1111-4111-8111-111111111111";
const jobId = "22222222-2222-4222-8222-222222222222";
const leaseToken = "33333333-3333-4333-8333-333333333333";
const base = "https://project.supabase.co";
const headers = { apikey: "public", Authorization: "Bearer user-token" };

function textJob(content = "A reviewed text deliverable") {
  const sha256 = createHash("sha256").update(content).digest("hex");
  return {
    id: jobId,
    status: "review_required",
    result: { ok: true, stages: [
      { id: "creative_production", output: {
        kind: "text_draft", content,
        artifact: {
          sha256,
          mediaType: "text/markdown; charset=utf-8",
          storedInProjectAssets: true,
          storageBucket: "assistant-task-artifacts",
          storagePath: `${ownerId}/${jobId}/${leaseToken}/${sha256}.md`
        }
      } }
      ,{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic quality review passed." } }
    ] }
  };
}

test("text deliverables resolve only after owner/job-scoped private storage bytes match the artifact hash", async () => {
  const job = textJob();
  const content = job.result.stages[0].output.content;
  const bytes = new TextEncoder().encode(content);
  const urls = [];
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId, job,
    fetchImpl: async (url, options) => {
      urls.push({ url: String(url), options });
      return binaryResponse(bytes);
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.kind, "text");
  assert.equal(result.artifactSha256, job.result.stages[0].output.artifact.sha256);
  assert.equal(result.output.content, content);
  assert.match(urls[0].url, new RegExp(`/storage/v1/object/authenticated/assistant-task-artifacts/${ownerId}/${jobId}/`));
  assert.equal(urls[0].options.headers.Authorization, "Bearer user-token");
  assert.equal(urls[0].options.cache, "no-store");
});

test("text deliverables are unavailable until the job is successfully awaiting human review", async () => {
  const queued = textJob();
  queued.status = "queued";
  const queuedResult = await resolveOwnedDeliverable({
    base, headers, ownerId, job: queued,
    fetchImpl: async () => { throw new Error("must not fetch"); }
  });
  assert.equal(queuedResult.ok, false);
  assert.equal(queuedResult.status, 409);

  const failed = textJob();
  failed.result.ok = false;
  const failedResult = await resolveOwnedDeliverable({
    base, headers, ownerId, job: failed,
    fetchImpl: async () => { throw new Error("must not fetch"); }
  });
  assert.equal(failedResult.ok, false);
  assert.equal(failedResult.status, 409);
});

test("text deliverables fail closed when private storage metadata or owner/job path is missing or mismatched", async () => {
  const missingStorage = textJob();
  delete missingStorage.result.stages[0].output.artifact.storagePath;
  const missing = await resolveOwnedDeliverable({ base, headers, ownerId, job: missingStorage, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 409);

  const wrongPath = textJob();
  wrongPath.result.stages[0].output.artifact.storagePath = `other-owner/${jobId}/${leaseToken}/${wrongPath.result.stages[0].output.artifact.sha256}.md`;
  const wrong = await resolveOwnedDeliverable({ base, headers, ownerId, job: wrongPath, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.status, 409);
});

test("text deliverables fail closed when the private object is missing, corrupt or not valid UTF-8", async () => {
  const job = textJob();
  const missing = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => binaryResponse(new Uint8Array(), false) });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 502);

  const corrupt = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => binaryResponse(new TextEncoder().encode("tampered")) });
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.status, 409);

  const invalidUtf8 = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => binaryResponse(new Uint8Array([0xff, 0xfe])) });
  assert.equal(invalidUtf8.ok, false);
  assert.equal(invalidUtf8.status, 409);
});

test("private design deliverables require owner-scoped order, asset metadata and actual stored bytes", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const urls = [];
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId,
    job: {
      status: "review_required",
      result: { ok: true, stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic design QC passed." } }], execution: { outputKind: "design", generatedMedia: {
        kind: "design", assetId: "33333333-3333-4333-8333-333333333333", orderId: "44444444-4444-4444-8444-444444444444", sha256, externallyDelivered: false, humanVisualReviewRequired: true
      } } }
    },
    fetchImpl: async (url, options) => {
      urls.push({ url: String(url), options });
      if (String(url).includes("/production_orders?")) return response([{ id: "44444444-4444-4444-8444-444444444444" }]);
      if (String(url).includes("/assets?")) return response([{
        id: "33333333-3333-4333-8333-333333333333", mime_type: "image/png", storage_path: ownerId + "/44444444-4444-4444-8444-444444444444/generated.png",
        file_size_bytes: bytes.byteLength,
        metadata: { sha256, signature_checked: true, human_visual_review_required: true }
      }]);
      if (String(url).includes("/storage/v1/object/authenticated/client-deliverables/")) return binaryResponse(bytes);
      throw new Error("unexpected storage request");
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.kind, "design");
  assert.equal(result.artifactSha256, sha256);
  assert.match(urls[0].url, /owner_id=eq.11111111-1111-4111-8111-111111111111/);
  assert.match(urls[1].url, /owner_id=eq.11111111-1111-4111-8111-111111111111/);
  assert.match(urls[1].url, /order_id=eq.44444444-4444-4444-8444-444444444444/);
  assert.match(urls[2].url, /client-deliverables\/11111111-1111-4111-8111-111111111111\/44444444-4444-4444-8444-444444444444\/generated.png/);
});

test("private media deliverables reject object bytes that no longer match the stored SHA-256", async () => {
  const expected = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const sha256 = createHash("sha256").update(expected).digest("hex");
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId,
    job: {
      status: "review_required",
      result: { ok: true, stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic image QC passed." } }], execution: { outputKind: "image", generatedMedia: {
        kind: "image", assetId: "55555555-5555-4555-8555-555555555555", orderId: "66666666-6666-4666-8666-666666666666", sha256, externallyDelivered: false, humanVisualReviewRequired: true
      } } }
    },
    fetchImpl: async url => {
      if (String(url).includes("/production_orders?")) return response([{ id: "66666666-6666-4666-8666-666666666666" }]);
      if (String(url).includes("/assets?")) return response([{
        id: "55555555-5555-4555-8555-555555555555", mime_type: "image/png", storage_path: ownerId + "/66666666-6666-4666-8666-666666666666/generated.png",
        file_size_bytes: expected.byteLength,
        metadata: { sha256, signature_checked: true, human_visual_review_required: true }
      }]);
      return binaryResponse(new TextEncoder().encode("tampered"));
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});

test("private media deliverables fail closed on hash, ownership or signature mismatch", async () => {
  const sha256 = "b".repeat(64);
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId,
    job: {
      status: "review_required",
      result: { ok: true, stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic image QC passed." } }], execution: { outputKind: "image", generatedMedia: {
        kind: "image", assetId: "77777777-7777-4777-8777-777777777777", orderId: "88888888-8888-4888-8888-888888888888", sha256, externallyDelivered: false, humanVisualReviewRequired: true
      } } }
    },
    fetchImpl: async url => String(url).includes("/production_orders?")
      ? response([{ id: "88888888-8888-4888-8888-888888888888" }])
      : response([{ id: "77777777-7777-4777-8777-777777777777", mime_type: "image/png", storage_path: ownerId + "/88888888-8888-4888-8888-888888888888/generated.png", file_size_bytes: 12, metadata: { sha256: "c".repeat(64), signature_checked: true, human_visual_review_required: true } }])
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});


test("text deliverables reject malformed lease-specific object paths", async () => {
  const job = textJob();
  const artifact = job.result.stages[0].output.artifact;
  artifact.storagePath = `${ownerId}/${jobId}/not-a-lease/${artifact.sha256}.md`;
  const result = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});

test("video/audio capabilities remain non-deliverable when outputMode is unknown", async () => {
  const job = textJob();
  job.result.capability = { id: "video", outputMode: "legacy_unknown_mode" };
  const content = job.result.stages[0].output.content;
  const bytes = new TextEncoder().encode(content);
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId, job,
    fetchImpl: async () => binaryResponse(bytes)
  });
  assert.equal(result.ok, true);
  assert.equal(result.kind, "production_plan");
  assert.equal(result.deliveryEligible, false);

  const inconsistent = textJob();
  inconsistent.result.capability = { id: "text", outputMode: "text_draft" };
  inconsistent.payload = { contentType: "video" };
  const inconsistentContent = inconsistent.result.stages[0].output.content;
  const inconsistentResult = await resolveOwnedDeliverable({
    base, headers, ownerId, job: inconsistent,
    fetchImpl: async () => binaryResponse(new TextEncoder().encode(inconsistentContent))
  });
  assert.equal(inconsistentResult.ok, true);
  assert.equal(inconsistentResult.kind, "production_plan");
  assert.equal(inconsistentResult.deliveryEligible, false);
});


test("private TinyFish browser reports resolve only from owner-scoped storage and are never delivery-eligible", async () => {
  const content = "# TinyFish public-page inspection\n\nTitle: Example";
  const sha256 = createHash("sha256").update(content).digest("hex");
  const job = {
    id: jobId,
    status: "review_required",
    result: {
      ok: true,
      execution: { outputKind: "browser_report", browser: { readOnly: true, externallyDelivered: false } },
      modelExecution: { browserConsentGranted: true },
      stages: [{ id: "creative_production", output: {
        kind: "browser_inspection",
        artifact: {
          sha256,
          mediaType: "text/markdown; charset=utf-8",
          capability: "browser_task",
          externallyDelivered: false,
          humanReviewRequired: true,
          modelReviewIsNotHumanApproval: true,
          storedInProjectAssets: true,
          storageBucket: "assistant-task-artifacts",
          storagePath: `${ownerId}/${jobId}/${leaseToken}/${sha256}.md`
        }
      } }]
    }
  };
  const bytes = new TextEncoder().encode(content);
  const urls = [];
  const result = await resolveOwnedDeliverable({
    base, headers, ownerId, job,
    fetchImpl: async (url, options) => {
      urls.push({ url: String(url), options });
      return binaryResponse(bytes);
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.kind, "browser_report");
  assert.equal(result.deliveryEligible, false);
  assert.equal(result.output.content, content);
  assert.match(urls[0].url, new RegExp(`assistant-task-artifacts/${ownerId}/${jobId}/`));
  assert.equal(urls[0].options.headers.Authorization, "Bearer user-token");
});

test("private TinyFish browser reports fail closed when the stored path or read-only proof is invalid", async () => {
  const content = "Private report";
  const sha256 = createHash("sha256").update(content).digest("hex");
  const job = {
    id: jobId,
    status: "review_required",
    result: {
      ok: true,
      execution: { outputKind: "browser_report", browser: { readOnly: true, externallyDelivered: false } },
      modelExecution: { browserConsentGranted: true },
      stages: [{ id: "creative_production", output: {
        kind: "browser_inspection",
        artifact: {
          sha256, mediaType: "text/markdown; charset=utf-8", capability: "browser_task",
          externallyDelivered: false, humanReviewRequired: true, modelReviewIsNotHumanApproval: true, storedInProjectAssets: true, storageBucket: "assistant-task-artifacts",
          storagePath: `another-owner/${jobId}/${leaseToken}/${sha256}.md`
        }
      } }]
    }
  };
  const result = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);

  job.result.execution.browser.readOnly = false;
  const unsafe = await resolveOwnedDeliverable({ base, headers, ownerId, job, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(unsafe.ok, false);
  assert.equal(unsafe.status, 409);
});
