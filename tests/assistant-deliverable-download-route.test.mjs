import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const ownerId = "00000000-0000-4000-8000-000000000001";
const jobId = "00000000-0000-4000-8000-000000000002";
const leaseId = "00000000-0000-4000-8000-000000000003";
const token = "synthetic-owner-token";
const draft = "# Private task output\n\nSynthetic Markdown body.";
const bytes = new TextEncoder().encode(draft);
const hash = createHash("sha256").update(bytes).digest("hex");
const storagePath = `${ownerId}/${jobId}/${leaseId}/${hash}.md`;

class FakeNextResponse {
  constructor(body, init = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.headers = new Headers(init.headers ?? {});
  }
  static json(body, init = {}) {
    return new FakeNextResponse(body, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }
    });
  }
}

function loadRoute() {
  const source = readFileSync("app/api/assistants/jobs/[id]/deliverable/route.ts", "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const mod = { exports: {} };
  const routeRequire = id => {
    if (id === "next/server") return { NextResponse: FakeNextResponse };
    if (id === "@/lib/supabase-auth") return {
      getSupabaseUser: async accessToken => accessToken === token
        ? { id: ownerId, email: "synthetic@example.invalid" }
        : accessToken === "synthetic-non-owner-token"
          ? { id: "another-user-002", email: "another@example.invalid" }
          : null
    };
    if (id === "@/lib/assistant-deliverable-export.mjs") return require("../lib/assistant-deliverable-export.mjs");
    return require(id);
  };
  new Function("require", "module", "exports", compiled)(routeRequire, mod, mod.exports);
  return mod.exports;
}

function makeJob({ path = storagePath, artifactHash = hash, owner = ownerId } = {}) {
  return {
    id: jobId,
    title: "Private output / final",
    status: "review_required",
    result: {
      ok: true,
      taskType: "task_execution",
      execution: { performed: true, outputKind: "text_draft" },
      stages: [{ id: "creative_production", output: {
        kind: "text_draft",
        content: draft,
        model: "synthetic-model",
        artifact: {
          sha256: artifactHash,
          storageBucket: "assistant-task-artifacts",
          storagePath: path
        }
      }}]
    },
    owner_id: owner
  };
}

function request(accessToken = token) {
  return {
    cookies: {
      get: name => name === "creativeops_supabase_access" && accessToken
        ? { value: accessToken }
        : undefined
    }
  };
}

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

async function withRoute({ rows = [makeJob()], storedBytes = bytes, accessToken = token } = {}, run) {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const previousOwnerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
  const calls = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "synthetic-publishable-key";
  process.env.JOB_INTELLIGENCE_OWNER_EMAIL = "synthetic@example.invalid";
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("/rest/v1/assistant_jobs?")) return jsonResponse(rows);
    if (String(url).includes("/storage/v1/object/authenticated/assistant-task-artifacts/")) {
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => storedBytes.buffer.slice(storedBytes.byteOffset, storedBytes.byteOffset + storedBytes.byteLength)
      };
    }
    throw new Error("Unexpected synthetic fetch: " + url);
  };
  try {
    const route = loadRoute();
    const result = await route.GET(request(accessToken), { params: Promise.resolve({ id: jobId }) });
    await run({ result, calls });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = previousKey;
    if (previousOwnerEmail === undefined) delete process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
    else process.env.JOB_INTELLIGENCE_OWNER_EMAIL = previousOwnerEmail;
  }
}

test("download route serves the owner-bound private artifact only after SHA-256 verification", async () => {
  await withRoute({}, async ({ result, calls }) => {
    assert.equal(result.status, 200);
    assert.match(result.headers.get("content-type"), /text\/markdown/);
    assert.match(result.headers.get("content-disposition"), /attachment; filename="Private-output-final\.md"/);
    assert.match(result.body, /# Private task output/);
    assert.match(result.body, /Synthetic Markdown body/);
    assert.match(result.body, /تحویل خارجی: انجام نشده/);
    assert.match(calls[0].url, new RegExp("owner_id=eq\\." + ownerId));
    assert.match(calls[1].url, /storage\/v1\/object\/authenticated\/assistant-task-artifacts/);
    assert.equal(calls[1].init.headers.Authorization, "Bearer " + token);
  });
});

test("download route rejects unauthenticated requests before querying Supabase", async () => {
  await withRoute({ accessToken: null }, async ({ result, calls }) => {
    assert.equal(result.status, 401);
    assert.equal(calls.length, 0);
  });
});

test("download route does not disclose another owner's job", async () => {
  await withRoute({ rows: [] }, async ({ result, calls }) => {
    assert.equal(result.status, 404);
    assert.equal(calls.length, 1);
  });
});

test("download route rejects a stored artifact whose bytes no longer match its SHA-256", async () => {
  const altered = new TextEncoder().encode("# Tampered output");
  await withRoute({ storedBytes: altered }, async ({ result, calls }) => {
    assert.equal(result.status, 409);
    assert.match(result.body.error, /یکپارچگی فایل ذخیره‌شده تأیید نشد/);
    assert.equal(calls.length, 2);
  });
});

test("download route rejects a storage path outside the exact owner/job/lease/hash layout", async () => {
  const job = makeJob({ path: `${ownerId}/${jobId}/${leaseId}/${"b".repeat(64)}.md` });
  await withRoute({ rows: [job] }, async ({ result, calls }) => {
    assert.equal(result.status, 409);
    assert.match(result.body.error, /مسیر فایل ذخیره‌شده معتبر نیست/);
    assert.equal(calls.length, 1);
  });
});

test("non-owner cannot download another account's assistant artifact through the API", async () => {
  const previousFetch = globalThis.fetch;
  const previousOwnerEmail = process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
  let calls = 0;
  process.env.JOB_INTELLIGENCE_OWNER_EMAIL = "synthetic@example.invalid";
  globalThis.fetch = async () => { calls += 1; throw new Error("non-owner request must not reach Supabase"); };
  try {
    const route = loadRoute();
    const result = await route.GET(request("synthetic-non-owner-token"), { params: Promise.resolve({ id: jobId }) });
    assert.equal(result.status, 403);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousOwnerEmail === undefined) delete process.env.JOB_INTELLIGENCE_OWNER_EMAIL;
    else process.env.JOB_INTELLIGENCE_OWNER_EMAIL = previousOwnerEmail;
  }
});
