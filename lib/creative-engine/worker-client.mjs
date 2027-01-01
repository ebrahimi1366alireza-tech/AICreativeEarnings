import { randomBytes } from "node:crypto";
import { signCreativeWorkerRequest } from "./worker-auth.mjs";

export function resolveCreativeWorkerApiConfig(env = process.env) {
  let url;
  try { url = new URL(String(env.CREATIVE_WORKER_API_URL || "").trim()); }
  catch { return { ready: false, reason: "creative_worker_api_url_missing_or_invalid" }; }
  const secret = String(env.CREATIVE_WORKER_API_SECRET || "");
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    return { ready: false, reason: "creative_worker_api_requires_https_origin" };
  }
  if (Buffer.byteLength(secret, "utf8") < 32) return { ready: false, reason: "creative_worker_api_secret_missing" };
  return { ready: true, origin: url.origin, secret };
}

function validPath(method, pathname) {
  if (method === "POST") return pathname === "/v1/jobs" || /^\\/v1\\/jobs\\/[0-9a-f-]{36}\\/retry\\?ownerId=[^&]{1,256}$/i.test(pathname);
  if (method === "DELETE") return /^\/v1\/jobs\/[0-9a-f-]{36}\?ownerId=[^&]{1,256}$/i.test(pathname);
  if (method !== "GET") return false;
  return /^\/v1\/(?:health\?ownerId=[^&]{1,256}|jobs(?:\?ownerId=[^&]{1,256}(?:&limit=\d{1,3})?|\/[0-9a-f-]{36}\?ownerId=[^&]{1,256})|assets\/[0-9a-f-]{36}\?ownerId=[^&]{1,256})$/i.test(pathname);
}

export async function callCreativeWorkerApi(input = {}, options = {}) {
  const env = options.env || process.env;
  const config = options.config || resolveCreativeWorkerApiConfig(env);
  if (!config.ready) return { ok: false, status: 503, reason: config.reason };
  const method = String(input.method || "GET").toUpperCase();
  const pathname = String(input.path || "");
  if (!validPath(method, pathname)) return { ok: false, status: 400, reason: "creative_worker_api_path_invalid" };

  let body = Buffer.alloc(0);
  if (method === "POST") {
    try { body = Buffer.from(JSON.stringify(input.body ?? {}), "utf8"); }
    catch { return { ok: false, status: 400, reason: "creative_worker_api_body_invalid" }; }
    if (body.length > 72 * 1024) return { ok: false, status: 413, reason: "creative_worker_api_body_too_large" };
  }

  const timeoutMs = Number(options.timeoutMs ?? 15_000);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60_000) {
    return { ok: false, status: 500, reason: "creative_worker_api_timeout_invalid" };
  }
  const nonce = randomBytes(24).toString("base64url");
  const headers = {
    ...signCreativeWorkerRequest({ secret: config.secret, method, pathname, body, nonce }),
    accept: "application/json"
  };
  if (method === "POST") headers["content-type"] = "application/json";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await (options.fetchImpl || globalThis.fetch)(config.origin + pathname, {
      method, headers, redirect: "error", signal: controller.signal,
      ...(method === "POST" ? { body } : {})
    });
    const length = Number(response.headers?.get?.("content-length") || 0);
    if (length > 2 * 1024 * 1024) return { ok: false, status: 502, reason: "creative_worker_api_response_too_large" };
    const reader = response.body?.getReader();
    if (!reader) return { ok: false, status: 502, reason: "creative_worker_api_response_invalid" };
    const chunks = [];
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > 2 * 1024 * 1024) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 502, reason: "creative_worker_api_response_too_large" };
      }
      chunks.push(Buffer.from(part.value));
    }
    const text = Buffer.concat(chunks).toString("utf8");
    let data;
    try { data = JSON.parse(text); }
    catch { return { ok: false, status: 502, reason: "creative_worker_api_response_invalid" }; }
    if (!response.ok || data?.ok !== true) {
      return { ok: false, status: response.status, reason: String(data?.error || "creative_worker_api_request_failed") };
    }
    return { ok: true, status: response.status, data };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      reason: error?.name === "AbortError" ? "creative_worker_api_timeout" : "creative_worker_api_unreachable"
    };
  } finally {
    clearTimeout(timer);
  }
}


const ASSET_MIMES = new Set([
  "image/png", "image/jpeg", "image/webp", "image/gif",
  "video/mp4", "video/webm",
  "audio/wav", "audio/mpeg", "audio/flac", "audio/ogg"
]);

export async function openCreativeWorkerAssetStream(input = {}, options = {}) {
  const config = options.config || resolveCreativeWorkerApiConfig(options.env || process.env);
  if (!config.ready) return { ok: false, status: 503, reason: config.reason };
  const pathname = String(input.path || "");
  const requestedAssetId = pathname.match(/^\/v1\/assets\/([0-9a-f-]{36})\?ownerId=[^&]{1,256}$/i)?.[1];
  if (!requestedAssetId) {
    return { ok: false, status: 400, reason: "creative_worker_asset_path_invalid" };
  }
  const timeoutMs = Number(options.timeoutMs ?? 60_000);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120_000) {
    return { ok: false, status: 500, reason: "creative_worker_api_timeout_invalid" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      ...signCreativeWorkerRequest({
        secret: config.secret,
        method: "GET",
        pathname,
        body: Buffer.alloc(0),
        nonce: randomBytes(24).toString("base64url")
      }),
      accept: "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,audio/wav,audio/mpeg,audio/flac,audio/ogg"
    };
    const response = await (options.fetchImpl || globalThis.fetch)(config.origin + pathname, {
      method: "GET", headers, redirect: "error", signal: controller.signal
    });
    if (!response.ok) {
      clearTimeout(timer);
      return { ok: false, status: response.status, reason: response.status === 404 ? "creative_asset_not_found" : "creative_worker_asset_unavailable" };
    }
    const mimeType = String(response.headers?.get?.("content-type") || "").split(";")[0].toLowerCase();
    const byteLength = Number(response.headers?.get?.("content-length") || 0);
    const assetId = String(response.headers?.get?.("x-creative-asset-id") || "");
    const sha256 = String(response.headers?.get?.("x-creative-asset-sha256") || "");
    if (!ASSET_MIMES.has(mimeType) || !Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > 150 * 1024 * 1024 ||
        !/^[0-9a-f-]{36}$/i.test(assetId) || assetId.toLowerCase() !== requestedAssetId.toLowerCase() || !/^[a-f0-9]{64}$/i.test(sha256) || !response.body) {
      await response.body?.cancel().catch(() => {});
      clearTimeout(timer);
      return { ok: false, status: 502, reason: "creative_worker_asset_response_invalid" };
    }
    return {
      ok: true, status: response.status, body: response.body,
      mimeType, byteLength, assetId, sha256,
      cleanup: () => clearTimeout(timer)
    };
  } catch (error) {
    clearTimeout(timer);
    return { ok: false, status: 502, reason: error?.name === "AbortError" ? "creative_worker_api_timeout" : "creative_worker_api_unreachable" };
  }
}
