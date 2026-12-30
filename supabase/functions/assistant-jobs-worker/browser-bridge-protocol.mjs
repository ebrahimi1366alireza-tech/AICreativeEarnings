const encoder = new TextEncoder();
const MAX_CLOCK_SKEW_MS = 60_000;
const MAX_BODY_BYTES = 64 * 1024;
const NONCE_PATTERN = /^[A-Za-z0-9_-]{22,96}$/;
const OWNER_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_METHODS = new Set(["GET", "POST"]);
const SAFE_ACTIONS = new Set(["navigate", "read_page", "screenshot"]);

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g), pair => Number.parseInt(pair, 16));
}

function constantTimeEqual(left, right) {
  if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function digestBody(body) {
  const bytes = typeof body === "string" ? encoder.encode(body) : body instanceof Uint8Array ? body : new Uint8Array();
  if (bytes.byteLength > MAX_BODY_BYTES) throw new Error("bridge_body_too_large");
  return bytesToHex(await crypto.subtle.digest("SHA-256", bytes));
}

function canonicalRequest({ method, path, timestamp, nonce, ownerId, bodyHash }) {
  return ["browser-bridge-v1", method, path, String(timestamp), nonce, ownerId, bodyHash].join("\n");
}

async function importSigningKey(secret) {
  if (typeof secret !== "string" || encoder.encode(secret).byteLength < 32) {
    throw new Error("bridge_secret_must_be_at_least_32_bytes");
  }
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function normalizeRequest(input) {
  const method = String(input.method || "").toUpperCase();
  const path = String(input.path || "");
  const ownerId = String(input.ownerId || "");
  if (!SAFE_METHODS.has(method)) throw new Error("bridge_method_not_allowed");
  if (!/^\/[A-Za-z0-9/_-]{1,240}$/.test(path)) throw new Error("bridge_path_invalid");
  if (!OWNER_PATTERN.test(ownerId)) throw new Error("bridge_owner_invalid");
  return { method, path, ownerId };
}

export async function signBrowserBridgeRequest({ secret, method, path, ownerId, body = "", timestamp = Date.now(), nonce }) {
  const normalized = normalizeRequest({ method, path, ownerId });
  if (!Number.isSafeInteger(timestamp) || timestamp < 1) throw new Error("bridge_timestamp_invalid");
  const requestNonce = nonce || bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  if (!NONCE_PATTERN.test(requestNonce)) throw new Error("bridge_nonce_invalid");
  const bodyHash = await digestBody(body);
  const key = await importSigningKey(secret);
  const payload = canonicalRequest({ ...normalized, timestamp, nonce: requestNonce, bodyHash });
  const signature = bytesToHex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
  return {
    "x-browser-bridge-version": "1",
    "x-browser-bridge-owner": normalized.ownerId,
    "x-browser-bridge-timestamp": String(timestamp),
    "x-browser-bridge-nonce": requestNonce,
    "x-browser-bridge-content-sha256": bodyHash,
    "x-browser-bridge-signature": signature
  };
}

/**
 * Verify a signed request and consume its nonce atomically.
 * consumeNonce(ownerId, nonce, expiresAt) must be backed by a durable unique
 * constraint or equivalent atomic store. A process-local Set is not sufficient.
 */
export async function verifyBrowserBridgeRequest({ secret, request, body = "", allowedOwnerId, now = Date.now(), consumeNonce }) {
  try {
    const headers = request?.headers;
    const get = name => typeof headers?.get === "function" ? headers.get(name) : headers?.[name] ?? headers?.[name.toLowerCase()];
    const method = String(request?.method || "").toUpperCase();
    const path = String(request?.path || request?.url || "");
    const ownerId = String(get("x-browser-bridge-owner") || "");
    const timestampText = String(get("x-browser-bridge-timestamp") || "");
    const timestamp = Number(timestampText);
    const nonce = String(get("x-browser-bridge-nonce") || "");
    const bodyHash = String(get("x-browser-bridge-content-sha256") || "");
    const signature = hexToBytes(get("x-browser-bridge-signature"));
    if (get("x-browser-bridge-version") !== "1" || ownerId !== allowedOwnerId || !OWNER_PATTERN.test(ownerId)) return { ok: false, reason: "bridge_identity_rejected" };
    const normalized = normalizeRequest({ method, path, ownerId });
    if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > MAX_CLOCK_SKEW_MS) return { ok: false, reason: "bridge_timestamp_expired" };
    if (!NONCE_PATTERN.test(nonce) || !signature || !/^[a-f0-9]{64}$/i.test(bodyHash)) return { ok: false, reason: "bridge_headers_invalid" };
    const actualBodyHash = await digestBody(body);
    if (!constantTimeEqual(hexToBytes(bodyHash), hexToBytes(actualBodyHash))) return { ok: false, reason: "bridge_body_hash_mismatch" };
    const key = await importSigningKey(secret);
    const payload = canonicalRequest({ ...normalized, timestamp, nonce, bodyHash });
    const valid = await crypto.subtle.verify("HMAC", key, signature, encoder.encode(payload));
    if (!valid) return { ok: false, reason: "bridge_signature_invalid" };
    if (typeof consumeNonce !== "function") return { ok: false, reason: "bridge_replay_store_required" };
    const consumed = await consumeNonce(ownerId, nonce, timestamp + MAX_CLOCK_SKEW_MS);
    if (consumed !== true) return { ok: false, reason: "bridge_replay_rejected" };
    return { ok: true, ownerId, nonce, expiresAt: timestamp + MAX_CLOCK_SKEW_MS };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : "bridge_request_invalid" };
  }
}

export function validateBrowserBridgeCommand(command, { ownerId, allowedHosts, now = Date.now() } = {}) {
  if (!command || typeof command !== "object" || Array.isArray(command)) return { ok: false, reason: "bridge_command_invalid" };
  const keys = Object.keys(command).sort();
  const allowedKeys = ["action", "browserProfileUseApproved", "commandId", "expiresAt", "goal", "jobId", "ownerId", "protocolVersion", "readOnly", "sessionAccountId", "sessionProvider", "url"].sort();
  if (keys.some(key => !allowedKeys.includes(key))) return { ok: false, reason: "bridge_command_field_not_allowed" };
  if (!OWNER_PATTERN.test(String(ownerId || "")) || command.ownerId !== ownerId) return { ok: false, reason: "bridge_command_owner_mismatch" };
  if (!OWNER_PATTERN.test(String(command.jobId || "")) || !OWNER_PATTERN.test(String(command.commandId || ""))) return { ok: false, reason: "bridge_command_id_invalid" };
  if (!SAFE_ACTIONS.has(command.action)) return { ok: false, reason: "bridge_command_action_not_allowed" };
  if (command.protocolVersion !== undefined && command.protocolVersion !== 1) return { ok: false, reason: "bridge_command_version_invalid" };
  if (command.readOnly !== undefined && command.readOnly !== true) return { ok: false, reason: "bridge_command_must_be_read_only" };
  if (command.browserProfileUseApproved !== undefined && typeof command.browserProfileUseApproved !== "boolean") return { ok: false, reason: "bridge_session_approval_invalid" };
  for (const field of ["sessionProvider", "sessionAccountId"]) {
    if (command[field] !== undefined && (typeof command[field] !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(command[field]))) return { ok: false, reason: "bridge_session_scope_invalid" };
  }
  if (command.goal !== undefined && (typeof command.goal !== "string" || command.goal.length > 4000)) return { ok: false, reason: "bridge_command_goal_invalid" };
  const expiry = Date.parse(command.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= now || expiry > now + 5 * 60_000) return { ok: false, reason: "bridge_command_expiry_invalid" };
  const hosts = new Set((Array.isArray(allowedHosts) ? allowedHosts : []).map(host => String(host).toLowerCase()));
  let url = null;
  if (command.action === "navigate") {
    try { url = new URL(command.url); } catch { return { ok: false, reason: "bridge_command_url_invalid" }; }
    if (url.protocol !== "https:" || url.username || url.password || !hosts.has(url.hostname.toLowerCase())) {
      return { ok: false, reason: "bridge_command_host_not_allowed" };
    }
    url = url.toString();
  } else if (command.url !== undefined) {
    return { ok: false, reason: "bridge_command_unexpected_url" };
  }
  return {
    ok: true,
    command: {
      commandId: command.commandId,
      jobId: command.jobId,
      ownerId,
      action: command.action,
      ...(command.protocolVersion !== undefined ? { protocolVersion: 1 } : {}),
      ...(command.readOnly !== undefined ? { readOnly: true } : {}),
      ...(command.browserProfileUseApproved !== undefined ? { browserProfileUseApproved: command.browserProfileUseApproved } : {}),
      ...(command.sessionProvider !== undefined ? { sessionProvider: command.sessionProvider } : {}),
      ...(command.sessionAccountId !== undefined ? { sessionAccountId: command.sessionAccountId } : {}),
      ...(command.goal !== undefined ? { goal: command.goal } : {}),
      expiresAt: new Date(expiry).toISOString(),
      ...(url ? { url } : {})
    }
  };
}
