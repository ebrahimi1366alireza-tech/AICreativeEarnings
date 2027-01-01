import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const CLOCK_SKEW_MS = 60_000;
const NONCE_TTL_MS = 5 * 60_000;
const MAX_NONCES = 10_000;

function requestSignature(secret, method, pathname, timestamp, nonce, body) {
  const digest = createHash("sha256").update(body).digest("hex");
  return createHmac("sha256", secret)
    .update([method.toUpperCase(), pathname, timestamp, nonce, digest].join("\n"))
    .digest();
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

export function verifyCreativeWorkerRequest(request, pathname, body, secret, nonces) {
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
