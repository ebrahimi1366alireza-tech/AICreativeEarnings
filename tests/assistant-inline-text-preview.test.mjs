import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/components/assistant-pipeline.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../app/api/assistants/jobs/[id]/deliverable/route.ts", import.meta.url), "utf8");

test("review-required text drafts use the verified private-artifact preview component", () => {
  assert.match(source, /<VerifiedTextPreview runId=\{item\.id\} onVerifiedChange=\{/);
  const start = source.indexOf("function VerifiedTextPreview");
  const end = source.indexOf("export default function AssistantPipeline", start);
  assert.ok(start >= 0 && end > start);
  const preview = source.slice(start, end);
  assert.match(preview, /\?preview=1/);
  assert.match(preview, /data\?\.content/);
  assert.match(preview, /data\?\.artifactSha256/);
  assert.doesNotMatch(preview, /draft\.content/);
});

test("preview API uses the same owner-scoped hash-verified resolver as Markdown download", () => {
  assert.match(route, /resolveOwnedDeliverable\(/);
  assert.match(route, /ownerId: user\.id,\s*job/);
  assert.match(route, /searchParams\.get\("preview"\) === "1"/);
  assert.match(route, /artifactSha256: resolved\.artifactSha256/);
  assert.match(route, /Cache-Control": "private, no-store"/);
});

test("preview is read-only and does not approve or deliver a draft", () => {
  const start = source.indexOf("function VerifiedTextPreview");
  const end = source.indexOf("export default function AssistantPipeline", start);
  const preview = source.slice(start, end);
  assert.doesNotMatch(preview, /reviewDeliverable|approved_for_manual_delivery|assistant_manual_deliveries/);
});

test("text review decisions stay disabled until the exact private artifact hash is previewed", () => {
  assert.match(source, /onVerifiedChange\(data\.artifactSha256\)/);
  assert.match(source, /onVerifiedChange\(null\)/);
  assert.match(source, /verifiedTextPreviews\[item\.id\] !== draft\?\.artifact\?\.sha256/);
});


test("renders public web research evidence in both run history and the selected pipeline result", () => {
  assert.match(source, /function PublicResearchEvidence/);
  assert.match(source, /<PublicResearchEvidence research=\{item\.result\?\.webResearch\} \/>/);
  assert.match(source, /<PublicResearchEvidence research=\{result\.webResearch\} \/>/);
  assert.match(source, /independentVerificationPerformed/);
  assert.match(source, /رسمی‌بودن منبع، پذیرش کشور\/تابعیت، KYC، هزینه و پرداخت/);
});

test("only links HTTPS research sources without embedded credentials or sensitive query parameters", () => {
  const start = source.indexOf("function safePublicSourceUrl");
  const end = source.indexOf("function PublicResearchEvidence", start);
  assert.ok(start >= 0 && end > start);
  const helper = source.slice(start, end);
  assert.match(helper, /url\.protocol !== "https:"/);
  assert.match(helper, /url\.username \|\| url\.password/);
  assert.match(helper, /sensitiveQuery/);
});


test("renders the field-level evidence audit without implying independent verification", () => {
  assert.match(source, /evidenceAudit\?:/);
  assert.match(source, /evidenceAudit\\.fields\\.map/);
  assert.match(source, /excerpt_found_needs_human_review/);
  assert.match(source, /no_policy_source/);
  assert.match(source, /requiresSpecificListing/);
  assert.match(source, /تأیید مستقل انجام نشده/);
  assert.match(source, /هیچ عبارت استخراج‌شده‌ای به‌تنهایی پذیرش کشور/);
});
