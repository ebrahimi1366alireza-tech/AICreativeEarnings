const MAX_URLS = 5;
const MAX_BYTES_PER_PAGE = 1_000_000;
const MAX_TEXT_PER_PAGE = 8_000;
const APPROVED_PUBLIC_ROOTS = new Set([
  "taskmarket.dev", "viral.app", "upwork.com", "www.upwork.com",
  "fiverr.com", "www.fiverr.com", "freelancer.com", "www.freelancer.com",
  "contra.com", "www.contra.com", "peopleperhour.com", "www.peopleperhour.com",
  "remotasks.com", "www.remotasks.com", "outlier.ai", "www.outlier.ai",
  "clickworker.com", "www.clickworker.com", "appen.com", "www.appen.com",
  "telusinternational.com", "www.telusinternational.com", "prolific.com", "www.prolific.com",
  "usertesting.com", "www.usertesting.com", "utest.com", "www.utest.com",
  "oneforma.com", "www.oneforma.com", "crowdgen.com", "www.crowdgen.com", "dataannotation.tech", "www.dataannotation.tech"
]);
const ALLOWED_FIELDS = new Set([
  "country", "citizenship", "sanctions", "kyc", "phoneVerification",
  "payout", "minimum", "fee", "entryCost", "asset", "network",
  "provider", "withdrawalRoute"
]);

function normalizedHost(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    const ip = host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    const local = host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" || host === "metadata";
    return url.protocol === "https:" && host && !url.username && !url.password &&
      !url.port && !ip && !local ? host : "";
  } catch {
    return "";
  }
}

function isSupportedContentType(value) {
  const mime = String(value || "").split(";")[0].trim().toLowerCase();
  return ["text/html", "text/plain", "application/xhtml+xml"].includes(mime);
}

function allowedHost(host, root) {
  // Exact host matching avoids implicitly trusting arbitrary delegated subdomains.
  return Boolean(host && root && host === root);
}

function safeUrl(value, rootHost) {
  try {
    const url = new URL(String(value || ""));
    const host = normalizedHost(url.toString());
    if (!host || !allowedHost(host, rootHost)) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function publicSourceUrl(url) {
  const safe = new URL(url.toString());
  safe.search = "";
  safe.hash = "";
  return safe.toString();
}

async function readBounded(response) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_BYTES_PER_PAGE || !response.body) {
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
      if (total > MAX_BYTES_PER_PAGE) {
        await reader.cancel();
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

function plainText(value) {
  return String(value || "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT_PER_PAGE);
}

/**
 * Fetches only explicitly supplied policy/evidence URLs on the listing's own
 * HTTPS domain. No search provider, API key, paid service, or external model.
 * This is source retrieval for human review, not eligibility verification.
 */
export async function fetchOfficialEvidence({ sourceUrl = "", evidenceByField = {} } = {}, {
  fetchImpl,
  timeoutMs = 7_000,
  allowedRootHosts = APPROVED_PUBLIC_ROOTS
} = {}) {
  const sourceHost = normalizedHost(sourceUrl);
  if (!sourceHost) {
    return { status: "source_host_invalid", sources: [], externalCalls: 0 };
  }
  const reviewedRoots = allowedRootHosts instanceof Set ? allowedRootHosts : new Set(allowedRootHosts || []);
  const rootHost = [...reviewedRoots].find(root => allowedHost(sourceHost, String(root).toLowerCase()));
  if (!rootHost) {
    return { status: "source_host_not_allowlisted", sources: [], externalCalls: 0 };
  }
  const entries = Object.entries(evidenceByField || {})
    .filter(([field, value]) => ALLOWED_FIELDS.has(field) && typeof value === "string" && value.trim())
    .slice(0, MAX_URLS);
  if (!entries.length) {
    return { status: "no_official_urls_provided", sources: [], externalCalls: 0 };
  }
  // Never fall back to ambient fetch. Only a separately reviewed transport
  // that pins the validated DNS address to the TLS socket may perform requests.
  if (typeof fetchImpl !== "function") {
    return {
      status: "native_transport_unavailable",
      reason: "connection_level_dns_pinning_unavailable_in_edge_runtime",
      sources: [],
      externalCalls: 0
    };
  }

  const sources = [];
  let externalCalls = 0;
  for (const [field, value] of entries) {
    let url = safeUrl(value, rootHost);
    if (!url) {
      sources.push({ title: "Provided evidence: " + field, url: null, content: "", fetchStatus: "rejected_source", evidenceField: field });
      continue;
    }
    let response = null;
    let failure = "fetch_failed";
    try {
      for (let redirects = 0; redirects <= 3; redirects += 1) {
        externalCalls += 1;
        response = await fetchImpl(url.toString(), {
          method: "GET",
          redirect: "manual",
          headers: { Accept: "text/html,text/plain,application/xhtml+xml" },
          signal: AbortSignal.timeout(timeoutMs)
        });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get("location");
        try { await response.body?.cancel(); } catch {}
        const redirected = location ? safeUrl(new URL(location, url).toString(), rootHost) : null;
        if (!redirected || redirects === 3) {
          response = null;
          failure = "redirect_rejected";
          break;
        }
        url = redirected;
      }
      if (!response || !response.ok) {
        try { await response?.body?.cancel(); } catch {}
        sources.push({ title: "Provided evidence: " + field, url: publicSourceUrl(url), content: "", fetchStatus: failure, evidenceField: field });
        continue;
      }
      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (!isSupportedContentType(contentType)) {
        try { await response.body?.cancel(); } catch {}
        sources.push({ title: "Provided evidence: " + field, url: publicSourceUrl(url), content: "", fetchStatus: "unsupported_content_type", evidenceField: field });
        continue;
      }
      const body = await readBounded(response);
      if (body === null) {
        sources.push({ title: "Provided evidence: " + field, url: publicSourceUrl(url), content: "", fetchStatus: "response_too_large_or_empty", evidenceField: field });
        continue;
      }
      sources.push({
        title: "Official policy evidence: " + field,
        url: publicSourceUrl(url),
        content: plainText(body),
        fetchStatus: "fetched",
        evidenceField: field
      });
    } catch {
      sources.push({ title: "Provided evidence: " + field, url: publicSourceUrl(url), content: "", fetchStatus: "fetch_failed", evidenceField: field });
    }
  }
  const fetched = sources.filter(item => item.fetchStatus === "fetched").length;
  return {
    status: fetched ? fetched === sources.length ? "completed" : "partial_results" : "no_pages_fetched",
    sources,
    externalCalls
  };
}
