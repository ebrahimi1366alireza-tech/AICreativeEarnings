import test from "node:test";
import assert from "node:assert/strict";
import { executeCreativeJob } from "../lib/creative-engine/executor.mjs";
import {
  enqueueCreativeJob, getCreativeQueuedJob
} from "../lib/creative-engine/job-queue.mjs";
import { runCreativeEngineWorkerOnce } from "../lib/creative-engine/index.mjs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const KEY = "c".repeat(64);
const textRuntime = {
  config: { ready: true, baseUrl: "http://127.0.0.1:11434", model: "test-local-model", timeoutMs: 5000 },
  fetchImpl: async (_url, init) => {
    assert.equal(init.redirect, "error");
    const request = JSON.parse(init.body);
    assert.equal(request.model, "test-local-model");
    return new Response(JSON.stringify({ message: { content: "A private local draft." } }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  }
};

test("local job executor runs text generation through the configured loopback runtime", async () => {
  const result = await executeCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { brief: "Write a short intro." }
  }, { textRuntime });
  assert.equal(result.outputType, "text");
  assert.equal(result.draft, "A private local draft.");
  assert.equal(result.humanReviewRequired, true);
});

test("quality jobs return deterministic review reports", async () => {
  const result = await executeCreativeJob({
    ownerId: "owner-a", capability: "quality", payload: { output: "A clean original draft." }
  });
  assert.equal(result.outputType, "quality_report");
  assert.equal(result.status, "review_required");
  assert.equal(result.humanReviewRequired, true);
});

test("engine worker connects encrypted queue claims to local text executor", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-engine-executor-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { root, encryptionKey: KEY, textRuntime };
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { brief: "Write a short intro." }
  }, options);
  assert.equal(created.ok, true);
  const completed = await runCreativeEngineWorkerOnce({ ownerId: "owner-a" }, options);
  assert.equal(completed.ok, true);
  assert.equal(completed.job.state, "review_required");
  assert.equal(completed.job.result.draft, "A private local draft.");
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "review_required");
});

test("local executor fails closed when runtime is unavailable or capability is unsupported", async () => {
  await assert.rejects(
    executeCreativeJob({
      ownerId: "owner-a", capability: "text", payload: { brief: "Draft" }
    }, { textRuntime: { config: { ready: false, reason: "local_model_not_configured" } } }),
    (error) => error.code === "local_model_not_configured"
  );
  await assert.rejects(
    executeCreativeJob({ ownerId: "owner-a", capability: "unknown", payload: {} }),
    (error) => error.code === "creative_capability_unsupported"
  );
});
