import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { enqueueCreativeJob, getCreativeQueuedJob } from "../lib/creative-engine/job-queue.mjs";
import { runCreativeWorkerOnce, runCreativeWorkerLoop } from "../lib/creative-engine/worker-runner.mjs";

const KEY = "b".repeat(64);
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-worker-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, encryptionKey: KEY };
}

test("worker executes one claimed job and leaves result in human review", async (t) => {
  const options = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "draft this" }
  }, options);
  const result = await runCreativeWorkerOnce({
    ownerId: "owner-a", workerId: "worker-test",
    execute: async (job) => ({ draft: "local draft", receivedPrompt: job.payload.prompt })
  }, options);
  assert.equal(result.ok, true);
  assert.equal(result.job.jobId, created.job.jobId);
  assert.equal(result.job.state, "review_required");
  assert.equal(result.job.humanReviewRequired, true);
  assert.equal("payload" in result.job, false);
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "review_required");
  assert.equal(stored.job.result.draft, "local draft");
  const ownerHash = createHash("sha256").update("owner-a").digest("hex");
  const diskRecord = JSON.parse(await readFile(path.join(options.root, ownerHash, "review_required", created.job.jobId + ".json"), "utf8"));
  assert.equal(Object.hasOwn(diskRecord, "result"), false);
  assert.equal(diskRecord.resultEncrypted.version, 1);
  assert.equal(JSON.stringify(diskRecord).includes("local draft"), false);
});

test("worker aborts and refuses to publish output after its lease is taken over", async (t) => {
  const options = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "lease loss" }
  }, options);
  let signalAborted = false;
  const running = runCreativeWorkerOnce({
    ownerId: "owner-a", workerId: "worker-original",
    execute: async (_job, { signal }) => {
      await new Promise(resolve => setTimeout(resolve, 1300));
      signalAborted = signal.aborted;
      return { draft: "must not publish" };
    }
  }, { ...options, leaseMs: 1000 });

  await new Promise(resolve => setTimeout(resolve, 150));
  const ownerHash = createHash("sha256").update("owner-a").digest("hex");
  const runningPath = path.join(options.root, ownerHash, "running", created.job.jobId + ".json");
  const record = JSON.parse(await readFile(runningPath, "utf8"));
  record.workerId = "worker-takeover";
  await (await import("node:fs/promises")).writeFile(runningPath, JSON.stringify(record), { mode: 0o600 });

  const result = await running;
  assert.equal(signalAborted, true);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_worker_lease_lost");
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "running");
  assert.equal(stored.job.result, undefined);
});

test("short worker leases renew frequently enough to finish longer local tasks", async (t) => {
  const options = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-short-lease", capability: "text", payload: { prompt: "keep lease alive" }
  }, options);
  const result = await runCreativeWorkerOnce({
    ownerId: "owner-short-lease", workerId: "worker-short-lease",
    execute: async () => {
      await new Promise(resolve => setTimeout(resolve, 1600));
      return { draft: "completed under renewed lease" };
    }
  }, { ...options, leaseMs: 1000 });
  assert.equal(result.ok, true);
  assert.equal(result.job.jobId, created.job.jobId);
  assert.equal(result.job.state, "review_required");
  assert.equal(result.job.result.draft, "completed under renewed lease");
});

test("worker records bounded failures without exposing thrown messages", async (t) => {
  const options = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "fail" }
  }, options);
  const result = await runCreativeWorkerOnce({
    ownerId: "owner-a",
    execute: async () => { const error = new Error("sensitive prompt leaked"); error.code = "local_runtime_unavailable"; throw error; }
  }, options);
  assert.equal(result.ok, false);
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "failed");
  assert.equal(stored.job.error, "local_runtime_unavailable");
  assert.equal(JSON.stringify(stored).includes("sensitive prompt leaked"), false);
});

test("worker rejects oversized or non-serializable executor results", async (t) => {
  const options = await fixture(t);
  const created = await enqueueCreativeJob({
    ownerId: "owner-a", capability: "text", payload: { prompt: "large result" }
  }, options);
  const result = await runCreativeWorkerOnce({
    ownerId: "owner-a", execute: async () => ({ output: "x".repeat(40 * 1024) })
  }, options);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_worker_result_invalid");
  const stored = await getCreativeQueuedJob({ ownerId: "owner-a", jobId: created.job.jobId }, options);
  assert.equal(stored.job.state, "failed");
  assert.equal(stored.job.error, "creative_worker_result_invalid");
});

test("worker requires an executor and valid owner", async () => {
  assert.equal((await runCreativeWorkerOnce({ ownerId: "owner-a" })).reason, "creative_worker_executor_required");
  assert.equal((await runCreativeWorkerOnce({ execute: async () => ({}) })).reason, "creative_worker_owner_required");
});

test("worker loop processes jobs sequentially and stops at its configured bound", async (t) => {
  const options = await fixture(t);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "one" } }, options);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "two" } }, options);
  let calls = 0;
  const result = await runCreativeWorkerLoop({
    ownerId: "owner-a",
    execute: async () => ({ sequence: ++calls })
  }, { ...options, maxJobs: 2, pollIntervalMs: 250 });
  assert.equal(result.ok, true);
  assert.equal(result.completed, 2);
  assert.equal(calls, 2);
});

test("worker loop validates polling configuration", async () => {
  const result = await runCreativeWorkerLoop({
    ownerId: "owner-a", execute: async () => ({})
  }, { pollIntervalMs: 1 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "creative_worker_loop_config_invalid");
});


test("worker loop backs off between transient execution failures", async (t) => {
  const options = await fixture(t);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "first" } }, options);
  await enqueueCreativeJob({ ownerId: "owner-a", capability: "text", payload: { prompt: "second" } }, options);
  const startedAt = Date.now();
  const result = await runCreativeWorkerLoop({
    ownerId: "owner-a",
    execute: async () => { throw Object.assign(new Error("temporary local runtime issue"), { code: "local_runtime_unavailable" }); }
  }, { ...options, maxJobs: 2, pollIntervalMs: 250 });
  assert.equal(result.ok, true);
  assert.equal(result.failed, 2);
  assert.ok(Date.now() - startedAt >= 200, "worker should pause between failed jobs");
});


test("worker loop wakes immediately when shutdown is requested during idle polling", async (t) => {
  const options = await fixture(t);
  const controller = new AbortController();
  const startedAt = Date.now();
  const running = runCreativeWorkerLoop({
    ownerId: "owner-a", signal: controller.signal, execute: async () => ({})
  }, { ...options, pollIntervalMs: 2000 });
  setTimeout(() => controller.abort(), 50);
  const result = await running;
  assert.equal(result.ok, true);
  assert.equal(result.stopped, true);
  assert.ok(Date.now() - startedAt < 1000, "shutdown should not wait for the full polling interval");
});
