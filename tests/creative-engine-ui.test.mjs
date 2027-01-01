import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const component = readFileSync(new URL("../app/components/local-creative-engine.tsx", import.meta.url), "utf8");
const producer = readFileSync(new URL("../app/components/creative-producer.tsx", import.meta.url), "utf8");
const jobsRoute = readFileSync(new URL("../app/api/creative-engine/jobs/route.ts", import.meta.url), "utf8");
const assetsRoute = readFileSync(new URL("../app/api/creative-engine/assets/[assetId]/route.ts", import.meta.url), "utf8");
const healthRoute = readFileSync(new URL("../app/api/creative-engine/health/route.ts", import.meta.url), "utf8");

test("Production Studio exposes the self-hosted engine for all six capabilities", () => {
  assert.match(producer, /<LocalCreativeEngine\s*\/>/);
  for (const capability of ["text", "translation", "image", "video", "audio", "quality"]) {
    assert.match(component, new RegExp(`["']${capability}["']`));
  }
});

test("local engine submits to the owner-authenticated private worker queue without external processing flags", () => {
  assert.match(component, /fetch\("\/api\/creative-engine\/jobs"/);
  assert.match(component, /idempotencyKey:\s*crypto\.randomUUID\(\)/);
  assert.match(component, /درخواست با خطای روشن متوقف خواهد شد/);
  assert.doesNotMatch(component, /allowExternalProcessing|mediaGenerationApproved|budgetApproved/);
});

test("server derives the owner from the authenticated Supabase session", () => {
  assert.match(jobsRoute, /getSupabaseUser\(accessToken\)/);
  assert.match(jobsRoute, /ownerId:\s*user\.id/);
  assert.doesNotMatch(jobsRoute, /source\.ownerId|input\.ownerId/);
  assert.match(jobsRoute, /JOB_INTELLIGENCE_OWNER_EMAIL/);
});

test("generated media downloads are owner-authenticated and streamed privately", () => {
  assert.match(assetsRoute, /getSupabaseUser\(accessToken\)/);
  assert.match(assetsRoute, /openCreativeWorkerAssetStream/);
  assert.match(assetsRoute, /cache-control.*private, no-store/);
  assert.match(assetsRoute, /content-disposition/);
});

test("translation template cannot silently change image, video or audio jobs into translation jobs", () => {
  assert.ok(component.includes('capability === "text" && templateId === "translation" ? "translation" : capability'));
});

test("private media route supports owner-authenticated inline previews without changing download default", () => {
  assert.match(assetsRoute, /request\.nextUrl\.searchParams\.get\("preview"\) === "1"/);
  assert.match(assetsRoute, /inlinePreview \? "inline" : "attachment"/);
  assert.match(component, /asset\.mimeType\.startsWith\("image\/"\)/);
  assert.match(component, /asset\.mimeType\.startsWith\("video\/"\)/);
  assert.match(component, /asset\.mimeType\.startsWith\("audio\/"\)/);
  assert.match(component, /controls/);
  assert.match(component, /download>دریافت فایل/);
});

test("changing capability resets the prior content template to a compatible neutral default", () => {
  assert.match(component, /nextCapability === "translation" \? "translation" : nextCapability === "image" \? "image" : nextCapability === "video" \? "videoPrompt" : nextCapability === "audio" \? "audioPrompt" : "free"/);
});

test("editable text drafts can be downloaded locally without a server-side export or upload", () => {
  assert.match(component, /function downloadDraft\(\)/);
  assert.match(component, /new Blob\(\[content\], \{ type: "text\/plain;charset=utf-8" \}\)/);
  assert.match(component, /link\.download = `creative-draft-/);
  assert.match(component, /دانلود متن نهایی/);
  assert.doesNotMatch(component, /fetch\([^\n]*downloadDraft/);
});

test("editable text drafts can be copied locally through the browser clipboard", () => {
  assert.match(component, /async function copyDraft\(\)/);
  assert.match(component, /navigator\.clipboard\.writeText\(content\)/);
  assert.match(component, /کپی متن/);
  assert.match(component, /کپی شد/);
});

test("Studio checks the owner-authenticated self-hosted worker before showing readiness", () => {
  assert.match(healthRoute, /getSupabaseUser\(accessToken\)/);
  assert.match(healthRoute, /callCreativeWorkerApi/);
  assert.match(healthRoute, /ownerId=\$\{encodeURIComponent\(user\.id\)\}/);
  assert.match(component, /fetch\("\/api\/creative-engine\/health"/);
  assert.match(component, /میزبان اختصاصی متصل است/);
  assert.match(component, /HTTPS Relay هنوز در دسترس نیست/);
});

test("worker readiness is refreshed periodically without overlapping health requests", () => {
  assert.match(component, /let checking = false/);
  assert.match(component, /window\.setInterval\(\(\) => \{ void checkHealth\(\); \}, 30_000\)/);
  assert.match(component, /window\.clearInterval\(timer\)/);
});

test("private media responses isolate inline previews from active content and cross-origin embedding", () => {
  assert.match(assetsRoute, /content-security-policy": "default-src 'none'; sandbox"/);
  assert.match(assetsRoute, /cross-origin-resource-policy": "same-origin"/);
  assert.match(assetsRoute, /referrer-policy": "no-referrer"/);
  assert.match(assetsRoute, /x-frame-options": "DENY"/);
  assert.match(assetsRoute, /x-content-type-options": "nosniff"/);
  assert.match(assetsRoute, /cache-control": "private, no-store"/);
});

test("switching recent jobs clears the previous job's locally edited draft and clipboard state", () => {
  assert.match(component, /setJob\(item\); setJobId\(item\.jobId\); setEditableDraft\(""\); setCopied\(false\)/);
});

test("Production Studio filters templates by selected media capability and resets to a matching default", () => {
  assert.match(component, /listCreativeStudioTemplates\(capability\)/);
  assert.match(component, /nextCapability === "image" \? "image" : nextCapability === "video" \? "videoPrompt" : nextCapability === "audio" \? "audioPrompt"/);
});

test("queued creative jobs can be cancelled from Studio through the owner-authenticated DELETE route", () => {
  assert.match(component, /async function cancelQueuedJob\(\)/);
  assert.match(component, /\["queued", "review_required"\]\.includes\(job\.state\)/);
  assert.match(component, /method: "DELETE"/);
  assert.match(component, /لغو درخواست در صف/);
  assert.match(component, /لغو و حذف پیش‌نویس/);
  assert.match(jobsRoute, /export async function DELETE\(request: NextRequest\)/);
  assert.match(jobsRoute, /method: "DELETE"/);
});


test("failed transient creative jobs expose an owner-authenticated bounded retry action", () => {
  assert.match(component, /async function retryFailedJob\(\)/);
  assert.match(component, /retryJobId:\s*job\.jobId/);
  assert.match(component, /تلاش مجدد امن/);
  assert.match(component, /RETRYABLE_ERRORS\.has\(job\.error \|\| ""\)/);
  assert.match(jobsRoute, /source\.retryJobId/);
  assert.match(jobsRoute, /\/retry\?ownerId=/);
});
