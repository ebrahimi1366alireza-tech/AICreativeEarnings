import test from "node:test";
import assert from "node:assert/strict";
import { createTinyFishResearchClient } from "../supabase/functions/assistant-jobs-worker/tinyfish-research-adapter.mjs";

const env = (values) => ({ get: (key) => values[key] || "" });

test("TinyFish remains disabled unless API key, enabled flag and verified Hobby tier are all present", async () => {
  const client = createTinyFishResearchClient(env({ TINYFISH_API_KEY: "secret", TINYFISH_ENABLED: "true" }));
  assert.equal(client.status, "authorization_required");
  assert.equal((await client.searchAndFetch("public research topic")).reason, "tinyfish_not_authorized");
});

test("TinyFish searches and fetches at most five public HTTPS pages", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith("https://api.search.tinyfish.ai")) return new Response(JSON.stringify({
      results: [
        { title: "One", snippet: "First", url: "https://one.example/a" },
        { title: "Two", snippet: "Second", url: "https://two.example/b" },
        { title: "Three", snippet: "Third", url: "https://three.example/c" },
        { title: "Four", snippet: "Fourth", url: "https://four.example/d" },
        { title: "Five", snippet: "Fifth", url: "https://five.example/e" },
        { title: "Unsafe", url: "http://unsafe.example/" }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({
      results: calls.at(-1).init.body && [
        { url: "https://one.example/a", title: "One", text: "Page one text" },
        { url: "https://two.example/b", title: "Two", text: "Page two text" },
        { url: "https://three.example/c", title: "Three", text: "Page three text" },
        { url: "https://four.example/d", title: "Four", text: "Page four text" },
        { url: "https://five.example/e", title: "Five", text: "Page five text" }
      ], errors: []
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl });
  const result = await client.searchAndFetch("public research topic", { location: "AM", language: "en" });
  assert.equal(result.ok, true);
  assert.equal(result.sources.length, 5);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.headers["X-API-Key"], "test-key");
  assert.equal(JSON.parse(calls[1].init.body).urls.length, 5);
  assert.match(result.context, /Page one text/);
});

test("TinyFish fetches only safe supplied evidence URLs and preserves field provenance", async () => {
  let fetchedUrls = [];
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url, init = {}) => {
    if (String(url).startsWith("https://api.search.tinyfish.ai")) {
      return new Response(JSON.stringify({ results: [
        { title: "Search result", url: "https://search.example/terms", snippet: "Public terms" }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    fetchedUrls = JSON.parse(init.body).urls;
    return new Response(JSON.stringify({
      results: fetchedUrls.map(value => ({ url: value, title: "Fetched " + value, text: "Public evidence content" }))
    }), { status: 200, headers: { "content-type": "application/json" } });
  } });
  const result = await client.searchAndFetch("official platform eligibility", {
    language: "en",
    evidenceUrls: [
      { field: "unsafe", url: "https://official.example/payout?token=secret" },
      { field: "signed", url: "https://official.example/terms?X-Amz-Signature=secret" },
      { field: "personal", url: "https://official.example/terms?email=user@example.com" },
      { field: "local", url: "https://127.0.0.1/private" },
      { field: "kyc", url: "https://official.example/kyc" },
      { field: "payout", url: "https://official.example/payout" },
      { field: "kycDuplicate", url: "https://official.example/kyc" }
    ]
  });
  assert.equal(result.ok, true);
  assert.deepEqual(fetchedUrls, [
    "https://official.example/kyc",
    "https://official.example/payout",
    "https://search.example/terms"
  ]);
  assert.deepEqual(result.sources.filter(source => source.evidenceField).map(source => source.evidenceField), ["kyc", "payout"]);
  assert.equal(result.sources.find(source => source.evidenceField === "kyc").fetchStatus, "fetched");
});

test("TinyFish labels supplied evidence as fetch_failed when the provider returns no page", async () => {
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url) => {
    if (String(url).startsWith("https://api.search.tinyfish.ai")) {
      return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ results: [], errors: [{ url: "https://official.example/kyc", error: "not found" }] }), {
      status: 200, headers: { "content-type": "application/json" }
    });
  } });
  const result = await client.searchAndFetch("official platform eligibility", {
    language: "en",
    evidenceUrls: [{ field: "kyc", url: "https://official.example/kyc" }]
  });
  assert.equal(result.ok, true);
  assert.equal(result.sources[0].evidenceField, "kyc");
  assert.equal(result.sources[0].fetchStatus, "fetch_failed");
});

test("TinyFish strips obvious personal and credential values from outgoing search queries", async () => {
  let searchedUrl;
  const fetchImpl = async (url) => {
    searchedUrl = String(url);
    return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl });
  await client.searchAndFetch("phone ۰۹۱۲۳۴۵۶۷۸۹ wallet 0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa public topic email user@example.com password=hunter2", { language: "en" });
  const outgoing = new URL(searchedUrl).searchParams.get("query") || "";
  assert.doesNotMatch(outgoing, /user@example.com|hunter2|۰۹۱۲۳۴۵۶۷۸۹|0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
  assert.match(outgoing, /\[phone omitted\]/);
  assert.match(outgoing, /\[wallet address omitted\]/);
});

test("TinyFish reports wallet and rate-limit failures without retrying or upgrading plans", async () => {
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => new Response("{}", { status: 402 }) });
  const result = await client.searchAndFetch("public research topic", { language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "wallet_payment_required");
});

test("TinyFish requires an explicit locale and never silently falls back to US English", async () => {
  let calls = 0;
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => { calls += 1; return new Response(JSON.stringify({ results: [] }), { status: 200 }); } });
  const result = await client.searchAndFetch("public research topic");
  assert.equal(result.ok, false);
  assert.equal(result.status, "needs_locale");
  assert.equal(result.reason, "research_locale_required");
  assert.equal(calls, 0);
});

test("TinyFish supports a language-only search without forcing a country", async () => {
  let searchedUrl;
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async url => {
    searchedUrl = new URL(String(url));
    return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "content-type": "application/json" } });
  } });
  const result = await client.searchAndFetch("تحقیق عمومی", { language: "FA" });
  assert.equal(result.ok, true);
  assert.equal(searchedUrl.searchParams.get("language"), "fa");
  assert.equal(searchedUrl.searchParams.has("location"), false);
});

test("TinyFish rejects unsupported locale values instead of guessing", async () => {
  let calls = 0;
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => { calls += 1; return new Response(JSON.stringify({ results: [] }), { status: 200 }); } });
  const result = await client.searchAndFetch("public research topic", { location: "WORLD", language: "English" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "invalid_locale");
  assert.equal(calls, 0);
});

test("TinyFish fans out across selected countries, deduplicates results, and fetches a multi-region evidence set", async () => {
  const searchLocations = [];
  let fetchUrls = [];
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url, init = {}) => {
    const parsed = new URL(String(url));
    if (parsed.host === "api.search.tinyfish.ai") {
      const location = parsed.searchParams.get("location");
      searchLocations.push(location);
      return new Response(JSON.stringify({ results: [
        { title: "Source " + location, url: "https://" + location.toLowerCase() + ".example/source", snippet: "Evidence " + location }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    fetchUrls = JSON.parse(init.body).urls;
    return new Response(JSON.stringify({ results: fetchUrls.map(url => ({ url, title: url, text: "Fetched " + url })) }), { status: 200, headers: { "content-type": "application/json" } });
  } });
  const result = await client.searchAndFetch("global research topic", { location: "US,GB,DE", language: "fa" });
  assert.deepEqual(searchLocations.sort(), ["DE", "GB", "US"]);
  assert.equal(fetchUrls.length, 3);
  assert.equal(result.sources.length, 3);
  assert.deepEqual(result.sources.map(source => source.location).sort(), ["DE", "GB", "US"]);
});

test("TinyFish rejects more than five country targets", async () => {
  let calls = 0;
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => { calls += 1; return new Response("{}", { status: 200 }); } });
  const result = await client.searchAndFetch("global research topic", { location: "US,GB,DE,IN,CA,AU", language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "invalid_locale");
  assert.equal(calls, 0);
});

test("TinyFish never fetches private hosts or credential-bearing search result URLs", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ results: [
      { title: "Token", url: "https://public.example/page?token=secret" },
      { title: "Key", url: "https://public.example/page?key=secret" },
      { title: "Session", url: "https://public.example/page?session_id=secret" },
      { title: "Local", url: "https://metadata.google.internal/latest" },
      { title: "IP", url: "https://127.0.0.1/private" }
    ] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const client = createTinyFishResearchClient(env({ TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true" }), { fetchImpl });
  const result = await client.searchAndFetch("public research", { language: "en" });
  assert.equal(result.ok, true);
  assert.equal(result.status, "no_results");
  assert.equal(calls.length, 1);
});


test("TinyFish gives the primary official policy document enough of the bounded evidence window", async () => {
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url) => {
    if (String(url).startsWith("https://api.search.tinyfish.ai")) {
      return new Response(JSON.stringify({ results: [
        { title: "Primary policy", url: "https://official.example/terms", snippet: "Official terms" },
        { title: "Secondary policy", url: "https://official.example/fees", snippet: "Official fee schedule" }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ results: [
      { url: "https://official.example/terms", title: "Primary policy", text: "T".repeat(9_000) },
      { url: "https://official.example/fees", title: "Secondary policy", text: "F".repeat(9_000) }
    ] }), { status: 200, headers: { "content-type": "application/json" } });
  } });
  const result = await client.searchAndFetch("official platform terms", { language: "en" });
  assert.equal(result.ok, true);
  assert.equal(result.sources[0].content.length, 8_000);
  assert.equal(result.sources[1].content.length, 4_000);
});


test("TinyFish only fetches search results on the requested official platform domain", async () => {
  let fetchedUrls = [];
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url, init = {}) => {
    if (String(url).startsWith("https://api.search.tinyfish.ai")) {
      return new Response(JSON.stringify({ results: [
        { title: "Official terms", url: "https://www.example.org/terms", snippet: "Terms" },
        { title: "Third-party KYC", url: "https://thirdparty.example/kyc", snippet: "KYC" },
        { title: "Official help", url: "https://help.example.org/payout", snippet: "Payout" }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    fetchedUrls = JSON.parse(init.body).urls;
    return new Response(JSON.stringify({ results: fetchedUrls.map(url => ({ url, title: url, text: "Official policy text" })) }), { status: 200, headers: { "content-type": "application/json" } });
  } });
  const result = await client.searchAndFetch("official platform policy", { language: "en", allowedHost: "example.org" });
  assert.equal(result.ok, true);
  assert.deepEqual(fetchedUrls, ["https://www.example.org/terms", "https://help.example.org/payout"]);
});


test("TinyFish stops before Fetch when the free Search allowance is exhausted", async () => {
  const calls = [];
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async url => {
    calls.push(String(url));
    return new Response(JSON.stringify({ details: { reason: "free_allowance_exhausted" } }), {
      status: 429,
      headers: { "content-type": "application/json", "retry-after": "3600" }
    });
  } });
  const result = await client.searchAndFetch("public research topic", { language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "free_quota_exhausted");
  assert.equal(result.reason, "free_quota_exhausted");
  assert.equal(result.retryAfterSeconds, 3600);
  assert.equal(result.quotaResetAt, undefined);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith("https://api.search.tinyfish.ai"));
});

test("TinyFish reports exhausted free Fetch allowance without retrying or changing providers", async () => {
  const calls = [];
  const quotaResetAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url) => {
    calls.push(String(url));
    if (String(url).startsWith("https://api.search.tinyfish.ai")) {
      return new Response(JSON.stringify({ results: [
        { title: "Official terms", snippet: "Terms", url: "https://official.example/terms" }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ error: { details: { reason: "free_allowance_exhausted", reset_at: quotaResetAt } } }), {
      status: 429,
      headers: { "content-type": "application/json" }
    });
  } });
  const result = await client.searchAndFetch("official terms", { language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "free_quota_exhausted");
  assert.equal(result.reason, "free_quota_exhausted");
  assert.equal(result.quotaResetAt, quotaResetAt);
  assert.equal(calls.length, 2);
  assert.equal(calls.filter(url => /browser|agent/i.test(url)).length, 0);
});

test("TinyFish keeps ordinary rate limits distinct from exhausted free allowance", async () => {
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async () => new Response(JSON.stringify({ message: "slow down" }), {
    status: 429, headers: { "content-type": "application/json", "retry-after": "30" }
  }) });
  const result = await client.searchAndFetch("public research topic", { language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "rate_limited");
  assert.equal(result.retryAfterSeconds, 30);
  assert.equal(result.quotaResetAt, undefined);
});


test("TinyFish stops regional Search fan-out immediately after free quota exhaustion", async () => {
  const searchedLocations = [];
  let fetchCalls = 0;
  const client = createTinyFishResearchClient(env({
    TINYFISH_API_KEY: "test-key", TINYFISH_ENABLED: "true", TINYFISH_HOBBY_FREE_TIER_CONFIRMED: "true"
  }), { fetchImpl: async (url) => {
    const parsed = new URL(String(url));
    if (parsed.host === "api.search.tinyfish.ai") {
      const location = parsed.searchParams.get("location");
      searchedLocations.push(location);
      if (location === "GB") {
        return new Response(JSON.stringify({ details: { reason: "free_allowance_exhausted" } }), {
          status: 429, headers: { "content-type": "application/json" }
        });
      }
      return new Response(JSON.stringify({ results: [
        { title: "US terms", url: "https://official.example/terms", snippet: "Terms" }
      ] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    fetchCalls += 1;
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  } });
  const result = await client.searchAndFetch("global official terms", { location: "US,GB,DE", language: "en" });
  assert.equal(result.ok, false);
  assert.equal(result.status, "free_quota_exhausted");
  assert.deepEqual(searchedLocations, ["US", "GB"]);
  assert.equal(fetchCalls, 0);
});
