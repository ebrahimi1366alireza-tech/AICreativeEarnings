import { verifyCreativeWorkerRequest } from "./worker-auth.mjs";
import { readCreativeAsset, getCreativeAssetUsage } from "./asset-store.mjs";
import { createServer } from "node:http";
import { lstat } from "node:fs/promises";
import {
  enqueueCreativeJob, getCreativeQueuedJob, listCreativeQueuedJobs, cancelCreativeJob, retryFailedCreativeJob
} from "./job-queue.mjs";

const MAX_BODY_BYTES = 72 * 1024;
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

function send(response, status, payload) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

async function readBody(request) {
  const declaredLength = Number(request.headers["content-length"] || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw Object.assign(new Error("request_too_large"), { status: 413 });
  }
  const contentEncoding = String(request.headers["content-encoding"] || "identity").toLowerCase();
  if (contentEncoding !== "identity") {
    throw Object.assign(new Error("content_encoding_unsupported"), { status: 415 });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("request_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function publicJob(job) {
  if (!job) return null;
  const { payload, payloadDigest, payloadEncrypted, resultEncrypted, ...safe } = job;
  return safe;
}

export function createCreativeWorkerApiServer(options = {}) {
  const secret = String(options.secret || process.env.CREATIVE_WORKER_API_SECRET || "");
  const bind = String(options.bind || process.env.CREATIVE_WORKER_API_BIND || "127.0.0.1");
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("creative_worker_api_secret_invalid");
  if (!LOOPBACK.has(bind)) throw new Error("creative_worker_api_must_bind_loopback");
  const queueOptions = options.queueOptions || {};
  const assetOptions = options.assetOptions || {};
  const allowedOwnerId = String(options.ownerId || process.env.CREATIVE_ENGINE_OWNER_ID || "").trim();
  if (!allowedOwnerId) throw new Error("creative_worker_owner_id_required");
  const ownerAllowed = (ownerId) => Boolean(ownerId) && String(ownerId) === allowedOwnerId;
  const nonces = new Map();

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || "/", "http://127.0.0.1");
      const pathname = url.pathname + url.search;
      const body = await readBody(request);
      if (!verifyCreativeWorkerRequest(request, pathname, body, secret, nonces)) {
        send(response, 401, { ok: false, error: "unauthorized" });
        return;
      }

      if (request.method === "GET" && url.pathname === "/v1/health") {
        const ownerId = url.searchParams.get("ownerId") || "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const assetRoot = String(assetOptions.root || process.env.CREATIVE_ASSET_ROOT || "").trim();
        let assetRootReady = false;
        try {
          const info = await lstat(assetRoot);
          assetRootReady = Boolean(assetRoot) && info.isDirectory() && !info.isSymbolicLink() && (info.mode & 0o077) === 0;
        } catch {}
        const [queue, assets] = await Promise.all([
          listCreativeQueuedJobs({ ownerId, limit: 1 }, queueOptions),
          getCreativeAssetUsage({ ownerId }, assetOptions)
        ]);
        if (!assetRootReady || !queue.ok || !assets.ok) {
          send(response, 503, { ok: false, error: "worker_storage_unavailable" });
          return;
        }
        send(response, 200, {
          ok: true,
          status: "ready",
          queueStorageReady: true,
          assetStorageReady: true
        });
        return;
      }

      if (request.method === "POST" && url.pathname === "/v1/jobs") {
        if (!String(request.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
          send(response, 415, { ok: false, error: "content_type_unsupported" });
          return;
        }
        let input;
        try { input = JSON.parse(body.toString("utf8")); }
        catch { send(response, 400, { ok: false, error: "invalid_json" }); return; }
        const ownerId = typeof input?.ownerId === "string" ? input.ownerId.trim() : "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const result = await enqueueCreativeJob({
          ownerId,
          capability: input?.capability,
          payload: input?.payload,
          idempotencyKey: input?.idempotencyKey
        }, queueOptions);
        if (!result.ok) {
          const status = result.reason === "creative_queue_full" ? 429 :
            result.reason === "creative_queue_encryption_key_missing" ? 503 :
            result.reason === "creative_job_idempotency_conflict" ? 409 : 400;
          send(response, status, { ok: false, error: result.reason });
          return;
        }
        send(response, 202, { ok: true, job: publicJob(result.job) });
        return;
      }

      const retryMatch = url.pathname.match(/^\\/v1\\/jobs\\/([0-9a-f-]{36})\\/retry$/i);
      if (request.method === "POST" && retryMatch) {
        if (!String(request.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
          send(response, 415, { ok: false, error: "content_type_unsupported" });
          return;
        }
        let input;
        try { input = JSON.parse(body.toString("utf8") || "{}"); }
        catch { send(response, 400, { ok: false, error: "invalid_json" }); return; }
        const ownerId = typeof input?.ownerId === "string" ? input.ownerId.trim() : "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const result = await retryFailedCreativeJob({ ownerId, jobId: retryMatch[1] }, queueOptions);
        if (!result.ok) {
          const status = result.reason === "creative_job_not_found" ? 404 :
            result.reason === "creative_queue_busy" || result.reason === "creative_queue_encryption_key_missing" ? 503 :
            result.reason === "creative_job_not_retryable_state" || result.reason === "creative_job_error_not_retryable" ||
            result.reason === "creative_job_retry_limit_reached" ? 409 : 400;
          send(response, status, { ok: false, error: result.reason });
          return;
        }
        send(response, 202, { ok: true, job: publicJob(result.job), remainingAttempts: result.remainingAttempts });
        return;
      }

      if (request.method === "GET" && url.pathname === "/v1/jobs") {
        const ownerId = url.searchParams.get("ownerId") || "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const limit = Number(url.searchParams.get("limit") || 50);
        const result = await listCreativeQueuedJobs({ ownerId, limit }, queueOptions);
        if (!result.ok) { send(response, 503, { ok: false, error: result.reason }); return; }
        send(response, 200, { ok: true, jobs: result.jobs, total: result.total });
        return;
      }

      const cancelJobId = url.pathname.startsWith("/v1/jobs/") ? url.pathname.slice("/v1/jobs/".length) : "";
      if (request.method === "DELETE" && /^[0-9a-f-]{36}$/i.test(cancelJobId)) {
        const ownerId = url.searchParams.get("ownerId") || "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const result = await cancelCreativeJob({ ownerId, jobId: cancelJobId }, queueOptions);
        if (!result.ok) {
          const status = result.reason === "creative_job_not_found" ? 404 :
            result.reason === "creative_job_already_running" ? 409 :
            result.reason === "creative_queue_busy" || result.reason === "creative_queue_encryption_key_missing" ? 503 : 400;
          send(response, status, { ok: false, error: result.reason });
          return;
        }
        send(response, 200, { ok: true, job: publicJob(result.job) });
        return;
      }

      const assetMatch = request.method === "GET" && url.pathname.match(/^\/v1\/assets\/([0-9a-f-]{36})$/i);
      if (assetMatch) {
        const ownerId = url.searchParams.get("ownerId") || "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const result = await readCreativeAsset({ ownerId, assetId: assetMatch[1] }, assetOptions);
        if (!result.ok) { send(response, 404, { ok: false, error: "creative_asset_not_found" }); return; }
        response.writeHead(200, {
          "content-type": result.asset.mimeType,
          "content-length": String(result.bytes.length),
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          "x-creative-asset-id": result.asset.assetId,
          "x-creative-asset-sha256": result.asset.sha256
        });
        response.end(Buffer.from(result.bytes));
        return;
      }

      const match = request.method === "GET" && url.pathname.match(/^\/v1\/jobs\/([0-9a-f-]{36})$/i);
      if (match) {
        const ownerId = url.searchParams.get("ownerId") || "";
        if (!ownerAllowed(ownerId)) { send(response, 404, { ok: false, error: "not_found" }); return; }
        const result = await getCreativeQueuedJob({ ownerId, jobId: match[1] }, queueOptions);
        if (!result.ok) { send(response, result.reason === "creative_queue_busy" || result.reason === "creative_queue_read_failed" ? 503 : 404, { ok: false, error: result.reason === "creative_job_not_found" ? "creative_job_not_found" : result.reason }); return; }
        send(response, 200, { ok: true, job: publicJob(result.job) });
        return;
      }

      send(response, 404, { ok: false, error: "not_found" });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      send(response, status, { ok: false, error: status === 413 ? "request_too_large" : status === 415 ? "content_encoding_unsupported" : "worker_api_error" });
    }
  });

  // Bound idle sockets and header parsing so an authenticated relay cannot
  // be exhausted by slow or oversized HTTP clients.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.timeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 32;
  server.maxRequestsPerSocket = 100;

  return server;
}

