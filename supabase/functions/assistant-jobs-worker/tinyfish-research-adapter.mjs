const SEARCH_URL = "https://api.search.tinyfish.ai";
const FETCH_URL = "https://api.fetch.tinyfish.ai";
const MAX_QUERY = 500;
const MAX_FETCH_URLS = 5;
const MAX_SEARCH_LOCATIONS = 5;
const MAX_CONTEXT_CHARS = 12_000;

function cleanQuery(value) {
  return String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email omitted]")
    .replace(/(?:\+|00)?[0-9۰-۹٠-٩][0-9۰-۹٠-٩\s().-]{7,}[0-9۰-۹٠-٩]/g, "[phone omitted]")
    .replace(/\b0x[a-f0-9]{40}\b|\bbc1[a-z0-9]{25,}\b|\bT[a-zA-Z0-9]{33}\b/gi, "[wallet address omitted]")
    .replace(/\b\d{10,16}\b/g, "[long number omitted]")
    .replace(/\b(?:password|passcode|api[_ -]?key|access[_ -]?token|private key|seed phrase|recovery phrase)\b\s*[:=]\s*[^\n]*/gi, "[sensitive detail omitted]")
    .replace(/(?:رمز\s*عبور|کلید\s*خصوصی|عبارت\s*بازیابی|سید\s*فریز|گذرنامه|پاسپورت|کد\s*ملی|شماره\s*ملی|آدرس\s*منزل)\s*[:：=]\s*[^\n]*/giu, "[اطلاعات حساس حذف شد]")
    .trim().slice(0, MAX_QUERY);
}

function matchesAllowedHost(value, allowedHost) {
  const expected = String(allowedHost || "").trim().toLowerCase().replace(/^www\./, "");
  if (!expected) return true;
  try {
    const candidate = new URL(value).hostname.toLowerCase().replace(/^www\./, "");
    return candidate === expected || candidate.endsWith("." + expected);
  } catch {
    return false;
  }
}

function safeResultUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const localHost = host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host === "metadata.google.internal" || host === "metadata";
    const ipLiteral = host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    const sensitiveQuery = [...url.searchParams.keys()].some(key =>
      /^(?:access[_-]?token|api[_-]?key|auth(?:orization)?|password|passwd|secret|session(?:[_-]?id)?|signature|sig|refresh[_-]?token|token|key|credential|jwt|bearer|sid|code|email|phone|mobile|user(?:name)?|account|address|awsaccesskeyid|googleaccessid|policy|x-amz-(?:signature|credential|security-token)|x-goog-signature)$/i.test(key)
    );
    if (url.protocol !== "https:" || url.username || url.password || localHost || ipLiteral || sensitiveQuery) return null;
    url.hash = "";
    return url.toString();
  } catch { return null; }
}

async function requestJson(url, init, fetchImpl, timeoutMs) {
  const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const freeAllowanceExhausted = response.status === 429 &&
      (payload?.details?.reason === "free_allowance_exhausted" ||
       payload?.error?.details?.reason === "free_allowance_exhausted");
    const error = new Error("tinyfish_http_" + response.status);
    error.code = freeAllowanceExhausted ? "free_quota_exhausted"
      : response.status === 429 ? "rate_limited"
      : response.status === 402 ? "wallet_payment_required"
      : response.status === 401 ? "invalid_api_key"
      : "provider_error";
    if (freeAllowanceExhausted) {
      const rawResetAt = payload?.details?.reset_at ?? payload?.details?.resetAt ??
        payload?.error?.details?.reset_at ?? payload?.error?.details?.resetAt;
      const resetTimestamp = typeof rawResetAt === "string" ? Date.parse(rawResetAt) : NaN;
      if (Number.isFinite(resetTimestamp) && resetTimestamp > Date.now()) {
        error.quotaResetAt = new Date(resetTimestamp).toISOString();
      }
    }
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfterSeconds = retryAfter;
    }
    throw error;
  }
  return await response.json();
}

export function createTinyFishResearchClient(env, { fetchImpl = fetch } = {}) {
  const read = (name) => env?.get?.(name) || "";
  const apiKey = read("TINYFISH_API_KEY").trim();
  const enabled = read("TINYFISH_ENABLED") === "true";
  const hobbyConfirmed = read("TINYFISH_HOBBY_FREE_TIER_CONFIRMED") === "true";
  const configured = Boolean(apiKey && enabled && hobbyConfirmed);

  return {
    status: configured ? "ready" : apiKey ? "authorization_required" : "not_connected",
    configured,
    async searchAndFetch(query, { location = "", language = "", evidenceUrls = [], allowedHost = "" } = {}) {
      if (!configured) return { ok: false, status: this.status, reason: "tinyfish_not_authorized" };
      const safeQuery = cleanQuery(query);
      if (!safeQuery) return { ok: false, status: "needs_query", reason: "empty_research_query" };
      const rawLocation = String(location || "").trim();
      const rawLanguage = String(language || "").trim();
      const locationCodes = rawLocation
        ? rawLocation.split(/[,;\s]+/).filter(Boolean).map(code => code.toUpperCase())
        : [];
      const normalizedLanguage = rawLanguage.toLowerCase();
      if (!locationCodes.length && !rawLanguage) {
        return { ok: false, status: "needs_locale", reason: "research_locale_required" };
      }
      if (locationCodes.length > MAX_SEARCH_LOCATIONS ||
          locationCodes.some(code => !/^[A-Z]{2}$/.test(code)) ||
          (rawLanguage && !/^[a-z]{2}$/.test(normalizedLanguage))) {
        return { ok: false, status: "invalid_locale", reason: "research_locale_must_use_two_letter_codes_and_at_most_five_countries" };
      }
      try {
        const searchLocations = locationCodes.length ? locationCodes : [""];
        const searchAttempts = [];
        for (const code of searchLocations) {
          try {
            const searchUrl = new URL(SEARCH_URL);
            searchUrl.searchParams.set("query", safeQuery);
            if (code) searchUrl.searchParams.set("location", code);
            if (normalizedLanguage) searchUrl.searchParams.set("language", normalizedLanguage);
            searchUrl.searchParams.set("page", "0");
            const search = await requestJson(searchUrl, {
              method: "GET",
              headers: { "X-API-Key": apiKey, Accept: "application/json" }
            }, fetchImpl, 20_000);
            const candidates = (Array.isArray(search.results) ? search.results : [])
              .map(item => ({
                title: String(item.title || "").slice(0, 240),
                snippet: String(item.snippet || "").slice(0, 900),
                url: safeResultUrl(item.url),
                location: code || null,
                evidenceField: null
              }))
              .filter(item => item.url && matchesAllowedHost(item.url, allowedHost));
            searchAttempts.push({ status: "fulfilled", value: candidates });
          } catch (reason) {
            searchAttempts.push({ status: "rejected", reason });
            if (reason?.code === "free_quota_exhausted") break;
          }
        }
        const exhaustedSearchQuota = searchAttempts.find(item =>
          item.status === "rejected" && item.reason?.code === "free_quota_exhausted"
        );
        if (exhaustedSearchQuota) throw exhaustedSearchQuota.reason;
        const successfulSearches = searchAttempts.filter(item => item.status === "fulfilled").map(item => item.value);
        const searchErrorCount = searchAttempts.length - successfulSearches.length;
        const suppliedEvidenceSeen = new Set();
        const suppliedEvidence = (Array.isArray(evidenceUrls) ? evidenceUrls : [])
          .map(item => ({
            title: "Provided evidence: " + String(item?.field || "source").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32),
            snippet: "",
            url: safeResultUrl(item?.url),
            location: null,
            evidenceField: /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(String(item?.field || "")) ? String(item.field) : null
          }))
          .filter(item => {
            if (!item.url || !item.evidenceField || !matchesAllowedHost(item.url, allowedHost) || suppliedEvidenceSeen.has(item.url)) return false;
            suppliedEvidenceSeen.add(item.url);
            return true;
          })
          .slice(0, MAX_FETCH_URLS);
        if (!successfulSearches.length && !suppliedEvidence.length) {
          throw searchAttempts.find(item => item.status === "rejected")?.reason || new Error("tinyfish_search_failed");
        }
        const candidates = suppliedEvidence.slice();
        const seenUrls = new Set(candidates.map(item => item.url));
        for (let index = 0; candidates.length < MAX_FETCH_URLS; index += 1) {
          let addedAtThisDepth = false;
          for (const regionalResults of successfulSearches) {
            const item = regionalResults[index];
            if (!item || seenUrls.has(item.url)) continue;
            seenUrls.add(item.url);
            candidates.push(item);
            addedAtThisDepth = true;
            if (candidates.length >= MAX_FETCH_URLS) break;
          }
          if (!addedAtThisDepth) break;
        }
        if (!candidates.length) return { ok: true, status: searchErrorCount ? "partial_no_results" : "no_results", query: safeQuery, sources: [], context: "", searchErrorCount };
        const fetched = await requestJson(FETCH_URL, {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ urls: candidates.map(item => item.url), format: "markdown", ttl: 3600, per_url_timeout_ms: 20_000 })
        }, fetchImpl, 30_000);
        const fetchedByUrl = new Map((Array.isArray(fetched.results) ? fetched.results : []).map(item => [item.url, item]));
        let remaining = MAX_CONTEXT_CHARS;
        const sources = candidates.map(item => {
          const page = fetchedByUrl.get(item.url);
          const text = typeof page?.text === "string" ? page.text.slice(0, Math.min(8_000, remaining)) : "";
          remaining -= text.length;
          return {
            title: page?.title || item.title,
            url: item.url,
            snippet: item.snippet,
            content: text,
            location: item.location,
            fetchStatus: page ? "fetched" : item.evidenceField ? "fetch_failed" : "search_snippet_only",
            ...(item.evidenceField ? { evidenceField: item.evidenceField } : {})
          };
        });
        const context = sources.map((item, index) => [
          "[" + (index + 1) + "] " + item.title,
          item.evidenceField ? "Evidence field: " + item.evidenceField : "",
          "Region: " + (item.location || "language-inferred"),
          "URL: " + item.url,
          item.content || item.snippet
        ].filter(Boolean).join("\n")).join("\n\n").slice(0, MAX_CONTEXT_CHARS);
        return { ok: true, status: searchErrorCount ? "partial_results" : "completed", query: safeQuery, searchErrorCount, sources: sources.map(({ title, url, fetchStatus, location, evidenceField, content }) => ({
          title, url, fetchStatus, location, content, ...(evidenceField ? { evidenceField } : {})
        })), context };
      } catch (error) {
        const code = typeof error?.code === "string" ? error.code : "request_failed";
        return {
          ok: false,
          status: code,
          reason: code,
          ...(typeof error?.quotaResetAt === "string" ? { quotaResetAt: error.quotaResetAt } : {}),
          ...(Number.isFinite(error?.retryAfterSeconds) ? { retryAfterSeconds: error.retryAfterSeconds } : {})
        };
      }
    }
  };
}
