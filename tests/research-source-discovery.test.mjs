import test from "node:test";
import assert from "node:assert/strict";
import { discoverResearchSources, createResearchSourceProvider } from "../supabase/functions/assistant-jobs-worker/research-source-discovery.mjs";

test("discovers multilingual Wikipedia and Crossref sources without credentials", async () => {
  const requests = [];
  const fetchImpl = async url => {
    requests.push(String(url));
    if (String(url).includes("wikipedia.org")) {
      return {
        ok: true,
        async json() {
          return { query: { pages: [
            { title: "هوش مصنوعی", fullurl: "https://fa.wikipedia.org/wiki/هوش_مصنوعی", extract: "شرح کوتاه درباره هوش مصنوعی." },
            { title: "Unsafe", fullurl: "http://example.com/unsafe", extract: "must be skipped" }
          ] } };
        }
      };
    }
    return {
      ok: true,
      async json() {
        return { message: { items: [{
          DOI: "10.1234/example",
          title: ["A research paper"],
          published: { "date-parts": [[2024]] },
          URL: "https://publisher.example/paper",
          author: [{ given: "A.", family: "Researcher" }],
          abstract: "<jats:p>Useful <jats:italic>evidence</jats:italic></jats:p>"
        }] } };
      }
    };
  };
  const result = await discoverResearchSources({ query: "هوش مصنوعی", fetchImpl, limit: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.language, "fa");
  const arabic = await discoverResearchSources({ query: "الذكاء الاصطناعي", fetchImpl: async url => ({ ok: true, async json() { return String(url).includes("wikipedia.org") ? { query: { pages: [] } } : { results: [] }; } }) });
  assert.equal(arabic.language, "ar");
  assert.equal(result.sources.length, 2);
  assert.ok(requests.some(url => url.startsWith("https://fa.wikipedia.org/")));
  assert.ok(requests.some(url => url.startsWith("https://api.crossref.org/")));
  assert.ok(result.sources.every(source => source.url.startsWith("https://")));
  assert.equal(result.sources[1].snippet.includes("Useful evidence"), true);
});

test("keeps Crossref results when Wikipedia is unavailable", async () => {
  const fetchImpl = async url => {
    if (String(url).includes("wikipedia.org")) throw new Error("network unavailable");
    return {
      ok: true,
      async json() {
        return { message: { items: [{
          DOI: "10.5678/fallback",
          title: ["Crossref fallback paper"],
          published: { "date-parts": [[2023]] },
          URL: "https://publisher.example/fallback",
          author: [{ given: "B.", family: "Author" }],
          abstract: "Fallback scholarly excerpt."
        }] } };
      }
    };
  };
  const result = await discoverResearchSources({ query: "AI evaluation methods", fetchImpl });
  assert.equal(result.ok, true);
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].provider, "Crossref");
});

test("redacts direct personal identifiers even when called outside the task router", async () => {
  const observed = [];
  const fetchImpl = async url => {
    const parsed = new URL(String(url));
    observed.push(parsed.searchParams.get("gsrsearch") || parsed.searchParams.get("query.bibliographic") || "");
    if (parsed.hostname.endsWith("wikipedia.org")) {
      return { ok: true, async json() { return { query: { pages: [{ title: "AI", fullurl: "https://en.wikipedia.org/wiki/AI", extract: "AI overview." }] } }; } };
    }
    return { ok: true, async json() { return { message: { items: [] } }; } };
  };
  const result = await discoverResearchSources({
    query: "Research AI methods private@example.com +374 00 123456. My name is Alireza and my address is private.",
    fetchImpl
  });
  assert.equal(result.ok, true);
  assert.ok(observed.every(query => !/private@example\\.com|\\+374 00 123456|Alireza|private address/i.test(query)));
});

test("fails closed when both public research providers are unavailable", async () => {
  const result = await discoverResearchSources({
    query: "A sufficiently specific research topic",
    fetchImpl: async () => { throw new Error("network unavailable"); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "public_research_sources_unavailable");
  assert.deepEqual(result.sources, []);
});

test("does not make requests for an empty or too-short query", async () => {
  let calls = 0;
  const result = await discoverResearchSources({ query: "  ", fetchImpl: async () => { calls += 1; return { ok: true, async json() { return {}; } }; } });
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test("provider exposes a ready search interface for the worker", async () => {
  const provider = createResearchSourceProvider(async () => ({ ok: true, async json() { return { query: { pages: [{ title: "AI", fullurl: "https://en.wikipedia.org/wiki/AI", extract: "AI." }] } }; } }));
  assert.equal(provider.status, "ready");
  const result = await provider.search({ query: "artificial intelligence" });
  assert.equal(result.ok, true);
});
