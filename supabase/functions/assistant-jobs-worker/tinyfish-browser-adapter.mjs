const RUN_URL = "https://agent.tinyfish.ai/v1/automation/run";
const MAX_URL = 2_048;
const MAX_GOAL = 2_000;
const DEFAULT_TIMEOUT_MS = 75_000;
const MAX_DURATION_SECONDS = 60;

// This adapter is deliberately opt-in twice: deployment configuration and per-job
// owner approval. It never uses saved profiles or vault credentials.
const BLOCKED_GOAL_PATTERNS = [
  /\b(?:sign\s*in|log\s*in|login|sign\s*up|register|create\s+account|password|passcode|otp|captcha|kyc|identity|passport|upload\s+(?:a\s+)?(?:file|document)|submit|send|publish|post|comment|message|apply|purchase|buy|checkout|pay|payment|transfer|withdraw|redeem|claim\s+reward|connect\s+wallet|accept\s+(?:the\s+)?(?:terms|contract))\b/i,
  /(?:ورود|ثبت.?نام|رمز|گذرواژه|کد.?تأیید|کپچا|احراز.?هویت|گذرنامه|ارسال|ثبت.?نهایی|انتشار|پیام|درخواست.?کار|خرید|پرداخت|انتقال|برداشت|دریافت.?جایزه|اتصال.?کیف.?پول|پذیرش.?قرارداد)/u
];

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase().replace(/^\\[|\\]$/g, "");
    const localHost = host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" || host === "metadata";
    const ipLiteral = host.includes(":") || /^\\d{1,3}(?:\\.\\d{1,3}){3}$/.test(host);
    if (url.protocol !== "https:" || url.username || url.password || url.href.length > MAX_URL || localHost || ipLiteral) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function cleanGoal(value) {
  return String(value || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, MAX_GOAL);
}

export function createTinyFishBrowserClient(env, { fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const read = (name) => env?.get?.(name) || "";
  const apiKey = String(read("TINYFISH_API_KEY")).trim();
  const enabled = read("TINYFISH_BROWSER_ENABLED") === "true";
  const usageAuthorized = read("TINYFISH_BROWSER_USAGE_AUTHORIZED") === "true";
  const configured = Boolean(apiKey && enabled && usageAuthorized);

  return {
    status: configured ? "ready_requires_per_job_approval" : apiKey ? "authorization_required" : "not_connected",
    configured,
    async runReadOnly(input = {}) {
      if (!configured) return { ok: false, status: this.status, reason: "tinyfish_browser_not_authorized" };
      if (input.allowExternalProcessing !== true ||
          input.browserAutomationApproved !== true ||
          input.meteredBrowserUsageApproved !== true ||
          input.budgetApproved !== true ||
          input.readOnly !== true) {
        return { ok: false, status: "consent_required", reason: "explicit_read_only_browser_and_metered_usage_approval_required" };
      }
      const url = safeHttpsUrl(input.url);
      const goal = cleanGoal(input.goal);
      if (!url || !goal) return { ok: false, status: "invalid_input", reason: "https_url_and_goal_required" };
      if (BLOCKED_GOAL_PATTERNS.some(pattern => pattern.test(goal))) {
        return { ok: false, status: "human_approval_required", reason: "goal_contains_restricted_or_external_action" };
      }

      try {
        const response = await fetchImpl(RUN_URL, {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            url,
            goal,
            browser_profile: "lite",
            agent_config: { max_duration_seconds: MAX_DURATION_SECONDS },
            use_profile: false,
            use_vault: false
          }),
          signal: AbortSignal.timeout(timeoutMs)
        });
        if (!response.ok) {
          const status = response.status;
          return {
            ok: false,
            status: status === 402 ? "wallet_payment_required" : status === 429 ? "rate_limited" : status === 401 ? "invalid_api_key" : "provider_error",
            reason: "tinyfish_browser_http_" + status
          };
        }
        const data = await response.json();
        if (data?.status !== "COMPLETED" || !data?.result || typeof data.result !== "object") {
          return { ok: false, status: "run_not_completed", reason: "tinyfish_browser_run_not_completed", runId: data?.run_id || null };
        }
        return {
          ok: true,
          status: "completed",
          runId: data.run_id || null,
          steps: Number.isFinite(data.num_of_steps) ? data.num_of_steps : null,
          result: data.result
        };
      } catch (error) {
        return {
          ok: false,
          status: "request_failed",
          reason: error?.name === "TimeoutError" ? "tinyfish_browser_timeout" : "tinyfish_browser_request_failed"
        };
      }
    }
  };
}
