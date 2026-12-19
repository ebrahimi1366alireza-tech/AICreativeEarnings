function inferWikiLanguage(query, requestedLanguage) {
  const requested = String(requestedLanguage || "").trim().toLowerCase();
  const aliases = {
    persian: "fa", farsi: "fa", فارسی: "fa",
    english: "en", arabic: "ar", armenian: "hy", turkish: "tr",
    russian: "ru", german: "de", french: "fr", spanish: "es",
    japanese: "ja", korean: "ko", chinese: "zh", portuguese: "pt", "português": "pt",
    italian: "it", dutch: "nl", polish: "pl", ukrainian: "uk", hindi: "hi",
    bengali: "bn", indonesian: "id", vietnamese: "vi", thai: "th",
    swedish: "sv", norwegian: "no", finnish: "fi", greek: "el", hebrew: "he", urdu: "ur",
    "العربية": "ar", "Հայերեն": "hy", "türkçe": "tr", "русский": "ru", "deutsch": "de",
    "français": "fr", "español": "es", "日本語": "ja", "한국어": "ko", "中文": "zh",
    "हिन्दी": "hi", "বাংলা": "bn", "ไทย": "th", "עברית": "he", "اردو": "ur",
    "italiano": "it", "nederlands": "nl", "polski": "pl", "українська": "uk", "português": "pt"
  };
  const normalized = aliases[requested] || requested.split(/[-_]/)[0];
  if (/^[a-z]{2,3}$/.test(normalized)) return normalized;
  if (/[پچژگکی]/u.test(query)) return "fa";
  if (/[\u0600-\u06FF]/u.test(query)) return "ar";
  if (/[\u0530-\u058F]/u.test(query)) return "hy";
  if (/[\u0400-\u04FF]/u.test(query)) return "ru";
  if (/[\u3040-\u30FF]/u.test(query)) return "ja";
  if (/[\uAC00-\uD7AF]/u.test(query)) return "ko";
  if (/[\u4E00-\u9FFF]/u.test(query)) return "zh";
  if (/[\u0900-\u097F]/u.test(query)) return "hi";
  if (/[\u0980-\u09FF]/u.test(query)) return "bn";
  if (/[\u0E00-\u0E7F]/u.test(query)) return "th";
  if (/[\u0590-\u05FF]/u.test(query)) return "he";
  if (/[\u0370-\u03FF]/u.test(query)) return "el";
  return "en";
}

function reconstructAbstract(index) {
  if (!index || typeof index !== "object" || Array.isArray(index)) return "";
  const words = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) {
      if (Number.isInteger(position) && position >= 0 && position < 12000) words[position] = word;
    }
  }
  return words.filter(Boolean).join(" ").slice(0, 1200);
}

function safeText(value, maxLength = 1100) {
  return String(value || "")
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function readJson(fetchImpl, url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": "CreativeOps-AI-Earnings/1.0" },
      signal: controller.signal
    });
    if (!response || !response.ok) throw new Error("public_source_unavailable");
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function searchWikipedia({ query, language, limit, fetchImpl }) {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "0",
    gsrlimit: String(limit),
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    exchars: "1200",
    inprop: "url",
    format: "json",
    formatversion: "2"
  });
  const url = "https://" + language + ".wikipedia.org/w/api.php?" + params.toString();
  const data = await readJson(fetchImpl, url);
  const pages = Array.isArray(data?.query?.pages) ? data.query.pages : [];
  return pages.map(page => {
    const pageUrl = safeUrl(page.fullurl);
    if (!pageUrl || !page.title) return null;
    return {
      provider: "Wikipedia",
      type: "encyclopedia",
      title: safeText(page.title, 300),
      url: pageUrl,
      snippet: safeText(page.extract, 900),
      language,
      publishedYear: null
    };
  }).filter(Boolean);
}

function stripMarkup(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchCrossref({ query, limit, fetchImpl }) {
  const params = new URLSearchParams({
    "query.bibliographic": query,
    rows: String(limit),
    select: "DOI,title,author,published,published-print,published-online,URL,abstract,container-title,type"
  });
  const data = await readJson(fetchImpl, "https://api.crossref.org/works?" + params.toString());
  const works = Array.isArray(data?.message?.items) ? data.message.items : [];
  return works.map(work => {
    const doi = String(work.DOI || "").trim();
    const doiUrl = doi ? safeUrl("https://doi.org/" + doi) : null;
    const workUrl = doiUrl || safeUrl(work.URL);
    const titleValue = Array.isArray(work.title) ? work.title[0] : work.title;
    if (!workUrl || !titleValue) return null;
    const authors = Array.isArray(work.author)
      ? work.author.slice(0, 4).map(author => [author?.given, author?.family].filter(Boolean).join(" ")).filter(Boolean)
      : [];
    const date = work.published?.["date-parts"]?.[0] ||
      work["published-print"]?.["date-parts"]?.[0] ||
      work["published-online"]?.["date-parts"]?.[0] || [];
    const year = Number.isInteger(date[0]) ? date[0] : null;
    const journal = Array.isArray(work["container-title"]) ? work["container-title"][0] : "";
    const abstract = stripMarkup(work.abstract);
    const authorText = authors.length ? "Authors: " + authors.join(", ") + ". " : "";
    const yearText = year ? "Year: " + year + ". " : "";
    const journalText = journal ? "Publication: " + journal + ". " : "";
    return {
      provider: "Crossref",
      type: "scholarly",
      title: safeText(titleValue, 300),
      url: workUrl,
      snippet: safeText(authorText + yearText + journalText + abstract, 1100),
      language: null,
      publishedYear: year
    };
  }).filter(Boolean);
}

/**
 * Free public-source discovery. Sends only a sanitized research query to
 * Wikimedia and Crossref; it never sends account identifiers or credentials.
 */
export async function discoverResearchSources({ query, language, limit = 8, fetchImpl = fetch } = {}) {
  const safeQuery = String(query || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email omitted]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone omitted]")
    .replace(/\b(?:0x[a-f0-9]{40}|T[a-zA-Z0-9]{33}|bc1[a-z0-9]{11,}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/gi, "[wallet omitted]")
    .replace(/\b(?:passport|national id|residence permit|identity number)\s*(?:number|no\.?)?\s*[:#-]?\s*[a-z0-9-]{5,}\b/gi, "[identity omitted]")
    .replace(/\b\d{10,}\b/g, "[long number omitted]")
    .replace(/[\u06F0-\u06F9]{10,}/g, "[long number omitted]")
    .replace(/\b(?:my name is|my address is|my home address is|I live at|I reside at)\b[^\n]*/gi, "[personal detail omitted]")
    .replace(/(?:اسم من|نام من|آدرس من|نشانی من|نشانی منزل من|محل سکونت من)\s*[:：=]?\s*[^\n]*/giu, "[اطلاعات شخصی حذف شد]")
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
  if (safeQuery.length < 3 || typeof fetchImpl !== "function") {
    return { ok: false, reason: "research_query_missing", sources: [] };
  }

  const maxSources = Number.isInteger(limit) ? Math.max(1, Math.min(8, limit)) : 8;
  const sourceLimit = Math.max(1, Math.min(5, maxSources));
  const wikiLanguage = inferWikiLanguage(safeQuery, language);
  const results = await Promise.allSettled([
    searchWikipedia({ query: safeQuery, language: wikiLanguage, limit: sourceLimit, fetchImpl }),
    searchCrossref({ query: safeQuery, limit: sourceLimit, fetchImpl })
  ]);
  const wikipediaSources = results[0].status === "fulfilled" && Array.isArray(results[0].value) ? results[0].value : [];
  const scholarlySources = results[1].status === "fulfilled" && Array.isArray(results[1].value) ? results[1].value : [];
  const sources = [];
  for (let index = 0; index < Math.max(wikipediaSources.length, scholarlySources.length); index += 1) {
    if (wikipediaSources[index]) sources.push(wikipediaSources[index]);
    if (scholarlySources[index]) sources.push(scholarlySources[index]);
  }
  const unique = [];
  const seen = new Set();
  for (const source of sources) {
    const key = source.url.toLowerCase().replace(/\/+$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(source);
    if (unique.length >= maxSources) break;
  }
  return {
    ok: unique.length > 0,
    reason: unique.length ? null : "public_research_sources_unavailable",
    language: wikiLanguage,
    retrievedAt: new Date().toISOString(),
    sources: unique
  };
}

export function createResearchSourceProvider(fetchImpl = fetch) {
  return {
    status: typeof fetchImpl === "function" ? "ready" : "not_connected",
    async search(args) {
      return discoverResearchSources({ ...args, fetchImpl });
    }
  };
}
