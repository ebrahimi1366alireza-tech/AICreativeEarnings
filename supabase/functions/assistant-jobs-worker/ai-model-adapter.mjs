const DEFAULT_TIMEOUT_MS = 20_000;

function normalizeEndpoint(baseUrl) {
  let raw = String(baseUrl || "").trim();
  if (!raw) throw new Error("AI_MODEL_BASE_URL is required.");
  // Accept a bare public host/path, but always force HTTPS. Explicit HTTP remains rejected.
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = "https://" + raw;
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("AI_MODEL_BASE_URL must use HTTPS.");
  if (url.username || url.password) throw new Error("Credentials must not be embedded in AI_MODEL_BASE_URL.");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const privateIpv4 = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || privateIpv4 || host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    throw new Error("AI_MODEL_BASE_URL must use a public HTTPS host.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = /\/chat\/completions$/i.test(path) ? path : path + "/chat/completions";
  url.search = "";
  url.hash = "";
  return url.toString();
}

/**
 * Creates a server-side OpenAI-compatible chat client.
 * No request is made unless enabled is explicitly true and all credentials exist.
 * The API key must come from a server-side secret, never from a browser form or Git.
 */
export function createAssistantModelClient(config = {}, fetchImpl = fetch) {
  const enabled = config.enabled === true;
  const apiKey = String(config.apiKey || "").trim();
  const model = String(config.model || "").trim();
  const baseUrl = String(config.baseUrl || "").trim();
  const timeoutMs = Math.min(60_000, Math.max(1_000, Number(config.timeoutMs) || DEFAULT_TIMEOUT_MS));

  let endpoint = "";
  let configurationError = "";
  if (enabled) {
    if (!apiKey || !model || !baseUrl) configurationError = "missing_server_configuration";
    else {
      try { endpoint = normalizeEndpoint(baseUrl); }
      catch { configurationError = "invalid_model_endpoint"; }
    }
  }

  return {
    enabled: enabled && !configurationError,
    status: !enabled ? "disabled" : configurationError ? "not_configured" : "ready",
    reason: !enabled ? "AI_ASSISTANTS_ENABLED is not true." : configurationError,
    async complete({ system, user, maxTokens = 900 } = {}) {
      if (!enabled || configurationError) {
        return { ok: false, skipped: true, reason: !enabled ? "disabled" : configurationError };
      }
      if (!String(system || "").trim() || !String(user || "").trim()) {
        return { ok: false, skipped: true, reason: "empty_prompt" };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: String(system) },
              { role: "user", content: String(user) }
            ],
            max_tokens: Math.min(2_000, Math.max(100, Number(maxTokens) || 900))
          }),
          signal: controller.signal
        });
        if (!response.ok) {
          const rawBody = await response.text();
          let payload = null;
          try { payload = JSON.parse(rawBody); } catch { /* bounded plain-text diagnostic */ }
          const providerMessage = String(
            payload?.error?.message || payload?.[0]?.error?.message || rawBody || "Provider returned a non-success HTTP response."
          ).replace(apiKey, "[REDACTED]").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]").replace(/[\\u0000-\\u001F]/g, " ").replace(/\\s+/g, " ").slice(0, 500);
          return { ok: false, skipped: false, reason: "provider_http_error", status: response.status, providerMessage };
        }
        const payload = await response.json();
        const content = payload?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
          return { ok: false, skipped: false, reason: "empty_provider_response" };
        }
        return { ok: true, content: content.trim(), model };
      } catch (error) {
        return {
          ok: false,
          skipped: false,
          reason: error?.name === "AbortError" ? "provider_timeout" : "provider_request_failed"
        };
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}
