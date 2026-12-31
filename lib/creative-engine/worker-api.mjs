import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import {
  enqueueCreativeJob, getCreativeQueuedJob, listCreativeQueuedJobs
} from "./job-queue.mjs";

const MAX_BODY_BYTES = 72 * 1024;
const CLOCK_SKEW_MS = 60_000;
const NONCE_TTL_MS = 5 * 60_000;
const MAX_NONCES = 10_000;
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
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("request_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function requestSignature(secret, method, pathname, timestamp, nonce, body) {
  const digest = createHash("sha256").update(body).digest("hex");
  return createHmac("sha256", secret)
    .update([method.toUpperCase(), pathname, timestamp, nonce, digest].join("\n"))
    .digest();
}

function verifyRequest(request, pathname, body, secret, nonces) {
  const timestamp = String(request.headers["x-creative-timestamp"] || "");
  const nonce = String(request.headers["x-creative-nonce"] || "");
  const signature = String(request.headers["x-creative-signature"] || "");
  const time = Number(timestamp);
  if (!/^\d{13}$/.test(timestamp) || !Number.isSafeInteger(time) || Math.abs(Date.now() - time) > CLOCK_SKEW_MS ||
      !/^[A-Za-z0-9_-]{20,128}$/.test(nonce) || !/^[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = requestSignature(secret, request.method || "GET", pathname, timestamp, nonce, body);
  const supplied = Buffer.from(signature, "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;

  const now = Date.now();
  for (const [key, expires] of nonces) if (expires <= now) nonces.delete(key);
  if (nonces.has(nonce) || nonces.size >= MAX_NONCES) return false;
  nonces.set(nonce, now + NONCE_TTL_MS);
  return true;
}

function publicJob(job) {
  if (!job) return null;
  const { payload, payloadDigest, payloadEncrypted, ...safe } = job;
  return safe;
}

export function createCreativeWorkerApiServer(options = {}) {
  const secret = String(options.secret || process.env.CREATIVE_WORKER_API_SECRET || "");
  const bind = String(options.bind || process.env.CREATIVE_WORKER_API_BIND || "127.0.0.1");
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("creative_worker_api_secret_invalid");
  if (!LOOPBACK.has(bind)) throw new Error("creative_worker_api_must_bind_loopback");
  const queueOptions = options.queueOptions || {};
  const nonces = new Map();

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || "/", "http://127.0.0.1");
      const pathname = url.pathname + url.search;
      const body = await readBody(request);
      if (!verifyRequest(request, pathname, body, secret, nonces)) {
        send(response, 401, { ok: false, error: "unauthorized" });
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
        const result = await enqueueCreativeJob({
          ownerId,
          capability: input?.capability,
          payload: input?.payload,
          idempotencyKey: input?.idempotencyKey
        }, queueOptions);
        if (!result.ok) {
          const status = result.reason === "creative_queue_full" ? 429 :
            result.reason === "creative_queue_encryption_key_missing" ? 503 : 400;
          send(response, status, { ok: false, error: result.reason });
          return;
        }
        send(response, 202, { ok: true, job: publicJob(result.job) });
        return;
      }

      if (request.method === "GET" && url.pathname === "/v1/jobs") {
        const ownerId = url.searchParams.get("ownerId") || "";
        const limit = Number(url.searchParams.get("limit") || 50);
        const result = await listCreativeQueuedJobs({ ownerId, limit }, queueOptions);
        if (!result.ok) { send(response, 503, { ok: false, error: result.reason }); return; }
        send(response, 200, { ok: true, jobs: result.jobs, total: result.total });
        return;
      }

      const match = request.method === "GET" && url.pathname.match(/^\/v1\/jobs\/([0-9a-f-]{36})$/i);
      if (match) {
        const ownerId = url.searchParams.get("ownerId") || "";
        const result = await getCreativeQueuedJob({ ownerId, jobId: match[1] }, queueOptions);
        if (!result.ok) { send(response, 404, { ok: false, error: "creative_job_not_found" }); return; }
        send(response, 200, { ok: true, job: publicJob(result.job) });
        return;
      }

      send(response, 404, { ok: false, error: "not_found" });
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500;
      send(response, status, { ok: false, error: status === 413 ? "request_too_large" : "worker_api_error" });
    }
  });

  return server;
}

export function signCreativeWorkerRequest(input = {}) {
  const secret = String(input.secret || "");
  const method = String(input.method || "GET").toUpperCase();
  const pathname = String(input.pathname || "/");
  const timestamp = String(input.timestamp || Date.now());
  const nonce = String(input.nonce || "");
  const body = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body || "");
  if (Buffer.byteLength(secret, "utf8") < 32 || !/^[A-Za-z0-9_-]{20,128}$/.test(nonce)) {
    throw new Error("creative_worker_signature_input_invalid");
  }
  return {
    "x-creative-timestamp": timestamp,
    "x-creative-nonce": nonce,
    "x-creative-signature": requestSignature(secret, method, pathname, timestamp, nonce, body).toString("hex")
  };
}
