const RUN_URL = "https://agent.tinyfish.ai/v1/automation/run-sse";
const MAX_URL = 2_048;
const MAX_GOAL = 2_000;
const DEFAULT_TIMEOUT_MS = 75_000;

const BLOCKED_GOAL_PATTERNS = [
  /\b(?:sign\s*in|log\s*in|login|sign\s*up|register|create\s+account|password|passcode|otp|captcha|kyc|identity|passport|upload\s+(?:a\s+)?(?:file|document)|download|delete|remove|edit|modify|save|update|unsubscribe|follow|like|share|invite|submit|send|publish|post|comment|message|apply|purchase|buy|checkout|pay|payment|transfer|withdraw|redeem|claim\s+reward|connect\s+wallet|accept\s+(?:the\s+)?(?:terms|contract))\b/i,
  /(?:ورود|ثبت.?نام|رمز|گذرواژه|کد.?تأیید|کپچا|احراز.?هویت|گذرنامه|بارگیری|دانلود|حذف|ویرایش|ذخیره|به.?روزرسانی|دنبال.?کردن|اشتراک.?گذاری|دعوت|ارسال|ثبت.?نهایی|انتشار|پیام|درخواست.?کار|خرید|پرداخت|انتقال|برداشت|دریافت.?جایزه|اتصال.?کیف.?پول|پذیرش.?قرارداد)/u
];

function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    const localHost = host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" || host === "metadata";
    const ipLiteral = host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    const sensitiveQuery = [...url.searchParams.keys()].some(key => /^(?:access[_-]?token|api[_-]?key|auth(?:orization)?|password|passwd|secret|session(?:[_-]?id)?|signature|sig|refresh[_-]?token|token|key|credential|jwt|bearer|sid|code)$/i.test(key));
    if (url.protocol !== "https:" || url.username || url.password || url.href.length > MAX_URL || localHost || ipLiteral || sensitiveQuery) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function safeStreamingUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    const allowedHost = host === "stream.agent.tinyfish.ai" || /^tf-[a-z0-9-]+\.[a-z0-9-]+-tinyfish\.unikraft\.app$/.test(host);
    if (url.protocol !== "https:" || !allowedHost || url.username || url.password || url.port || url.href.length > MAX_URL) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function cleanGoal(value) {
  return String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email omitted]")
    .replace(/(?:\+|00)?[0-9۰-۹٠-٩][0-9۰-۹٠-٩\s().-]{7,}[0-9۰-۹٠-٩]/g, "[phone omitted]")
    .replace(/\b0x[a-f0-9]{40}\b|\bbc1[a-z0-9]{25,}\b|\bT[a-zA-Z0-9]{33}\b/gi, "[wallet address omitted]")
    .replace(/\b(?:password|passcode|api[_ -]?key|access[_ -]?token|private[_ -]?key|seed[_ -]?phrase|recovery[_ -]?phrase)\b\s*[:=]\s*[^\n]*/gi, "[sensitive detail omitted]")
    .replace(/(?:رمز\s*عبور|کلید\s*خصوصی|عبارت\s*بازیابی|گذرنامه|پاسپورت|کد\s*ملی)\s*[:：=]\s*[^\n]*/giu, "[اطلاعات حساس حذف شد]")
    .trim().slice(0, MAX_GOAL);
}

function parseSseBlock(block) {
  const dataLines = block.split(/\r?\n/).filter(line => line.startsWith("data:"));
  if (!dataLines.length) return null;
  const raw = dataLines.map(line => line.slice(5).trimStart()).join("\n");
  try { return JSON.parse(raw); } catch { return null; }
}

export function createTinyFishBrowserClient(env, { fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const read = (name) => env?.get?.(name) || "";
  const apiKey = String(read("TINYFISH_API_KEY")).trim();
  const enabled = read("TINYFISH_ENABLED") === "true";
  const hobbyConfirmed = read("TINYFISH_HOBBY_FREE_TIER_CONFIRMED") === "true";
  // TinyFish Browser/Agent is metered even on Hobby. Keep it disabled unless a separate paid-use flag is explicitly set.
  const browserPaidUsageApproved = read("TINYFISH_BROWSER_PAID_USAGE_APPROVED") === "true";
  const profileReuseEnabled = read("TINYFISH_PROFILE_REUSE_ENABLED") === "true";
  const profileId = String(read("TINYFISH_PROFILE_ID")).trim();
  const profileIdValid = /^prof_[a-zA-Z0-9_-]{8,128}$/.test(profileId);
  const configured = Boolean(apiKey && enabled && hobbyConfirmed && browserPaidUsageApproved);
  const freeTierOnlyBlocked = Boolean(apiKey && enabled && hobbyConfirmed && !browserPaidUsageApproved);

  return {
    status: configured ? "ready_requires_per_job_approval" : freeTierOnlyBlocked ? "free_tier_unavailable" : apiKey ? "authorization_required" : "not_connected",
    configured,
    async runReadOnly(input = {}) {
      if (!configured) return {
        ok: false,
        status: this.status,
        reason: freeTierOnlyBlocked ? "tinyfish_browser_is_metered_and_not_allowed_by_free_only_policy" : "tinyfish_browser_not_authorized"
      };
      if (input.allowExternalProcessing !== true ||
          input.browserAutomationApproved !== true ||
          input.meteredBrowserUsageApproved !== true ||
          input.budgetApproved !== true ||
          input.readOnly !== true) {
        return { ok: false, status: "consent_required", reason: "explicit_read_only_browser_and_metered_usage_approval_required" };
      }
      if (input.browserProfileUseApproved === true && !profileReuseEnabled) {
        return { ok: false, status: "profile_reuse_not_configured", reason: "saved_browser_profile_reuse_is_not_enabled_on_server" };
      }
      if (input.browserProfileUseApproved === true && profileId && !profileIdValid) {
        return { ok: false, status: "profile_reuse_not_configured", reason: "saved_browser_profile_configuration_invalid" };
      }
      const url = safeHttpsUrl(input.url);
      const goal = cleanGoal(input.goal);
      if (!url || !goal) return { ok: false, status: "invalid_input", reason: "https_url_and_goal_required" };
      if (BLOCKED_GOAL_PATTERNS.some(pattern => pattern.test(goal))) {
        return { ok: false, status: "human_approval_required", reason: "goal_contains_restricted_or_external_action" };
      }

      let runId = null;
      let complete = null;
      let previewPublished = false;
      let streamReader = null;
      let streamFinished = false;
      const publishPreview = async (previewUrl) => {
        if (typeof input.onStreamingUrl !== "function") return;
        previewPublished = Boolean(previewUrl);
        await input.onStreamingUrl({ url: previewUrl, runId });
      };

      try {
        const response = await fetchImpl(RUN_URL, {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json", Accept: "text/event-stream" },
          // TinyFish gates agent_config behind beta; omit it to avoid non-beta HTTP 403 responses.
          body: JSON.stringify({
            url,
            goal,
            browser_profile: "lite",
            use_profile: input.browserProfileUseApproved === true && profileReuseEnabled,
            ...(input.browserProfileUseApproved === true && profileReuseEnabled && profileId ? { profile_id: profileId } : {}),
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
        if (!response.body) return { ok: false, status: "provider_error", reason: "tinyfish_browser_stream_missing" };

        streamReader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamUrlRejected = false;
        let runIdMismatch = false;
        let started = false;

        const handleEvent = async (event) => {
          if (!event || typeof event !== "object") return;
          if (complete) { runIdMismatch = true; return; }
          if (event.type === "STARTED") {
            if (started || typeof event.run_id !== "string" || !event.run_id.trim()) {
              runIdMismatch = true;
              return;
            }
            started = true;
            runId = event.run_id;
            return;
          }
          if (typeof event.run_id === "string" && (!started || event.run_id !== runId)) {
            runIdMismatch = true;
            return;
          }
          if (event.type === "STREAMING_URL") {
            if (!started || !runId || event.run_id !== runId) {
              streamUrlRejected = true;
              return;
            }
            const previewUrl = safeStreamingUrl(event.streaming_url);
            if (!previewUrl) {
              streamUrlRejected = true;
              return;
            }
            await publishPreview(previewUrl);
          } else if (event.type === "COMPLETE") {
            if (!started || !runId || event.run_id !== runId) {
              runIdMismatch = true;
              return;
            }
            complete = event;
          }
        };

        while (true) {
          const { value, done } = await streamReader.read();
          buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
          let boundary;
          while ((boundary = /\r?\n\r?\n/.exec(buffer)) !== null) {
            const block = buffer.slice(0, boundary.index);
            buffer = buffer.slice(boundary.index + boundary[0].length);
            await handleEvent(parseSseBlock(block));
          }
          if (done) { streamFinished = true; break; }
        }
        if (buffer.trim()) await handleEvent(parseSseBlock(buffer));

        if (streamUrlRejected) return { ok: false, status: "provider_error", reason: "tinyfish_streaming_url_rejected" };
        if (runIdMismatch) return { ok: false, status: "provider_error", reason: "tinyfish_run_id_mismatch" };
        if (!complete || complete.status !== "COMPLETED" || !complete.result || typeof complete.result !== "object") {
          return { ok: false, status: complete?.status === "FAILED" ? "run_failed" : "run_not_completed", reason: "tinyfish_browser_run_not_completed", runId };
        }
        return {
          ok: true,
          status: "completed",
          runId,
          steps: Number.isFinite(complete.num_of_steps) ? complete.num_of_steps : null,
          result: complete.result
        };
      } catch (error) {
        return {
          ok: false,
          status: "request_failed",
          reason: error?.name === "TimeoutError" ? "tinyfish_browser_timeout" : "tinyfish_browser_request_failed"
        };
      } finally {
        if (streamReader && !streamFinished) {
          try { await streamReader.cancel(); } catch { /* The request may already have closed. */ }
        }
        if (runId && !complete) {
          try {
            await fetchImpl("https://agent.tinyfish.ai/v1/runs/" + encodeURIComponent(runId) + "/cancel", {
              method: "POST",
              headers: { "X-API-Key": apiKey, Accept: "application/json" },
              signal: AbortSignal.timeout(5000)
            });
          } catch { /* Best-effort cancellation prevents an abandoned SSE run from continuing to spend. */ }
        }
        if (previewPublished) {
          try { await publishPreview(null); } catch { /* The owner API also hides previews once the job stops running. */ }
        }
      }
    }
  };
}
