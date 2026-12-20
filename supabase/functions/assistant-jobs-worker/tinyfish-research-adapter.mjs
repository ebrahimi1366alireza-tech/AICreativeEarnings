const SEARCH_URL = "https://api.search.tinyfish.ai";
const FETCH_URL = "https://api.fetch.tinyfish.ai";
const MAX_QUERY = 500;
const MAX_FETCH_URLS = 3;
const MAX_CONTEXT_CHARS = 12_000;

function cleanQuery(value) {
  return String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email omitted]")
    .replace(/\+\d{1,3}[\s().-]?(?:\d[\s().-]?){7,}\d/g, "[phone omitted]")
    .replace(/\b\d{10,16}\b/g, "[long number omitted]")
    .replace(/\b(?:password|passcode|api[_ -]?key|access[_ -]?token|private key|seed phrase|recovery phrase)\b\s*[:=]\s*[^\n]*/gi, "[sensitive detail omitted]")
    .replace(/(?:رمز\s*عبور|کلید\s*خصوصی|عبارت\s*بازیابی|سید\s*فریز|گذرنامه|پاسپورت|کد\s*ملی|شماره\s*ملی|آدرس\s*منزل)\s*[:：=]\s*[^\n]*/giu, "[اطلاعات حساس حذف شد]")
    .trim().slice(0, MAX_QUERY);
}

function safeResultUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch { return null; }
}

async function requestJson(url, init, fetchImpl, timeoutMs) {
  const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    const error = new Error("tinyfish_http_" + response.status);
    error.code = response.status === 429 ? "rate_limited" : response.status === 402 ? "wallet_payment_required" : response.status === 401 ? "invalid_api_key" : "provider_error";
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
    async searchAndFetch(query, { location = "", language = "" } = {}) {
      if (!configured) return { ok: false, status: this.status, reason: "tinyfish_not_authorized" };
      const safeQuery = cleanQuery(query);
      if (!safeQuery) return { ok: false, status: "needs_query", reason: "empty_research_query" };
      const rawLocation = String(location || "").trim();
      const rawLanguage = String(language || "").trim();
      const normalizedLocation = rawLocation.toUpperCase();
      const normalizedLanguage = rawLanguage.toLowerCase();
      if (!rawLocation && !rawLanguage) {
        return { ok: false, status: "needs_locale", reason: "research_locale_required" };
      }
      if ((rawLocation && !/^[A-Z]{2}$/.test(normalizedLocation)) ||
          (rawLanguage && !/^[a-z]{2}$/.test(normalizedLanguage))) {
        return { ok: false, status: "invalid_locale", reason: "research_locale_must_use_two_letter_codes" };
      }
      try {
        const searchUrl = new URL(SEARCH_URL);
        searchUrl.searchParams.set("query", safeQuery);
        if (normalizedLocation) searchUrl.searchParams.set("location", normalizedLocation);
        if (normalizedLanguage) searchUrl.searchParams.set("language", normalizedLanguage);
        searchUrl.searchParams.set("page", "0");
        const search = await requestJson(searchUrl, {
          method: "GET",
          headers: { "X-API-Key": apiKey, Accept: "application/json" }
        }, fetchImpl, 20_000);
        const candidates = (Array.isArray(search.results) ? search.results : [])
          .map(item => ({ title: String(item.title || "").slice(0, 240), snippet: String(item.snippet || "").slice(0, 900), url: safeResultUrl(item.url) }))
          .filter(item => item.url).slice(0, MAX_FETCH_URLS);
        if (!candidates.length) return { ok: true, status: "no_results", query: safeQuery, sources: [], context: "" };
        const fetched = await requestJson(FETCH_URL, {
          method: "POST",
          headers: { "X-API-Key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ urls: candidates.map(item => item.url), format: "markdown", ttl: 3600, per_url_timeout_ms: 20_000 })
        }, fetchImpl, 30_000);
        const fetchedByUrl = new Map((Array.isArray(fetched.results) ? fetched.results : []).map(item => [item.url, item]));
        let remaining = MAX_CONTEXT_CHARS;
        const sources = candidates.map(item => {
          const page = fetchedByUrl.get(item.url);
          const text = typeof page?.text === "string" ? page.text.slice(0, Math.min(4_000, remaining)) : "";
          remaining -= text.length;
          return { title: page?.title || item.title, url: item.url, snippet: item.snippet, content: text, fetchStatus: page ? "fetched" : "search_snippet_only" };
        });
        const context = sources.map((item, index) => [
          "[" + (index + 1) + "] " + item.title,
          "URL: " + item.url,
          item.content || item.snippet
        ].join("\n")).join("\n\n").slice(0, MAX_CONTEXT_CHARS);
        return { ok: true, status: "completed", query: safeQuery, sources: sources.map(({ title, url, fetchStatus }) => ({ title, url, fetchStatus })), context };
      } catch (error) {
        const code = typeof error?.code === "string" ? error.code : "request_failed";
        return { ok: false, status: code, reason: code };
      }
    }
  };
}
