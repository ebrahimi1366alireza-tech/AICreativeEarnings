const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(["open_public_url", "read_visible_text", "capture_screenshot"]);
const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".test", ".invalid", ".example"];

function isIpLiteral(hostname) {
  const host = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  return host.includes(":") || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
}

/**
 * Syntactic URL gate only. The browser agent MUST additionally resolve DNS and
 * reject private/reserved addresses at connection time and after every redirect.
 */
export function normalizePublicHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" ||
    !hostname ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    isIpLiteral(hostname) ||
    !hostname.includes(".") ||
    hostname === "localhost" ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) return null;
  url.hash = "";
  return url.toString();
}

/**
 * Validate the deliberately small, read-only browser command envelope.
 * This does not authorize a job; the worker must separately enforce owner,
 * consent, job-lease, and human-approval policy before enqueueing.
 */
export function validateBrowserCommand(command, { now = Date.now(), maxTtlMs = 120_000 } = {}) {
  if (!command || typeof command !== "object" || Array.isArray(command)) return { ok: false, reason: "invalid_command" };
  const allowedKeys = new Set(["commandId", "ownerId", "jobId", "createdAt", "expiresAt", "action", "payload"]);
  if (Object.keys(command).some((key) => !allowedKeys.has(key))) return { ok: false, reason: "unexpected_command_field" };
  if (!UUID.test(command.commandId || "") || !UUID.test(command.ownerId || "") || !UUID.test(command.jobId || "")) {
    return { ok: false, reason: "invalid_command_identity" };
  }
  if (!ACTIONS.has(command.action)) return { ok: false, reason: "unsupported_action" };
  const createdAt = Date.parse(command.createdAt);
  const expiresAt = Date.parse(command.expiresAt);
  if (!Number.isFinite(createdAt) || !Number.isFinite(expiresAt) || createdAt > now + 5_000 ||
      expiresAt <= now || expiresAt <= createdAt || expiresAt - createdAt > maxTtlMs) {
    return { ok: false, reason: "invalid_or_expired_command_window" };
  }
  if (!command.payload || typeof command.payload !== "object" || Array.isArray(command.payload)) {
    return { ok: false, reason: "invalid_payload" };
  }
  const payloadKeys = new Set(["url"]);
  if (Object.keys(command.payload).some((key) => !payloadKeys.has(key)) || Object.keys(command.payload).length !== 1) {
    return { ok: false, reason: "unexpected_payload_field" };
  }
  const url = normalizePublicHttpsUrl(command.payload.url);
  if (!url) return { ok: false, reason: "url_not_allowed" };
  return {
    ok: true,
    command: {
      commandId: command.commandId.toLowerCase(),
      ownerId: command.ownerId.toLowerCase(),
      jobId: command.jobId.toLowerCase(),
      createdAt: new Date(createdAt).toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),
      action: command.action,
      payload: { url }
    }
  };
}
