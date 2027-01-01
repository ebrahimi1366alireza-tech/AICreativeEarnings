import test from "node:test";
import assert from "node:assert/strict";
import { callCreativeWorkerApi, resolveCreativeWorkerApiConfig, openCreativeWorkerAssetStream } from "../lib/creative-engine/worker-client.mjs";

const SECRET = "worker-client-secret-".padEnd(40, "y");

test("worker client requires an HTTPS origin and a strong shared secret", () => {
  assert.equal(resolveCreativeWorkerApiConfig({
    CREATIVE_WORKER_API_URL: "http://worker.example.com",
    CREATIVE_WORKER_API_SECRET: SECRET
  }).reason, "creative_worker_api_requires_https_origin");
  assert.equal(resolveCreativeWorkerApiConfig({
    CREATIVE_WORKER_API_URL: "https://worker.example.com",
    CREATIVE_WORKER_API_SECRET: "short"
  }).reason, "creative_worker_api_secret_missing");
  assert.equal(resolveCreativeWorkerApiConfig({
    CREATIVE_WORKER_API_URL: "https://worker.example.com",
    CREATIVE_WORKER_API_SECRET: SECRET
  }).ready, true);
});

test("worker client signs the exact path and refuses redirects", async () => {
  let captured;
  const result = await callCreativeWorkerApi({
    method: "POST",
    path: "/v1/jobs",
    body: { ownerId: "owner-a", capability: "text", payload: { brief: "private" } }
  }, {
    env: {
      CREATIVE_WORKER_API_URL: "https://worker.example.com",
      CREATIVE_WORKER_API_SECRET: SECRET
    },
    fetchImpl: async (url, init) => {
      captured = { url: String(url), init };
      return new Response(JSON.stringify({ ok: true, job: { jobId: "id" } }), {
        status: 202, headers: { "content-type": "application/json" }
      });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(captured.url, "https://worker.example.com/v1/jobs");
  assert.equal(captured.init.redirect, "error");
  assert.equal(captured.init.headers["content-type"], "application/json");
  assert.match(captured.init.headers["x-creative-signature"], /^[a-f0-9]{64}$/);
  assert.equal(JSON.parse(Buffer.from(captured.init.body).toString("utf8")).ownerId, "owner-a");

  const redirected = await callCreativeWorkerApi({
    method: "GET", path: "/v1/jobs?ownerId=owner-a"
  }, {
    env: {
      CREATIVE_WORKER_API_URL: "https://worker.example.com",
      CREATIVE_WORKER_API_SECRET: SECRET
    },
    fetchImpl: async (_url, init) => {
      assert.equal(init.redirect, "error");
      throw Object.assign(new Error("redirect rejected"), { name: "TypeError" });
    }
  });
  assert.equal(redirected.ok, false);
  assert.equal(redirected.reason, "creative_worker_api_unreachable");
});

test("worker client rejects unsupported paths and oversized requests before network access", async () => {
  const config = {
    ready: true, origin: "https://worker.example.com", secret: SECRET
  };
  const invalid = await callCreativeWorkerApi({ method: "DELETE", path: "/v1/jobs" }, { config });
  assert.equal(invalid.reason, "creative_worker_api_path_invalid");
  const oversized = await callCreativeWorkerApi({
    method: "POST", path: "/v1/jobs",
    body: { ownerId: "owner-a", capability: "text", payload: { brief: "x".repeat(80 * 1024) } }
  }, { config });
  assert.equal(oversized.status, 413);
});

test("worker client streams only verified private asset response metadata", async () => {
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const assetId = "123e4567-e89b-42d3-a456-426614174000";
  const sha256 = "a".repeat(64);
  const result = await openCreativeWorkerAssetStream({
    path: `/v1/assets/${assetId}?ownerId=owner-a`
  }, {
    env: {
      CREATIVE_WORKER_API_URL: "https://worker.example.com",
      CREATIVE_WORKER_API_SECRET: SECRET
    },
    fetchImpl: async (_url, init) => {
      assert.equal(init.redirect, "error");
      return new Response(bytes, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "content-length": String(bytes.length),
          "x-creative-asset-id": assetId,
          "x-creative-asset-sha256": sha256
        }
      });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.assetId, assetId);
  assert.equal(result.sha256, sha256);
  const reader = result.body.getReader();
  const part = await reader.read();
  assert.deepEqual(Buffer.from(part.value), bytes);
  result.cleanup();
});

test("worker client accepts only the owner-scoped health path", async () => {
  const config = { ready: true, origin: "https://worker.example.com", secret: SECRET };
  let requested = "";
  const health = await callCreativeWorkerApi({
    method: "GET", path: "/v1/health?ownerId=owner-a"
  }, {
    config,
    fetchImpl: async url => {
      requested = String(url);
      return new Response(JSON.stringify({
        ok: true, status: "ready", queueStorageReady: true, assetStorageReady: true
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(health.ok, true);
  assert.equal(requested, "https://worker.example.com/v1/health?ownerId=owner-a");
  const invalid = await callCreativeWorkerApi({
    method: "GET", path: "/v1/health?ownerId=owner-a&debug=1"
  }, { config, fetchImpl: async () => { throw new Error("must not fetch"); } });
  assert.equal(invalid.reason, "creative_worker_api_path_invalid");
});

test("worker client signs owner-scoped DELETE requests for job cancellation", async () => {
  let captured;
  const jobId = "123e4567-e89b-42d3-a456-426614174000";
  const result = await callCreativeWorkerApi({
    method: "DELETE",
    path: `/v1/jobs/${jobId}?ownerId=owner-a`
  }, {
    env: {
      CREATIVE_WORKER_API_URL: "https://worker.example.com",
      CREATIVE_WORKER_API_SECRET: SECRET
    },
    fetchImpl: async (url, init) => {
      captured = { url: String(url), init };
      return new Response(JSON.stringify({ ok: true, job: { jobId, state: "cancelled" } }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(captured.url, `https://worker.example.com/v1/jobs/${jobId}?ownerId=owner-a`);
  assert.equal(captured.init.method, "DELETE");
  assert.match(captured.init.headers["x-creative-signature"], /^[a-f0-9]{64}$/);
});


test("worker client signs only owner-scoped transient retry paths", async () => {
  const jobId = "123e4567-e89b-42d3-a456-426614174000";
  let captured;
  const result = await callCreativeWorkerApi({
    method: "POST",
    path: `/v1/jobs/${jobId}/retry?ownerId=owner-a`,
    body: { ownerId: "owner-a" }
  }, {
    env: {
      CREATIVE_WORKER_API_URL: "https://worker.example.com",
      CREATIVE_WORKER_API_SECRET: SECRET
    },
    fetchImpl: async (url, init) => {
      captured = { url: String(url), init };
      return new Response(JSON.stringify({ ok: true, job: { jobId, state: "queued" } }), {
        status: 202, headers: { "content-type": "application/json" }
      });
    }
  });
  assert.equal(result.ok, true);
  assert.equal(captured.url, `https://worker.example.com/v1/jobs/${jobId}/retry?ownerId=owner-a`);
  assert.equal(captured.init.method, "POST");
  assert.equal(JSON.parse(Buffer.from(captured.init.body).toString("utf8")).ownerId, "owner-a");
  const invalid = await callCreativeWorkerApi({
    method: "POST", path: `/v1/jobs/${jobId}/retry?ownerId=owner-a&extra=1`, body: {}
  }, { config: { ready: true, origin: "https://worker.example.com", secret: SECRET } });
  assert.equal(invalid.reason, "creative_worker_api_path_invalid");
});
