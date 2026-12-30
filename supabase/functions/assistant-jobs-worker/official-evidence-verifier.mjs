const OFFICIAL_SANCTIONS_HOSTS = new Set(["ofac.treasury.gov"]);
const MAX_RESPONSE_BYTES = 1_000_000;
const FETCH_TIMEOUT_MS = 7_000;

function normalizeText(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isAllowedOfficialUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" &&
      OFFICIAL_SANCTIONS_HOSTS.has(url.hostname.toLowerCase()) &&
      url.pathname === "/sanctions-programs-and-country-information" &&
      !url.username && !url.password && !url.port && !url.search && !url.hash;
  } catch {
    return false;
  }
}

async function readBoundedText(response, maxBytes) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes || !response.body) {
    try { await response.body?.cancel(); } catch {}
    return null;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        return null;
      }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch {}
    throw error;
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Fetches one narrowly allowlisted official OFAC page directly from the Worker.
 * This verifies source access and exact quote presence only; it never determines legal
 * applicability, sanctions scope, nationality eligibility, or an opportunity decision.
 */
export async function verifyOfficialSanctionsEvidence(input = {}, { fetchImpl } = {}) {
  const url = String(input.url || "");
  const quote = String(input.quote || "").trim();
  if (!isAllowedOfficialUrl(url)) {
    return { status: "rejected_source", independentlyFetched: false, quoteMatched: false, externalCalls: 0, reason: "source_not_allowlisted" };
  }
  if (quote.length < 24 || !/iran|iranian|ایران|ایرانی/i.test(quote)) {
    return { status: "insufficient_quote", independentlyFetched: false, quoteMatched: false, externalCalls: 0, reason: "quote_too_short_or_unscoped" };
  }
  // Never fall back to the Edge runtime's ambient fetch: it cannot pin the
  // validated DNS address to the TLS socket and therefore cannot safely
  // protect this outbound request against DNS rebinding/SSRF.
  if (typeof fetchImpl !== "function") {
    return {
      status: "native_transport_unavailable",
      independentlyFetched: false,
      quoteMatched: false,
      externalCalls: 0,
      reason: "connection_level_dns_pinning_transport_required"
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9", "User-Agent": "CreativeOps-Evidence-Checker/1.0" }
    });
    if (response.status !== 200 || response.redirected === true ||
        (response.url && !isAllowedOfficialUrl(response.url))) {
      try { await response.body?.cancel(); } catch {}
      return { status: "fetch_rejected", independentlyFetched: false, quoteMatched: false, externalCalls: 1, reason: "non_200_or_redirect" };
    }
    const contentType = String(response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!["text/html", "application/xhtml+xml", "text/plain"].includes(contentType)) {
      try { await response.body?.cancel(); } catch {}
      return { status: "fetch_rejected", independentlyFetched: false, quoteMatched: false, externalCalls: 1, reason: "unsupported_content_type" };
    }
    const body = await readBoundedText(response, MAX_RESPONSE_BYTES);
    if (!body) return { status: "fetch_rejected", independentlyFetched: false, quoteMatched: false, externalCalls: 1, reason: "empty_or_oversized_body" };
    const normalizedPage = normalizeText(body);
    const normalizedQuote = normalizeText(quote);
    const quoteMatched = normalizedQuote.length >= 24 && normalizedPage.includes(normalizedQuote);
    return {
      status: quoteMatched ? "official_page_quote_matched" : "official_page_quote_not_found",
      independentlyFetched: true,
      quoteMatched,
      externalCalls: 1,
      sourceHost: "ofac.treasury.gov",
      reason: quoteMatched ? "exact_quote_found_in_server_fetched_page" : "caller_quote_not_present_in_fetched_page"
    };
  } catch (error) {
    return {
      status: "fetch_unavailable",
      independentlyFetched: false,
      quoteMatched: false,
      externalCalls: 1,
      reason: error?.name === "AbortError" ? "fetch_timeout" : "fetch_failed"
    };
  } finally {
    clearTimeout(timeout);
  }
}
