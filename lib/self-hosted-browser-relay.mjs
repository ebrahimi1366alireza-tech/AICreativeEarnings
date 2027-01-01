import { signBrowserBridgeRequest } from "../supabase/functions/assistant-jobs-worker/browser-bridge-protocol.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SCOPE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const TOKEN = /^[A-Za-z0-9_-]{40,64}$/;
const MAX_RESPONSE_BYTES = 8 * 1024;

/** @typedef {{ ok: true; data: any } | { ok: false; reason: string }} RelayPostResult */

function relayConfiguration(env) {
  const endpoint = String(env?.SELF_HOSTED_BROWSER_RELAY_URL || "").trim();
  const secret = String(env?.SELF_HOSTED_BROWSER_RELAY_SECRET || "");
  let url = null;
  try { url = new URL(endpoint); } catch {}
  const configured = Boolean(
    url && url.protocol === "https:" && !url.username && !url.password &&
    url.pathname === "/" && !url.search && !url.hash &&
    secret.trim().length >= 32
  );
  return { configured, url, secret };
}

export function createSessionOnboardingRelayClient(env = process.env, fetchImpl = fetch) {
  const config = relayConfiguration(env);

  /** @returns {Promise<RelayPostResult>} */
  async function post(path, ownerId, payload) {
    if (!config.configured) return { ok: false, reason: "browser_relay_not_configured" };
    if (!UUID.test(String(ownerId || ""))) return { ok: false, reason: "browser_owner_invalid" };
    const body = JSON.stringify({ protocolVersion: 1, ownerId, ...payload });
    let headers;
    try {
      headers = await signBrowserBridgeRequest({
        secret: config.secret,
        method: "POST",
        path,
        ownerId,
        body
      });
      const response = await fetchImpl(new URL(path, config.url.origin), {
        method: "POST",
        headers: { ...headers, "content-type": "application/json", accept: "application/json" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        redirect: "error"
      });
      const raw = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        return { ok: false, reason: "browser_relay_response_too_large" };
      }
      let data;
      try { data = JSON.parse(raw); } catch { return { ok: false, reason: "browser_relay_invalid_response" }; }
      if (!response.ok || data?.ok !== true) return { ok: false, reason: "browser_relay_request_failed" };
      return { ok: true, data };
    } catch {
      return { ok: false, reason: "browser_relay_unavailable" };
    }
  }

  return {
    configured: config.configured,
    /** @param {{ ownerId: string; provider: string; accountId?: string; ttlMs?: number }} input
     * @returns {Promise<{ok: true; grant: {token: string; expiresAt: number; provider: string; accountId: string}} | {ok: false; reason: string}>} */
    async createGrant({ ownerId, provider, accountId = "primary", ttlMs }) {
      if (typeof provider !== "string" || typeof accountId !== "string" || !SCOPE.test(provider) || !SCOPE.test(accountId)) {
        return { ok: false, reason: "browser_session_scope_invalid" };
      }
      if (ttlMs !== undefined && (!Number.isSafeInteger(ttlMs) || ttlMs < 30_000 || ttlMs > 600_000)) {
        return { ok: false, reason: "browser_session_ttl_invalid" };
      }
      const result = await post("/v1/session/onboarding/grants", ownerId, {
        action: "create_grant", provider, accountId, ...(ttlMs === undefined ? {} : { ttlMs })
      });
      if (!result.ok) return result;
      const grant = result.data?.grant;
      if (!TOKEN.test(String(grant?.token || "")) ||
          !Number.isSafeInteger(grant?.expiresAt) ||
          grant.provider !== provider || grant.accountId !== accountId) {
        return { ok: false, reason: "browser_relay_grant_invalid" };
      }
      return { ok: true, grant: { token: grant.token, expiresAt: grant.expiresAt, provider, accountId } };
    },
    /** @param {{ ownerId: string; token: string }} input
     * @returns {Promise<{ok: true; grant: {ownerId: string; provider: string; accountId: string; expiresAt: number}} | {ok: false; reason: string}>} */
    async claimGrant({ ownerId, token }) {
      if (!TOKEN.test(String(token || ""))) return { ok: false, reason: "browser_session_token_invalid" };
      const result = await post("/v1/session/onboarding/claim", ownerId, {
        action: "claim_grant", token
      });
      if (!result.ok) return result;
      const grant = result.data?.grant;
      if (grant?.ownerId !== ownerId || !SCOPE.test(String(grant?.provider || "")) ||
          !SCOPE.test(String(grant?.accountId || "")) || !Number.isSafeInteger(grant?.expiresAt)) {
        return { ok: false, reason: "browser_relay_claim_invalid" };
      }
      return { ok: true, grant: { ownerId, provider: grant.provider, accountId: grant.accountId, expiresAt: grant.expiresAt } };
    },
    /** @param {{ ownerId: string; token: string }} input
     * @returns {Promise<{ok: true; revoked: boolean} | {ok: false; reason: string}>} */
    async revokeGrant({ ownerId, token }) {
      if (!TOKEN.test(String(token || ""))) return { ok: false, reason: "browser_session_token_invalid" };
      const result = await post("/v1/session/onboarding/revoke", ownerId, {
        action: "revoke_grant", token
      });
      if (!result.ok) return result;
      if (typeof result.data?.revoked !== "boolean") return { ok: false, reason: "browser_relay_revoke_invalid" };
      return { ok: true, revoked: result.data.revoked };
    }
  };
}
