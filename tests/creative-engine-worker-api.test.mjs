import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { createCreativeWorkerApiServer } from "../lib/creative-engine/worker-api.mjs";
import { signCreativeWorkerRequest } from "../lib/creative-engine/worker-auth.mjs";
import { saveCreativeAsset } from "../lib/creative-engine/asset-store.mjs";
import { claimCreativeJob, finishCreativeJob } from "../lib/creative-engine/job-queue.mjs";

const SECRET = "worker-api-secret-".padEnd(40, "x");
const KEY = "d".repeat(64);

async function fixture(t, ownerId = "owner-a") {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-worker-api-"));
  const assetRoot = path.join(root, "assets");
  await mkdir(assetRoot, { mode: 0o700 });
  const server = createCreativeWorkerApiServer({
    secret: SECRET,
    bind: "127.0.0.1",
    ownerId,
    queueOptions: { root, encryptionKey: KEY },
    assetOptions: { root: assetRoot, encryptionKey: KEY, maxBytes: 150 * 1024 * 1024 }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  return { root, assetRoot, base: `http://127.0.0.1:${address.port}` };
}

async function signedFetch(base, pathname, options = {}) {
  const method = options.method || "GET";
  const body = Buffer.from(options.body || "");
  const headers = {
    ...signCreativeWorkerRequest({
      secret: SECRET, method, pathname, body,
      nonce: options.nonce || randomBytes(18).toString("hex")
    }),
    ...(method === "POST" ? { "content-type": "application/json" } : {})
  };
  return fetch(base + pathname, { method, headers, ...(method === "POST" ? { body } : {}) });
}

test("worker API authenticates signed enqueue and exposes payload-free owner-scoped reads", async (t) => {
  const { base } = await fixture(t);
  const payload = JSON.stringify({
    ownerId: "owner-a", capability: "text", payload: { brief: "private request" }
  });
  const createdResponse = await signedFetch(base, "/v1/jobs", { method: "POST", body: payload });
  assert.equal(createdResponse.status, 202);
  const created = await createdResponse.json();
  assert.equal(created.ok, true);
  assert.equal("payload" in created.job, false);

  const listResponse = await signedFetch(base, "/v1/jobs?ownerId=owner-a&limit=10");
  const listed = await listResponse.json();
  assert.equal(listed.total, 1);
  assert.equal(listed.jobs[0].jobId, created.job.jobId);

  const hiddenResponse = await signedFetch(base, `/v1/jobs/${created.job.jobId}?ownerId=owner-b`);
  assert.equal(hiddenResponse.status, 404);
});

test("worker API rejects unsigned requests and replayed nonces", async (t) => {
  const { base } = await fixture(t);
  const unsigned = await fetch(base + "/v1/jobs");
  assert.equal(unsigned.status, 401);

  const seed = await signedFetch(base, "/v1/jobs", {
    method: "POST",
    body: JSON.stringify({ ownerId: "owner-a", capability: "text", payload: { brief: "seed" } })
  });
  assert.equal(seed.status, 202);
  const nonce = randomBytes(18).toString("hex");
  const pathname = "/v1/jobs?ownerId=owner-a";
  const headers = signCreativeWorkerRequest({ secret: SECRET, method: "GET", pathname, nonce });
  const first = await fetch(base + pathname, { headers });
  assert.equal(first.status, 200);
  const replay = await fetch(base + pathname, { headers });
  assert.equal(replay.status, 401);
});


test("worker API refuses to start without an explicit owner scope", () => {
  assert.throws(
    () => createCreativeWorkerApiServer({ secret: SECRET, bind: "127.0.0.1" }),
    /owner_id_required/
  );
});

test("worker API rejects non-loopback binds and weak secrets", () => {
  assert.throws(() => createCreativeWorkerApiServer({ secret: SECRET, bind: "0.0.0.0" }), /loopback/);
  assert.throws(() => createCreativeWorkerApiServer({ secret: "weak", bind: "127.0.0.1" }), /secret/);
});

test("worker API rejects oversized request bodies", async (t) => {
  const { base } = await fixture(t);
  const response = await signedFetch(base, "/v1/jobs", {
    method: "POST",
    body: JSON.stringify({ ownerId: "owner-a", capability: "text", payload: { brief: "x".repeat(80 * 1024) } })
  });
  assert.equal(response.status, 413);
});

test("worker API streams private binary assets only to their owner", async (t) => {
  const { base, assetRoot } = await fixture(t, "owner-media");
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const saved = await saveCreativeAsset({
    ownerId: "owner-media", bytes, mimeType: "image/png"
  }, { root: assetRoot, encryptionKey: KEY });
  assert.equal(saved.ok, true);

  const pathForOwner = `/v1/assets/${saved.asset.assetId}?ownerId=owner-media`;
  const response = await signedFetch(base, pathForOwner);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("x-creative-asset-sha256"), saved.asset.sha256);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);

  const hidden = await signedFetch(base, `/v1/assets/${saved.asset.assetId}?ownerId=other-owner`);
  assert.equal(hidden.status, 404);
});

test("worker API enforces the configured owner boundary even for valid HMAC requests", async (t) => {
  const { base } = await fixture(t, "owner-allowed");
  const response = await signedFetch(base, "/v1/jobs", {
    method: "POST",
    body: JSON.stringify({ ownerId: "owner-other", capability: "text", payload: { brief: "not allowed" } })
  });
  assert.equal(response.status, 404);
});

test("worker API makes idempotent enqueue retries safe and reports payload conflicts", async (t) => {
  const { base } = await fixture(t);
  const idempotencyKey = "mobile-retry-2027-01-01";
  const firstPayload = JSON.stringify({
    ownerId: "owner-a", capability: "text", idempotencyKey,
    payload: { brief: "Create a short product description." }
  });
  const firstResponse = await signedFetch(base, "/v1/jobs", { method: "POST", body: firstPayload });
  assert.equal(firstResponse.status, 202);
  const first = await firstResponse.json();

  const retryResponse = await signedFetch(base, "/v1/jobs", { method: "POST", body: firstPayload });
  assert.equal(retryResponse.status, 202);
  const retry = await retryResponse.json();
  assert.equal(retry.job.jobId, first.job.jobId);

  const conflictingPayload = JSON.stringify({
    ownerId: "owner-a", capability: "text", idempotencyKey,
    payload: { brief: "A different brief must not overwrite the first job." }
  });
  const conflictResponse = await signedFetch(base, "/v1/jobs", {
    method: "POST", body: conflictingPayload
  });
  assert.equal(conflictResponse.status, 409);
  const conflict = await conflictResponse.json();
  assert.equal(conflict.error, "creative_job_idempotency_conflict");
});

test("worker API applies bounded HTTP socket and header timeouts", () => {
  const server = createCreativeWorkerApiServer({
    secret: SECRET, bind: "127.0.0.1", ownerId: "owner-a"
  });
  try {
    assert.equal(server.headersTimeout, 15_000);
    assert.equal(server.requestTimeout, 30_000);
    assert.equal(server.timeout, 30_000);
    assert.equal(server.keepAliveTimeout, 5_000);
    assert.equal(server.maxHeadersCount, 32);
    assert.equal(server.maxRequestsPerSocket, 100);
  } finally {
    server.close();
  }
});

test("worker API rejects compressed request bodies before JSON parsing", async (t) => {
  const { base } = await fixture(t);
  const body = Buffer.from(JSON.stringify({
    ownerId: "owner-a", capability: "text", payload: { brief: "hello" }
  }));
  const pathname = "/v1/jobs";
  const headers = {
    ...signCreativeWorkerRequest({
      secret: SECRET, method: "POST", pathname, body,
      nonce: randomBytes(18).toString("hex")
    }),
    "content-type": "application/json",
    "content-encoding": "gzip"
  };
  const response = await fetch(base + pathname, { method: "POST", headers, body });
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error, "content_encoding_unsupported");
});

test("worker API reports storage readiness only to its configured owner", async (t) => {
  const { base } = await fixture(t, "owner-health");
  const healthy = await signedFetch(base, "/v1/health?ownerId=owner-health");
  assert.equal(healthy.status, 200);
  assert.deepEqual(await healthy.json(), {
    ok: true, status: "ready", queueStorageReady: true, assetStorageReady: true
  });
  const hidden = await signedFetch(base, "/v1/health?ownerId=other-owner");
  assert.equal(hidden.status, 404);
});

test("worker health fails closed when the configured private asset root is missing", async (t) => {
  const { base, assetRoot } = await fixture(t, "owner-health-missing-assets");
  await rm(assetRoot, { recursive: true, force: true });
  const response = await signedFetch(base, "/v1/health?ownerId=owner-health-missing-assets");
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "worker_storage_unavailable");
});

test("worker API cancels only owner-scoped queued creative jobs", async (t) => {
  const { base } = await fixture(t);
  const createdResponse = await signedFetch(base, "/v1/jobs", {
    method: "POST",
    body: JSON.stringify({
      ownerId: "owner-a", capability: "text", payload: { brief: "cancel this job" }
    })
  });
  assert.equal(createdResponse.status, 202);
  const created = await createdResponse.json();

  const hidden = await signedFetch(base, `/v1/jobs/${created.job.jobId}?ownerId=owner-b`, {
    method: "DELETE"
  });
  assert.equal(hidden.status, 404);

  const cancelled = await signedFetch(base, `/v1/jobs/${created.job.jobId}?ownerId=owner-a`, {
    method: "DELETE"
  });
  assert.equal(cancelled.status, 200);
  const result = await cancelled.json();
  assert.equal(result.ok, true);
  assert.equal(result.job.state, "cancelled");
  assert.equal("payload" in result.job, false);

  const repeated = await signedFetch(base, `/v1/jobs/${created.job.jobId}?ownerId=owner-a`, {
    method: "DELETE"
  });
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).job.state, "cancelled");
});


test("worker API exposes signed owner-scoped retry for transient failed jobs only", async (t) => {
  const { base, root } = await fixture(t);
  const createdResponse = await signedFetch(base, "/v1/jobs", {
    method: "POST",
    body: JSON.stringify({ ownerId: "owner-a", capability: "text", payload: { brief: "retry me" } })
  });
  assert.equal(createdResponse.status, 202);
  const created = await createdResponse.json();
  await claimCreativeJob({ ownerId: "owner-a", workerId: "worker-api" }, { root, encryptionKey: KEY });
  const failed = await finishCreativeJob({
    ownerId: "owner-a", jobId: created.job.jobId, workerId: "worker-api",
    state: "failed", errorCode: "local_runtime_unavailable"
  }, { root, encryptionKey: KEY });
  assert.equal(failed.ok, true);

  const retryPath = `/v1/jobs/${created.job.jobId}/retry?ownerId=owner-a`;
  const retriedResponse = await signedFetch(base, retryPath, {
    method: "POST", body: JSON.stringify({ ownerId: "owner-a" })
  });
  assert.equal(retriedResponse.status, 202);
  const retried = await retriedResponse.json();
  assert.equal(retried.job.state, "queued");
  assert.equal(retried.remainingAttempts, 2);

  const hidden = await signedFetch(base, `/v1/jobs/${created.job.jobId}/retry?ownerId=owner-b`, {
    method: "POST", body: JSON.stringify({ ownerId: "owner-b" })
  });
  assert.equal(hidden.status, 404);
});
