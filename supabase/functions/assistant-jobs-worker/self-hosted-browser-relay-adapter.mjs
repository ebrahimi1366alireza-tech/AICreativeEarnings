import { signBrowserBridgeRequest } from "./browser-bridge-protocol.mjs";

const MAX_RESPONSE_BYTES = 128 * 1024;
const MAX_RESULT_TEXT = 80_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeHosts(value) {
  return String(value || "").split(",").map(item => item.trim().toLowerCase()).filter(Boolean)
    .filter(host => /^[a-z0-9.-]{1,253}$/.test(host) && !host.startsWith(".") && !host.endsWith("."));
}

export function createSelfHostedBrowserRelayClient(env, fetchImpl = fetch) {
  const endpoint = String(env?.get?.("SELF_HOSTED_BROWSER_RELAY_URL") || "").trim();
  const secret = String(env?.get?.("SELF_HOSTED_BROWSER_RELAY_SECRET") || "");
  const allowedHosts = safeHosts(env?.get?.("SELF_HOSTED_BROWSER_ALLOWED_HOSTS"));
  let relayUrl = null;
  try { relayUrl = new URL(endpoint); } catch {}
  const configured = Boolean(relayUrl && relayUrl.protocol === "https:" && !relayUrl.username && !relayUrl.password &&
    secret.length >= 32 && allowedHosts.length > 0);
  const client = {
    status: configured ? "configured_unverified" : "disabled_not_configured",
    configured,
    connectionVerified: false,
    async verifyConnection(ownerId) {
      if (!configured) return { ok: false, reason: "self_hosted_browser_relay_not_configured" };
      if (!UUID.test(String(ownerId || ""))) return { ok: false, reason: "browser_owner_identity_invalid" };
      const body = JSON.stringify({ protocolVersion: 1, action: "health_check", ownerId });
      const path = "/v1/health";
      const headers = await signBrowserBridgeRequest({ secret, method: "POST", path, ownerId, body });
      // A paused self-hosted VM may need to wake on the first authenticated HTTPS
      // request. Retry only this idempotent health check; never replay task execution.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetchImpl(new URL(path, relayUrl.origin), {
            method: "POST",
            headers: { ...headers, "content-type": "application/json", accept: "application/json" },
            body,
            signal: AbortSignal.timeout(30_000),
            redirect: "error"
          });
          const raw = await response.text();
          if (new TextEncoder().encode(raw).byteLength > 4096) {
            client.connectionVerified = false;
            client.status = "configured_unverified";
            return { ok: false, reason: "browser_relay_health_check_failed" };
          }
          if (!response.ok) {
            if (attempt === 0 && [502, 503, 504].includes(response.status)) {
              await new Promise(resolve => setTimeout(resolve, 500));
              continue;
            }
            client.connectionVerified = false;
            client.status = "configured_unverified";
            return { ok: false, reason: "browser_relay_health_check_failed" };
          }
          let result;
          try { result = JSON.parse(raw); } catch {
            client.connectionVerified = false;
            client.status = "configured_unverified";
            return { ok: false, reason: "browser_relay_health_check_invalid" };
          }
          const ok = result?.ok === true && result.status === "healthy" && result.protocolVersion === 1;
          client.connectionVerified = ok;
          client.status = ok ? "ready" : "configured_unverified";
          return ok ? { ok: true } : { ok: false, reason: "browser_relay_health_check_invalid" };
        } catch {
          if (attempt === 0) {
            await new Promise(resolve => setTimeout(resolve, 500));
            continue;
          }
        }
      }
      client.connectionVerified = false;
      client.status = "configured_unverified";
      return { ok: false, reason: "browser_relay_unavailable" };
    },
    async runReadOnly(input = {}) {
      if (!configured) return { ok: false, status: "disabled_not_configured", reason: "self_hosted_browser_relay_not_configured" };
      if (input.readOnly !== true || input.browserAutomationApproved !== true ||
          input.budgetApproved !== true) {
        return { ok: false, status: "consent_required", reason: "browser_read_only_approval_required" };
      }
      if (!UUID.test(String(input.ownerId || "")) || !UUID.test(String(input.jobId || ""))) {
        return { ok: false, status: "invalid_request", reason: "browser_job_identity_invalid" };
      }
      let target;
      try { target = new URL(String(input.url || "")); } catch {
        return { ok: false, status: "invalid_request", reason: "browser_target_url_invalid" };
      }
      if (target.protocol !== "https:" || target.username || target.password || !allowedHosts.includes(target.hostname.toLowerCase())) {
        return { ok: false, status: "blocked_host", reason: "browser_target_host_not_allowed" };
      }
      const targetHost = target.hostname.toLowerCase();
      const defaultSessionProvider = targetHost === "instagram.com" || targetHost.endsWith(".instagram.com")
        ? "instagram" : "chrome";
      const body = JSON.stringify({
        protocolVersion: 1,
        commandId: crypto.randomUUID(),
        ownerId: input.ownerId,
        jobId: input.jobId,
        action: "navigate",
        url: target.toString(),
        goal: String(input.goal || "").slice(0, 4000),
        readOnly: true,
        browserProfileUseApproved: input.browserProfileUseApproved === true,
        sessionProvider: String(input.sessionProvider || defaultSessionProvider),
        sessionAccountId: String(input.sessionAccountId || "primary"),
        expiresAt: new Date(Date.now() + 120_000).toISOString()
      });
      const path = "/v1/execute";
      const headers = await signBrowserBridgeRequest({
        secret, method: "POST", path, ownerId: input.ownerId, body
      });
      try {
        const response = await fetchImpl(new URL(path, relayUrl.origin), {
          method: "POST",
          headers: { ...headers, "content-type": "application/json", accept: "application/json" },
          body,
          signal: AbortSignal.timeout(30_000),
          redirect: "error"
        });
        const declaredLength = Number(response.headers.get("content-length") || 0);
        if (declaredLength > MAX_RESPONSE_BYTES) return { ok: false, status: "response_too_large", reason: "browser_relay_response_too_large" };
        const raw = await response.text();
        if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
          return { ok: false, status: "response_too_large", reason: "browser_relay_response_too_large" };
        }
        if (!response.ok) return { ok: false, status: "relay_error", reason: "browser_relay_http_" + response.status };
        let result;
        try { result = JSON.parse(raw); } catch { return { ok: false, status: "invalid_response", reason: "browser_relay_invalid_json" }; }
        if (result?.status === "human_action_required") {
          return { ok: false, status: "human_action_required", reason: "browser_requires_human_action" };
        }
        if (result?.ok !== true || typeof result.content !== "string" || !result.content.trim() ||
            result.content.length > MAX_RESULT_TEXT || result.readOnly !== true) {
          return { ok: false, status: "invalid_response", reason: "browser_relay_result_failed_validation" };
        }
        const finalUrl = new URL(String(result.finalUrl || target.toString()));
        if (finalUrl.protocol !== "https:" || !allowedHosts.includes(finalUrl.hostname.toLowerCase()) ||
            finalUrl.username || finalUrl.password) {
          return { ok: false, status: "invalid_response", reason: "browser_relay_final_url_not_allowed" };
        }
        return {
          ok: true,
          status: "completed_read_only",
          result: { content: result.content, finalUrl: finalUrl.toString(), title: String(result.title || "").slice(0, 300) },
          runId: UUID.test(String(result.runId || "")) ? result.runId : null,
          steps: Number.isSafeInteger(result.steps) ? Math.max(0, Math.min(result.steps, 100)) : null
        };
      } catch (error) {
        return { ok: false, status: "relay_unavailable", reason: error instanceof Error && error.name === "TimeoutError" ? "browser_relay_timeout" : "browser_relay_unavailable" };
      }
    }
  };
  return client;
}
