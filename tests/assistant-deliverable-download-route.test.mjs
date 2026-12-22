import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../app/api/assistants/jobs/[id]/deliverable/route.ts", import.meta.url), "utf8");
const resolver = readFileSync(new URL("../lib/assistant-deliverable.mjs", import.meta.url), "utf8");

test("text download endpoint resolves only the current owner-scoped private artifact", () => {
  assert.ok(route.includes("resolveOwnedDeliverable("));
  assert.ok(route.includes("ownerId: user.id"));
  assert.ok(route.includes('["text", "production_plan", "browser_report"].includes(resolved.kind)'));
  assert.ok(resolver.includes('job.result.modelExecution?.browserConsentGranted === true'));
  assert.ok(resolver.includes('job.result.execution.browser?.readOnly === true'));
  assert.ok(route.includes("resolved.output?.content"));
  assert.ok(resolver.includes('job.status !== "review_required"'));
  assert.ok(resolver.includes("job.result?.ok !== true"));
  assert.ok(resolver.includes("storedInProjectAssets !== true"));
  assert.ok(!route.includes("extractGeneratedTextDeliverable"));
  assert.ok(!route.includes("let deliverableContent = deliverable.content"));
});

test("download response stays private and does not claim external delivery", () => {
  assert.ok(route.includes('"Cache-Control": "private, no-store"'));
  assert.ok(route.includes('"- تحویل خارجی: انجام نشده"'));
  assert.ok(route.includes('"X-Content-Type-Options": "nosniff"'));
});

import { createHash } from "node:crypto";
import ts from "typescript";

const ownerId = "223e4567-e89b-42d3-a456-426614174001";
const jobId = "123e4567-e89b-42d3-a456-426614174000";
const leaseId = "323e4567-e89b-42d3-a456-426614174002";
const accessToken = "synthetic-owner-token";
const content = "Verified synthetic private task draft.";
const sha256 = createHash("sha256").update(content, "utf8").digest("hex");

async function loadDownloadRoute(fetchImpl) {
  const source = readFileSync(new URL("../app/api/assistants/jobs/[id]/deliverable/route.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const mod = { exports: {} };
  class TestNextResponse extends Response {
    static json(body, init = {}) {
      return new Response(JSON.stringify(body), {
        status: init.status ?? 200,
        headers: { "Content-Type": "application/json", ...(init.headers || {}) }
      });
    }
  }
  const deliverable = await import("../lib/assistant-deliverable.mjs");
  const exportHelpers = await import("../lib/assistant-deliverable-export.mjs");
  const routeRequire = (id) => {
    if (id === "next/server") return { NextRequest: class {}, NextResponse: TestNextResponse };
    if (id === "@/lib/supabase-auth") return {
      getSupabaseUser: async (token) => token === accessToken
        ? { id: ownerId }
        : token === "synthetic-non-owner-token" ? { id: "other-user" } : null
    };
    if (id === "@/lib/assistant-owner.mjs") return {
      isAssistantOwner: (user) => user?.id === ownerId
    };
    if (id === "@/lib/assistant-deliverable.mjs") return deliverable;
    if (id === "@/lib/assistant-deliverable-export.mjs") return exportHelpers;
    throw new Error("Unexpected route dependency: " + id);
  };
  new Function("require", "module", "exports", compiled)(routeRequire, mod, mod.exports);
  return mod.exports;
}

function makeRequest(token = accessToken, preview = false) {
  return {
    nextUrl: { searchParams: new URLSearchParams(preview ? "preview=1" : "") },
    cookies: { get: (name) => name === "creativeops_supabase_access" && token ? { value: token } : undefined }
  };
}

function configureDownloadEnv() {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  return () => {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
  };
}

function storedResponse(bytes) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  };
}

function makeJob() {
  return {
    id: jobId,
    title: "Synthetic private draft",
    status: "review_required",
    result: {
      ok: true,
      taskType: "task_execution",
      stages: [
        { id: "creative_production", output: {
          kind: "text_draft",
          content,
          model: "synthetic-free-tier-model",
          generatedAt: "2026-12-21T00:00:00.000Z",
          artifact: {
            sha256,
            mediaType: "text/markdown; charset=utf-8",
            storedInProjectAssets: true,
            storageBucket: "assistant-task-artifacts",
            storagePath: `${ownerId}/${jobId}/${leaseId}/${sha256}.md`
          }
        }},
        { id: "quality_review", status: "task_quality_reviewed", output: { contentPresent: true, review: "Synthetic quality review passed." } }
      ]
    }
  };
}

test("download route returns the current owner-bound private artifact only after storage hash verification", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  const calls = [];
  const bytes = new TextEncoder().encode(content);
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/rest/v1/assistant_jobs?")) return {
      ok: true, status: 200, json: async () => [makeJob()]
    };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return storedResponse(bytes);
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/markdown/);
    assert.match(response.headers.get("content-disposition") || "", /Synthetic-private-draft\.md/);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const body = await response.text();
    assert.match(body, /Verified synthetic private task draft/);
    assert.match(body, /بازبینی مدل انجام شده؛ تأیید انسانی همچنان لازم است/);
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, new RegExp("owner_id=eq\\." + ownerId));
    assert.match(calls[1].url, new RegExp(ownerId + "/" + jobId + "/" + leaseId));
    assert.equal(calls[0].init.headers.Authorization, "Bearer " + accessToken);
    assert.equal(calls[1].init.headers.Authorization, "Bearer " + accessToken);
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test("download route refuses storage content whose bytes do not match the recorded SHA-256", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  const alteredBytes = new TextEncoder().encode("tampered content");
  globalThis.fetch = async (url) => {
    if (String(url).includes("/rest/v1/assistant_jobs?")) return {
      ok: true, status: 200, json: async () => [makeJob()]
    };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return storedResponse(alteredBytes);
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 409);
    assert.doesNotMatch(await response.text(), /Verified synthetic private task draft/);
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test("download route requires an authenticated owner before querying Supabase", async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("No query should run"); };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(""), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 401);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("download route rejects an authenticated non-owner before querying private artifacts", async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("No query should run"); };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest("synthetic-non-owner-token"), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 403);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

const browserContent = "Read-only browser report awaiting owner review.";
const browserSha256 = createHash("sha256").update(browserContent, "utf8").digest("hex");

function makeBrowserJob({ consent = true } = {}) {
  return {
    id: jobId,
    title: "Synthetic browser report",
    status: "review_required",
    result: {
      ok: true,
      taskType: "task_execution",
      stages: [{ id: "creative_production", output: {
        kind: "browser_inspection",
        artifact: {
          sha256: browserSha256,
          mediaType: "text/markdown; charset=utf-8",
          capability: "browser_task",
          storedInProjectAssets: true,
          storageBucket: "assistant-task-artifacts",
          storagePath: `${ownerId}/${jobId}/${leaseId}/${browserSha256}.md`,
          externallyDelivered: false,
          humanReviewRequired: true,
          modelReviewIsNotHumanApproval: true
        }
      }}],
      execution: {
        outputKind: "browser_report",
        browser: { readOnly: true, externallyDelivered: false }
      },
      modelExecution: { browserConsentGranted: consent }
    }
  };
}

test("download route returns an owner-bound read-only browser report while preserving the human-review gate", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  const calls = [];
  const bytes = new TextEncoder().encode(browserContent);
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/rest/v1/assistant_jobs?")) return {
      ok: true, status: 200, json: async () => [makeBrowserJob()]
    };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return storedResponse(bytes);
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/markdown/);
    assert.match(response.headers.get("content-disposition") || "", /Synthetic-browser-report\.md/);
    const body = await response.text();
    assert.match(body, /Read-only browser report awaiting owner review/);
    assert.match(body, /نیازمند بازبینی انسانی/);
    assert.match(body, /تحویل خارجی: انجام نشده/);
    assert.equal(calls.length, 2);
    assert.match(calls[1].url, new RegExp(ownerId + "/" + jobId + "/" + leaseId));
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test("download route rejects a browser report without this job's browser consent before reading storage", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  let storageReads = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/rest/v1/assistant_jobs?")) return {
      ok: true, status: 200, json: async () => [makeBrowserJob({ consent: false })]
    };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) storageReads++;
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 409);
    assert.equal(storageReads, 0);
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test("inline preview returns only storage-verified private text after owner and SHA-256 checks", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  const calls = [];
  const bytes = new TextEncoder().encode(content);
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/rest/v1/assistant_jobs?")) return { ok: true, status: 200, json: async () => [makeJob()] };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return storedResponse(bytes);
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(accessToken, true), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.equal(data.content, content);
    assert.equal(data.artifactSha256, sha256);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test("inline preview refuses tampered private bytes instead of showing unverified job JSON", async () => {
  const previousFetch = globalThis.fetch;
  const restoreEnv = configureDownloadEnv();
  globalThis.fetch = async url => {
    if (String(url).includes("/rest/v1/assistant_jobs?")) return { ok: true, status: 200, json: async () => [makeJob()] };
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) return storedResponse(new TextEncoder().encode("tampered"));
    throw new Error("Unexpected request: " + url);
  };
  try {
    const route = await loadDownloadRoute(globalThis.fetch);
    const response = await route.GET(makeRequest(accessToken, true), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 409);
    assert.doesNotMatch(await response.text(), /Verified synthetic private task draft/);
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});