import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const jobId = "123e4567-e89b-42d3-a456-426614174000";
const ownerId = "223e4567-e89b-42d3-a456-426614174001";
const leaseToken = "323e4567-e89b-42d3-a456-426614174002";
const token = "synthetic-access-token";
const draft = "A synthetic deliverable\nwith a second line.";
const sha = createHash("sha256").update(draft, "utf8").digest("hex");
const job = {
  id: jobId,
  status: "review_required",
  result: {
    ok: true,
    stages: [{ id: "creative_production", output: {
      kind: "text_draft", content: draft,
      artifact: { sha256: sha, mediaType: "text/markdown; charset=utf-8", storedInProjectAssets: true, storageBucket: "assistant-task-artifacts", storagePath: `${ownerId}/${jobId}/${leaseToken}/${sha}.md` }
    }}, { id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic quality review passed." } }]
  }
};

async function loadRoute(path, fetchImpl) {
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
  const deliverableHelper = await import("../lib/assistant-deliverable.mjs");
  const routeRequire = (id) => {
    if (id === "next/server") return { NextResponse: fakeNextResponse };
    if (id === "@/lib/supabase-auth") return {
      getSupabaseUser: async (accessToken) => accessToken === token
        ? { id: ownerId, email: "synthetic@example.invalid", name: "Synthetic" }
        : accessToken === "synthetic-non-owner-token"
          ? { id: "other-user", email: "other@example.invalid", name: "Other" }
          : null
    };
    if (id === "@/lib/assistant-owner.mjs") return {
      isAssistantOwner: (user) => user?.email === "synthetic@example.invalid"
    };
    if (id === "@/lib/earnings-auditor.mjs") return require("../lib/earnings-auditor.mjs");
    if (id === "@/lib/assistant-deliverable.mjs") return deliverableHelper;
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
    json: async () => body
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
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return binaryResponse(new TextEncoder().encode(draft));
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

function binaryResponse(bytes, status = 200) {
  return { ok: status >= 200 && status < 300, status, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
}

test("real review, manual-delivery and earnings route handlers complete the owner- and artifact-bound synthetic lifecycle", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const mock = mockSupabase({ delivered: false });
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  globalThis.fetch = mock.fetchImpl;
  try {
    const context = { params: Promise.resolve({ id: jobId }) };
    const reviewRoute = await loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const deliveryRoute = await loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const earningsRoute = await loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");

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
    assert.ok(mock.calls.every(call => call.url.includes("owner_id=eq." + ownerId) || call.url.includes("/storage/v1/object/authenticated/assistant-task-artifacts/" + ownerId + "/") || call.method === "POST"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("delivery route refuses an unconfirmed action before any database write", async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return response([]); };
  try {
    const route = await loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const result = await route.POST(request({ confirmed: false, destinationLabel: "No delivery" }), { params: Promise.resolve({ id: jobId }) });
    assert.equal(result.status, 400);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("assistant lifecycle APIs reject a signed-in non-owner before reading or writing records", async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("Non-owner must be rejected before Supabase access"); };
  try {
    const context = { params: Promise.resolve({ id: jobId }) };
    const reviewRoute = await loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const deliveryRoute = await loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const earningsRoute = await loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");
    const review = await reviewRoute.POST(request({ decision: "approved_for_manual_delivery" }, { accessToken: "synthetic-non-owner-token" }), context);
    const delivery = await deliveryRoute.POST(request({ confirmed: true, destinationLabel: "External client" }, { accessToken: "synthetic-non-owner-token" }), context);
    const earnings = await earningsRoute.POST(request({ currency: "USDC", expectedAmount: "1", paymentStatus: "pending" }, { accessToken: "synthetic-non-owner-token" }), context);
    assert.equal(review.status, 403);
    assert.equal(delivery.status, 403);
    assert.equal(earnings.status, 403);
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
    const route = await loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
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
    const route = await loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");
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


test("private design media completes owner-bound review, manual delivery and earnings lifecycle", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const mediaBytes = new Uint8Array([1,2,3,4,5,6,7,8,9,10,11,12]);
  const mediaSha = createHash("sha256").update(mediaBytes).digest("hex");
  const orderId = "323e4567-e89b-42d3-a456-426614174002";
  const assetId = "423e4567-e89b-42d3-a456-426614174003";
  const mediaJob = {
    id: jobId,
    status: "review_required",
    result: {
      ok: true,
      taskType: "task_execution",
      execution: {
        outputKind: "design",
        generatedMedia: {
          kind: "design", assetId, orderId, sha256: mediaSha,
          externallyDelivered: false, humanVisualReviewRequired: true
        }
      },
      stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic design QC passed." } }]
    }
  };
  let approved = false;
  let delivered = false;
  const review = { id: "media-review-001", decision: "approved_for_manual_delivery", artifact_sha256: mediaSha };
  const delivery = { id: "media-delivery-001", delivery_status: "user_confirmed_manual_delivery", artifact_sha256: mediaSha };
  const ledger = { id: "media-earning-001", verification_status: "user_attested_only" };
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ url: String(url), method, body: init.body ? JSON.parse(init.body) : null });
    if (String(url).includes("/assistant_jobs?")) return response([mediaJob]);
    if (String(url).includes("/production_orders?")) return response([{ id: orderId }]);
    if (String(url).includes("/assets?")) return response([{
      id: assetId, mime_type: "image/png", storage_path: `${ownerId}/${orderId}/generated.png`, file_size_bytes: 12,
      metadata: { sha256: mediaSha, signature_checked: true, human_visual_review_required: true }
    }]);
    if (String(url).includes("/storage/v1/object/authenticated/client-deliverables/")) return binaryResponse(mediaBytes);
    if (String(url).includes("/assistant_deliverable_reviews") && method === "POST") { approved = true; return response([review]); }
    if (String(url).includes("/assistant_deliverable_reviews?")) return response(approved ? [review] : []);
    if (String(url).includes("/assistant_manual_deliveries") && method === "POST") { delivered = true; return response([delivery]); }
    if (String(url).includes("/assistant_manual_deliveries?")) return response(delivered ? [delivery] : []);
    if (String(url).includes("/assistant_earnings_ledger") && method === "POST") return response([ledger]);
    throw new Error("Unexpected private media lifecycle request: " + method + " " + url);
  };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  try {
    const context = { params: Promise.resolve({ id: jobId }) };
    const reviewRoute = await loadRoute("app/api/assistants/jobs/[id]/review/route.ts");
    const deliveryRoute = await loadRoute("app/api/assistants/jobs/[id]/delivery/route.ts");
    const earningsRoute = await loadRoute("app/api/assistants/jobs/[id]/earnings/route.ts");

    const reviewed = await reviewRoute.POST(request({ decision: "approved_for_manual_delivery" }), context);
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.body.review.artifact_sha256, mediaSha);

    const deliveredResult = await deliveryRoute.POST(request({ confirmed: true, destinationLabel: "Design client portal" }), context);
    assert.equal(deliveredResult.status, 200);
    assert.equal(deliveredResult.body.userConfirmedManualDelivery, true);

    const earned = await earningsRoute.POST(request({
      currency: "USDC", expectedAmount: "18.00", receivedAmount: "18.00",
      feeAmount: "0", paymentStatus: "received", transactionReference: "synthetic-design-tx"
    }), context);
    assert.equal(earned.status, 200);
    assert.equal(earned.body.independentlyVerified, false);

    const reviewWrite = calls.find(call => call.method === "POST" && call.url.includes("assistant_deliverable_reviews"));
    const deliveryWrite = calls.find(call => call.method === "POST" && call.url.includes("assistant_manual_deliveries"));
    const earningWrite = calls.find(call => call.method === "POST" && call.url.includes("assistant_earnings_ledger"));
    assert.equal(reviewWrite.body.artifact_sha256, mediaSha);
    assert.equal(deliveryWrite.body.artifact_sha256, mediaSha);
    assert.equal(earningWrite.body.verification_status, "user_attested_only");
    assert.ok(calls.filter(call => call.url.includes("/production_orders?") || call.url.includes("/assets?"))
      .every(call => call.url.includes("owner_id=eq." + ownerId)));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("private media review resolver rejects a foreign production order before looking up its asset", async () => {
  const { resolveOwnedDeliverable } = await import("../lib/assistant-deliverable.mjs");
  const mediaHash = "e".repeat(64);
  const foreignOrderId = "523e4567-e89b-42d3-a456-426614174004";
  const foreignAssetId = "623e4567-e89b-42d3-a456-426614174005";
  const calls = [];
  const result = await resolveOwnedDeliverable({
    base: "https://synthetic.supabase.invalid",
    headers: { apikey: "test", Authorization: "Bearer test" },
    ownerId,
    job: {
      id: jobId, status: "review_required",
      result: { ok: true, stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic design QC passed." } }], execution: { outputKind: "design", generatedMedia: {
        kind: "design", assetId: foreignAssetId, orderId: foreignOrderId,
        sha256: mediaHash, externallyDelivered: false, humanVisualReviewRequired: true
      } } }
    },
    fetchImpl: async (url) => {
      calls.push(String(url));
      return response([]);
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 404);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes("production_orders?id=eq." + foreignOrderId));
  assert.ok(calls[0].includes("owner_id=eq." + ownerId));
});

test("private media review resolver rejects mismatched asset metadata and MIME type", async () => {
  const { resolveOwnedDeliverable } = await import("../lib/assistant-deliverable.mjs");
  const mediaHash = "f".repeat(64);
  const orderId = "723e4567-e89b-42d3-a456-426614174006";
  const assetId = "823e4567-e89b-42d3-a456-426614174007";
  const baseJob = {
    id: jobId, status: "review_required",
    result: { ok: true, stages: [{ id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic image QC passed." } }], execution: { outputKind: "image", generatedMedia: {
      kind: "image", assetId, orderId,
      sha256: mediaHash, externallyDelivered: false, humanVisualReviewRequired: true
    } } }
  };
  for (const asset of [
    { id: assetId, mime_type: "image/png", storage_path: `${ownerId}/${orderId}/generated.png`, file_size_bytes: 12, metadata: { sha256: "0".repeat(64), signature_checked: true, human_visual_review_required: true } },
    { id: assetId, mime_type: "image/svg+xml", storage_path: `${ownerId}/${orderId}/generated.png`, file_size_bytes: 12, metadata: { sha256: mediaHash, signature_checked: true, human_visual_review_required: true } },
    { id: assetId, mime_type: "image/png", storage_path: `${ownerId}/${orderId}/generated.png`, file_size_bytes: 12, metadata: { sha256: mediaHash, signature_checked: false, human_visual_review_required: true } },
    { id: assetId, mime_type: "image/png", storage_path: `${ownerId}/${orderId}/generated.png`, file_size_bytes: 12, metadata: { sha256: mediaHash, signature_checked: true, human_visual_review_required: false } }
  ]) {
    const result = await resolveOwnedDeliverable({
      base: "https://synthetic.supabase.invalid",
      headers: { apikey: "test", Authorization: "Bearer test" },
      ownerId,
      job: baseJob,
      fetchImpl: async (url) => String(url).includes("/production_orders?")
        ? response([{ id: "order-001" }])
        : response([asset])
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 409);
  }
});
