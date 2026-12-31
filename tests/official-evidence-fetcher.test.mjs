import test from "node:test";
import assert from "node:assert/strict";
import { fetchOfficialEvidence } from "../supabase/functions/assistant-jobs-worker/official-evidence-fetcher.mjs";

test("fetches explicitly supplied official evidence on the listing host without an API key", async () => {
  const calls = [];
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { citizenship: "https://work.example/legal/countries", payout: "https://work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response("<html><script>secret()</script><p>Iranian citizens are accepted.</p></html>", {
        status: 200, headers: { "content-type": "text/html", "content-length": "85" }
      });
    }
  });
  assert.equal(result.status, "completed");
  assert.equal(result.externalCalls, 2);
  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0].fetchStatus, "fetched");
  assert.match(result.sources[0].content, /Iranian citizens are accepted/);
  assert.doesNotMatch(result.sources[0].content, /secret/);
  assert.equal(calls[0].options.redirect, "manual");
  assert.equal(calls[0].options.method, "GET");
});

test("rejects off-domain, insecure, credentialed, local, and IP evidence URLs before fetch", async () => {
  let calls = 0;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: {
      citizenship: "https://attacker.example/policy",
      kyc: "http://work.example/kyc",
      payout: "https://user:pass@work.example/payout",
      fee: "https://127.0.0.1/fees",
      minimum: "https://localhost/minimum"
    }
  }, { allowedRootHosts: new Set(["work.example"]), fetchImpl: async () => { calls += 1; throw new Error("must not fetch"); } });
  assert.equal(calls, 0);
  assert.equal(result.status, "no_pages_fetched");
  assert.ok(result.sources.every(item => item.fetchStatus === "rejected_source"));
});

test("allows only same-domain HTTPS redirects and rejects cross-domain redirects", async () => {
  const calls = [];
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { kyc: "https://work.example/kyc" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async (url) => {
      calls.push(url);
      if (calls.length === 1) return new Response("", { status: 302, headers: { location: "https://attacker.example/steal" } });
      throw new Error("unexpected second request");
    }
  });
  assert.equal(calls.length, 1);
  assert.equal(result.sources[0].fetchStatus, "redirect_rejected");
});

test("rejects oversized responses and unsupported content types", async () => {
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { kyc: "https://work.example/kyc", payout: "https://work.example/payout", fee: "https://work.example/fee" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async (url) => url.endsWith("/kyc")
      ? new Response("x", { status: 200, headers: { "content-type": "text/html", "content-length": "1000001" } })
      : url.endsWith("/payout")
        ? new Response("{}", { status: 200, headers: { "content-type": "application/json" } })
        : new Response("html-ish", { status: 200, headers: { "content-type": "text/htmlx" } })
  });
  assert.equal(result.sources[0].fetchStatus, "response_too_large_or_empty");
  assert.equal(result.sources[1].fetchStatus, "unsupported_content_type");
  assert.equal(result.sources[2].fetchStatus, "unsupported_content_type");
});

test("rejects redirects that leave the listing host and never follows them", async () => {
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { kyc: "https://work.example/kyc" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => new Response("", { status: 302, headers: { location: "https://other.example/terms" } })
  });
  assert.equal(result.sources[0].fetchStatus, "redirect_rejected");
});

test("fails closed for a public-looking but unreviewed source domain", async () => {
  let calls = 0;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://unknown-platform.example/jobs/1",
    evidenceByField: { payout: "https://unknown-platform.example/payout" }
  }, { fetchImpl: async () => { calls += 1; throw new Error("must not fetch"); } });
  assert.equal(result.status, "source_host_not_allowlisted");
  assert.equal(result.externalCalls, 0);
  assert.equal(calls, 0);
});


test("counts every same-host redirect request in externalCalls", async () => {
  let calls = 0;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return new Response("", { status: 302, headers: { location: "/official-payout-policy" } });
      return new Response("<p>USDC withdrawals supported.</p>", { status: 200, headers: { "content-type": "text/html" } });
    }
  });
  assert.equal(result.status, "completed");
  assert.equal(calls, 2);
  assert.equal(result.externalCalls, 2);
});


test("cancels response bodies for rejected redirects and unsupported MIME types", async () => {
  let redirectCancelled = false;
  const redirect = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { kyc: "https://work.example/kyc" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => ({
      status: 302,
      ok: false,
      headers: new Headers({ location: "https://attacker.example/redirect" }),
      body: { cancel: async () => { redirectCancelled = true; } }
    })
  });
  assert.equal(redirect.sources[0].fetchStatus, "redirect_rejected");
  assert.equal(redirectCancelled, true);

  let unsupportedCancelled = false;
  const unsupported = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      body: { cancel: async () => { unsupportedCancelled = true; } }
    })
  });
  assert.equal(unsupported.sources[0].fetchStatus, "unsupported_content_type");
  assert.equal(unsupportedCancelled, true);
});


test("rejects unreviewed subdomains even when their parent domain is approved", async () => {
  let calls = 0;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://help.work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => { calls += 1; throw new Error("must not fetch an unreviewed subdomain"); }
  });
  assert.equal(calls, 0);
  assert.equal(result.sources[0].fetchStatus, "rejected_source");
  assert.equal(result.externalCalls, 0);
});


test("does not normalize www or any other subdomain into an approved apex hostname", async () => {
  let calls = 0;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://www.work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => { calls += 1; throw new Error("unreviewed host must not be fetched"); }
  });
  assert.equal(calls, 0);
  assert.equal(result.externalCalls, 0);
  assert.equal(result.sources[0].fetchStatus, "rejected_source");
});


test("keeps required request query parameters private from returned evidence metadata", async () => {
  let requestedUrl = "";
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://work.example/payout?access_token=synthetic-secret&locale=en#section" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async (url) => {
      requestedUrl = url;
      return new Response("<p>USDC payouts are supported.</p>", {
        status: 200, headers: { "content-type": "text/html" }
      });
    }
  });
  assert.match(requestedUrl, /access_token=synthetic-secret/);
  assert.equal(result.sources[0].url, "https://work.example/payout");
  assert.doesNotMatch(JSON.stringify(result), /synthetic-secret|access_token/);
});


test("redacts query credentials from evidence metadata when the network fetch throws", async () => {
 const result = await fetchOfficialEvidence({
  sourceUrl: "https://work.example/jobs/123",
  evidenceByField: { payout: "https://work.example/payout?access_token=synthetic-failure-secret&locale=en" }
 }, {
  allowedRootHosts: new Set(["work.example"]),
  fetchImpl: async () => { throw new Error("synthetic network failure"); }
 });
 assert.equal(result.sources[0].fetchStatus, "fetch_failed");
 assert.equal(result.sources[0].url, "https://work.example/payout");
 assert.doesNotMatch(JSON.stringify(result), /synthetic-failure-secret|access_token/);
});

test("cancels the response reader when a streamed body fails mid-read", async () => {
  let cancelled = false;
  let released = false;
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://work.example/payout" }
  }, {
    allowedRootHosts: new Set(["work.example"]),
    fetchImpl: async () => ({
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "text/html" }),
      body: {
        getReader: () => ({
          read: async () => { throw new Error("synthetic stream failure"); },
          cancel: async () => { cancelled = true; },
          releaseLock: () => { released = true; }
        })
      }
    })
  });
  assert.equal(result.sources[0].fetchStatus, "fetch_failed");
  assert.equal(cancelled, true);
  assert.equal(released, true);
});

test("fails closed when no connection-level DNS-pinned transport is supplied", async () => {
  const result = await fetchOfficialEvidence({
    sourceUrl: "https://work.example/jobs/123",
    evidenceByField: { payout: "https://work.example/payout" }
  }, { allowedRootHosts: new Set(["work.example"]) });
  assert.equal(result.status, "native_transport_unavailable");
  assert.equal(result.reason, "connection_level_dns_pinning_unavailable_in_edge_runtime");
  assert.equal(result.externalCalls, 0);
  assert.deepEqual(result.sources, []);
});


test("accepts explicitly allowlisted www platform hosts but rejects delegated support subdomains", async () => {
  let calls = 0;
  const accepted = await fetchOfficialEvidence({
    sourceUrl: "https://www.upwork.com/jobs/123",
    evidenceByField: { payout: "https://www.upwork.com/policies/payments" }
  }, {
    fetchImpl: async () => {
      calls++;
      return new Response("<html><body>USDC payouts are not supported.</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" }
      });
    }
  });
  assert.equal(accepted.status, "completed");
  assert.equal(accepted.externalCalls, 1);
  assert.equal(accepted.sources[0].fetchStatus, "fetched");
  assert.equal(calls, 1);

  const rejected = await fetchOfficialEvidence({
    sourceUrl: "https://www.upwork.com/jobs/123",
    evidenceByField: { payout: "https://support.upwork.com/policies/payments" }
  }, {
    fetchImpl: async () => { calls++; throw new Error("delegated support host must not be fetched"); }
  });
  assert.equal(rejected.status, "no_pages_fetched");
  assert.equal(rejected.externalCalls, 0);
  assert.equal(rejected.sources[0].fetchStatus, "rejected_source");
  assert.equal(calls, 1);
});
