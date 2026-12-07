import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeListingUrl,
  isQueueableDiscoveryItem,
  selectNewDiscoveryItems,
  buildDiscoveredOpportunityJob
} from "../supabase/functions/assistant-jobs-worker/discovery-scheduler.mjs";

const valid = {
  title: "Short video editing bounty",
  url: "https://example.com/jobs/123#details",
  source: "Example marketplace",
  stream: "video",
  sourceType: "freelance",
  description: "Edit short clips for a client",
  salary: "50 USDC"
};

test("normalizes only public HTTPS listing URLs", () => {
  assert.equal(normalizeListingUrl(valid.url), "https://example.com/jobs/123");
  assert.equal(normalizeListingUrl("http://example.com/job"), null);
  assert.equal(normalizeListingUrl("https://user:pass@example.com/job"), null);
  assert.equal(normalizeListingUrl("https://localhost/job"), null);
});

test("queues only creative freelance and public request listings", () => {
  assert.equal(isQueueableDiscoveryItem(valid), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, sourceType: "employment" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, url: "javascript:alert(1)" }), false);
});

test("deduplicates by canonical listing URL and respects the per-tick cap", () => {
  const existing = [{ sourceUrl: "https://example.com/jobs/123" }];
  const selected = selectNewDiscoveryItems(
    [valid, { ...valid, url: "https://example.com/jobs/456" }, { ...valid, url: "https://example.com/jobs/789" }],
    existing,
    1
  );
  assert.equal(selected.length, 1);
  assert.equal(selected[0].normalizedUrl, "https://example.com/jobs/456");
});

test("scheduled opportunity payload inherits the five saved assistant opt-ins while personal eligibility stays unknown", () => {
  const job = buildDiscoveredOpportunityJob(valid, "123e4567-e89b-42d3-a456-426614174000");
  assert.equal(job.payload.taskType, "opportunity");
  assert.equal(job.payload.allowExternalProcessing, true);
  assert.equal(job.payload.countryCheck, "هنوز بررسی نشده");
  assert.equal(job.payload.citizenshipAcceptance, "هنوز بررسی نشده");
  assert.equal(job.payload.deposit, "نامشخص");
  assert.equal(job.payload.sourceUrl, "https://example.com/jobs/123");
});


test("rejects harmful or out-of-scope creative listings before they enter the queue", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Crypto scam-victim lead generation — paid per lead" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Design a physical progress-tracking board" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Chalet-Style Weekend Home Design with steel H beam foundation" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Structural engineering load calculations for a steel foundation" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Verified faucet and allowlist quest checklist" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Draft posts promoting a token project" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Write a short fictional vignette", stream: "نوشتن و مقاله" }), false);
});


test("holds unverified Tempo payouts and public-posting tasks out of the queue", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Paid task for OUSD on Tempo" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, description: "Publish a campaign video on TikTok" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Write a short creative vignette", stream: "نوشتن و مقاله" }), false);
});


test("queues only relevant creative and microtask streams, not general employment or public-publishing tasks", () => {
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "دورکاری عمومی" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "امنیت سایبری و باگ‌بانتی" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, actionNote: "This task requires public posting on Medium." }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, title: "Analyse a token and publish your findings" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "نوشتن و مقاله" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "نظرسنجی و تحقیقات بازار" }), false);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "عکس و طراحی" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "میکروتسک و ارزیابی وب" }), true);
  assert.equal(isQueueableDiscoveryItem({ ...valid, stream: "تولید آهنگ با هوش مصنوعی" }), true);
});
