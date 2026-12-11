const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1_500;
const RETRYABLE_PROVIDER_STATUSES = new Set([429, 502, 503, 504]);
const MAX_RETRY_AFTER_MS = 30_000;

function getRetryDelayMs(response, attempt, retryDelayMs) {
  const retryAfter = response.headers?.get?.("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const retryAt = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(retryAt) && retryAt >= 0) return Math.min(MAX_RETRY_AFTER_MS, retryAt);
  }
  const baseDelay = response.status === 429 ? Math.max(retryDelayMs, 10_000) : Math.max(retryDelayMs, 5_000);
  return Math.min(MAX_RETRY_AFTER_MS, baseDelay * (attempt + 1));
}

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
  const configuredRetries = Number(config.maxRetries ?? DEFAULT_MAX_RETRIES);
  const maxRetries = Number.isFinite(configuredRetries)
    ? Math.min(2, Math.max(0, Math.floor(configuredRetries)))
    : DEFAULT_MAX_RETRIES;
  const configuredRetryDelay = Number(config.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
  const retryDelayMs = Number.isFinite(configuredRetryDelay)
    ? Math.min(3_000, Math.max(0, configuredRetryDelay))
    : DEFAULT_RETRY_DELAY_MS;
  const gatewayProviderOnly = Array.isArray(config.gatewayProviderOnly)
    ? [...new Set(config.gatewayProviderOnly.map((item) => String(item).trim()).filter((item) => /^[a-z0-9-]+$/.test(item)))]
    : [];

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

      const requestBody = {
        model,
        messages: [
          { role: "system", content: String(system) },
          { role: "user", content: String(user) }
        ],
        max_tokens: Math.min(2_000, Math.max(100, Number(maxTokens) || 900))
      };
      if (gatewayProviderOnly.length) {
        requestBody.providerOptions = { gateway: { only: gatewayProviderOnly } };
      }

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetchImpl(endpoint, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify(requestBody),
            signal: controller.signal
          });
          if (!response.ok) {
            if (attempt < maxRetries && RETRYABLE_PROVIDER_STATUSES.has(response.status)) {
              if (response.body) await response.body.cancel().catch(() => {});
              await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
              continue;
            }
            // Provider error bodies may contain sensitive diagnostics. Keep only a safe status code.
            return { ok: false, skipped: false, reason: "provider_http_error", status: response.status };
          }
          const payload = await response.json();
          const content = payload?.choices?.[0]?.message?.content;
          if (typeof content !== "string" || !content.trim()) {
            return { ok: false, skipped: false, reason: "empty_provider_response" };
          }
          return { ok: true, content: content.trim(), model };
        } catch (error) {
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
            continue;
          }
          return {
            ok: false,
            skipped: false,
            reason: error?.name === "AbortError" ? "provider_timeout" : "provider_request_failed"
          };
        } finally {
          clearTimeout(timeout);
        }
      }
      return { ok: false, skipped: false, reason: "provider_request_failed" };
    }
  };
}
