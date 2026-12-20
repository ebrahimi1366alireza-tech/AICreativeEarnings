import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const jobId = "123e4567-e89b-42d3-a456-426614174000";
const ownerId = "owner-user-001";
const token = "synthetic-access-token";
process.env.JOB_INTELLIGENCE_OWNER_EMAIL ??= "synthetic@example.invalid";
const draft = "A synthetic deliverable\nwith a second line.";
const sha = createHash("sha256").update(draft, "utf8").digest("hex");
const job = {
  id: jobId,
  status: "review_required",
  result: {
    ok: true,
    stages: [{ id: "creative_production", output: {
      kind: "text_draft", content: draft,
      artifact: { sha256: sha }
    }}]
  }
};

function loadRoute(path, fetchImpl) {
  const source = readFileSync(path, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const mod = { exports: {} };
  const fakeNextResponse = {
    json(body, init = {}) {
      return { body, status: init.status ?? 200, headers: init.headers ?? {} };
    }
  };
  const routeRequire = (id) => {
    if (id === "next/server") return { NextResponse: fakeNextResponse };
    if (id === "@/lib/supabase-auth") return {
      getSupabaseUser: async (accessToken) => accessToken === token
        ? { id: ownerId, email: "synthetic@example.invalid", name: "Synthetic" }
        : accessToken === "synthetic-non-owner-token"
          ? { id: "another-user-002", email: "another@example.invalid", name: "Another user" }
          : null
    };
    if (id === "@/lib/earnings-auditor.mjs") return require("../lib/earnings-auditor.mjs");
    if (id === "@/lib/assistant-job-dedupe.mjs") return require("../lib/assistant-job-dedupe.mjs");
    if (id === "@/lib/assistant-workflow-policy.mjs") return require("../lib/assistant-workflow-policy.mjs");
    return require(id);
  };
  new Function("require", "module", "exports", compiled)(routeRequire, mod, mod.exports);
  return mod.exports;
}

function request(body = {}, { origin = null, accessToken = token } = {}) {
  return {
    headers: { get: (name) => name === "origin" ? origin : null },
    nextUrl: { origin: "https://app.example.invalid" },
    cookies: { get: (name) => name === "creativeops_supabase_access" && accessToken ? { value: accessToken } : undefined },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

function mockSupabase({ approved = true, delivered = true, artifact = job } = {}) {
  const calls = [];
  let deliveryExists = delivered;
  const review = { id: "review-001", decision: approved ? "approved_for_manual_delivery" : "revision_requested", artifact_sha256: sha };
  const delivery = { id: "delivery-001", delivery_status: "user_confirmed_manual_delivery", artifact_sha256: sha };
  const ledger = { id: "earning-001", verification_status: "user_attested_only" };
  const fetchImpl = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url: String(url), method, body: init.body ? JSON.parse(init.body) : null });
    if (String(url).includes("/assistant_jobs?")) return response([artifact]);
    if (String(url).includes("/assistant_deliverable_reviews") && method === "POST") return response([review]);
    if (String(url).includes("/assistant_deliverable_reviews?")) return response(approved ? [review] : []);
    if (String(url).includes("/assistant_manual_deliveries?")) return response(deliveryExists ? [delivery] : []);
    if (String(url).includes("/assistant_manual_deliveries") && method === "POST") { deliveryExists = true; return response([delivery]); }
    if (String(url).includes("/assistant_earnings_ledger") && method === "POST") return response([ledger]);
    throw new Error("Unexpected synthetic Supabase request: " + method + " " + url);
  };
  return { fetchImpl, calls, review, delivery, ledger };
}

function response(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

test("assistant queue APIs reject non-owner accounts before any database access", async () => {
  const previousOwnerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
  const previousFetch = globalThis.fetch;
  let databaseCalls = 0;
  process.env.JOB_INTELLIGENCE_OWNER_EMAIL = "synthetic@example.invalid";
  globalThis.fetch = async () => { databaseCalls += 1; throw new Error("non-owner request must not reach Supabase"); };
  try {
    const route = loadRoute("app/api/assistants/run/route.ts");
    const nonOwnerRequest = request({ title: "Non-owner synthetic task", runId: jobId, confirmExternalProcessing: true }, { accessToken: "synthetic-non-owner-token" });
    const results = await Promise.all([
      route.GET(nonOwnerRequest),
      route.POST(nonOwnerRequest),
      route.PATCH(nonOwnerRequest)
    ]);
    assert.deepEqual(results.map(result => result.status), [403, 403, 403]);
    assert.ok(results.every(result => result.body.error.includes("حساب مالک")));
    assert.equal(databaseCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousOwnerEmail === undefined) delete process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
    else process.env.JOB_INTELLIGENCE_OWNER_EMAIL = previousOwnerEmail;
  }
});

test("real review, manual-delivery and earnings route handlers complete the owner- and artifact-bound synthetic lifecycle", async () => {
  const previousFetch = globalThis.fetch;
  const previousOwnerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
  process.env.JOB_INTELLIGENCE_OWNER_EMAIL = "synthetic@example.invalid";
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const mock = mockSupabase({ delivered: false });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  globalThis.fetch = mock.fetchImpl;
  try {
    const context = { params: Promise.resolve({ id: jobId }) };
    const reviewRoute = loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const deliveryRoute = loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const earningsRoute = loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");

    const reviewed = await reviewRoute.POST(request({ decision: "approved_for_manual_delivery", reviewerNotes: "Synthetic approval" }), context);
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.body.review.artifact_sha256, sha);
    assert.equal(reviewed.body.externalDeliveryPerformed, false);

    const delivered = await deliveryRoute.POST(request({ confirmed: true, destinationLabel: "Synthetic destination" }), context);
    assert.equal(delivered.status, 200);
    assert.equal(delivered.body.userConfirmedManualDelivery, true);
    assert.equal(delivered.body.externalDeliveryPerformed, false);

    const reviewAfterDelivery = await reviewRoute.POST(request({ decision: "revision_requested" }), context);
    assert.equal(reviewAfterDelivery.status, 409);

    const earned = await earningsRoute.POST(request({
      currency: "USDC", expectedAmount: "12.50", receivedAmount: "12.50",
      feeAmount: "0", paymentStatus: "received", transactionReference: "synthetic-tx"
    }), context);
    assert.equal(earned.status, 200);
    assert.equal(earned.body.paymentVerification, "user_attested_only");
    assert.equal(earned.body.independentlyVerified, false);

    const reviewWrite = mock.calls.find(call => call.method === "POST" && call.url.includes("assistant_deliverable_reviews"));
    const deliveryWrite = mock.calls.find(call => call.method === "POST" && call.url.includes("assistant_manual_deliveries"));
    const earningsWrite = mock.calls.find(call => call.method === "POST" && call.url.includes("assistant_earnings_ledger"));
    assert.equal(reviewWrite.body.owner_id, ownerId);
    assert.equal(reviewWrite.body.artifact_sha256, sha);
    assert.equal(deliveryWrite.body.owner_id, ownerId);
    assert.equal(deliveryWrite.body.artifact_sha256, sha);
    assert.equal(earningsWrite.body.owner_id, ownerId);
    assert.equal(earningsWrite.body.delivery_id, "delivery-001");
    assert.equal(earningsWrite.body.verification_status, "user_attested_only");
    assert.ok(mock.calls.every(call => call.url.includes("owner_id=eq." + ownerId) || call.method === "POST"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousOwnerEmail === undefined) delete process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
    else process.env.JOB_INTELLIGENCE_OWNER_EMAIL = previousOwnerEmail;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("non-owner accounts cannot review, manually deliver, or record earnings through direct API calls", async () => {
  const previousOwnerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
  const previousFetch = globalThis.fetch;
  let databaseCalls = 0;
  process.env.JOB_INTELLIGENCE_OWNER_EMAIL = "synthetic@example.invalid";
  globalThis.fetch = async () => { databaseCalls += 1; throw new Error("non-owner request must not reach Supabase"); };
  try {
    const context = { params: Promise.resolve({ id: jobId }) };
    const nonOwner = (body = {}) => request(body, { accessToken: "synthetic-non-owner-token" });
    const reviewRoute = loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const deliveryRoute = loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const earningsRoute = loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");
    const results = await Promise.all([
      reviewRoute.POST(nonOwner({ decision: "approved_for_manual_delivery" }), context),
      deliveryRoute.GET(nonOwner(), context),
      deliveryRoute.POST(nonOwner({ confirmed: true, destinationLabel: "Synthetic destination" }), context),
      earningsRoute.POST(nonOwner({
        currency: "USDC", expectedAmount: "1", receivedAmount: "1",
        feeAmount: "0", paymentStatus: "received"
      }), context)
    ]);
    assert.deepEqual(results.map(result => result.status), [403, 403, 403, 403]);
    assert.equal(databaseCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousOwnerEmail === undefined) delete process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
    else process.env.JOB_INTELLIGENCE_OWNER_EMAIL = previousOwnerEmail;
  }
});

test("delivery route refuses an unconfirmed action before any database write", async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return response([]); };
  try {
    const route = loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const result = await route.POST(request({ confirmed: false, destinationLabel: "No delivery" }), { params: Promise.resolve({ id: jobId }) });
    assert.equal(result.status, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("review route rejects an artifact whose stored SHA-256 does not match its current content", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const altered = structuredClone(job);
  altered.result.stages[0].output.artifact.sha256 = "0".repeat(64);
  const mock = mockSupabase({ artifact: altered });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  globalThis.fetch = mock.fetchImpl;
  try {
    const route = loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const result = await route.POST(request({ decision: "approved_for_manual_delivery" }), { params: Promise.resolve({ id: jobId }) });
    assert.equal(result.status, 409);
    assert.equal(mock.calls.some(call => call.method === "POST"), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("earnings route refuses to write a ledger row until the current artifact has approval and confirmed delivery", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const mock = mockSupabase({ approved: false, delivered: false });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  globalThis.fetch = mock.fetchImpl;
  try {
    const route = loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");
    const result = await route.POST(request({
      currency: "USDC", expectedAmount: "12.50", receivedAmount: "12.50",
      feeAmount: "0", paymentStatus: "received"
    }), { params: Promise.resolve({ id: jobId }) });
    assert.equal(result.status, 409);
    assert.equal(mock.calls.some(call => call.method === "POST" && call.url.includes("assistant_earnings_ledger")), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("assistant job RLS migration restricts queue reads, inserts and consent resumes to the verified owner", () => {
  const migration = readFileSync("supabase/migrations/20261220000100_owner_only_assistant_job_queue.sql", "utf8");
  const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
  assert.match(migration, /drop policy if exists "Users read own assistant jobs"/);
  assert.match(migration, /create policy "Owner reads own assistant jobs"[\s\S]*?using \([\s\S]*?auth\.uid\(\)\) = '39ff2a4a-5852-4a95-8313-984014098dd6'/);
  assert.match(migration, /drop policy if exists "Users enqueue own assistant jobs"/);
  assert.match(migration, /drop policy if exists "Owners create in-app text tasks"/);
  assert.match(migration, /drop policy if exists "Users consent to model processing for own assistant jobs"/);
  assert.ok((migration.match(new RegExp(ownerId, "g")) || []).length >= 14);
  assert.match(migration, /create policy "Owners create own deliverable reviews"[\s\S]*?auth\.uid\(\)\) = '39ff2a4a-5852-4a95-8313-984014098dd6'/);
  assert.match(migration, /create policy "Owners confirm only approved artifacts"[\s\S]*?auth\.uid\(\)\) = '39ff2a4a-5852-4a95-8313-984014098dd6'/);
  assert.match(migration, /create policy "Owners add earnings for own deliveries"[\s\S]*?auth\.uid\(\)\) = '39ff2a4a-5852-4a95-8313-984014098dd6'/);
  assert.match(migration, /create policy "Owner enqueues own assistant jobs"[\s\S]*?owner_id = \(select auth\.uid\(\)\)[\s\S]*?status = 'queued'/);
  assert.match(migration, /create policy "Owner creates in-app text tasks"[\s\S]*?production_order_id = id[\s\S]*?status = 'review_required'/);
  assert.match(migration, /create policy "Owner consents to model processing for own assistant jobs"[\s\S]*?payload ->> 'allowExternalProcessing' = 'true'/);
});
