import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOpenRadarLeads } from "../lib/openradar-feed.mjs";

const base = {
  id: "lead-123",
  type: "gig",
  title: "Edit short promotional videos for a product launch",
  text: "Client needs three short video edits from supplied footage.",
  url: "https://client.example/projects/123",
  canonicalUrl: "https://client.example/projects/123",
  author: "Example client",
  city: "Remote",
  isRemote: true,
  rawSalary: "$150 fixed",
  score: 82,
  verdict: "strong",
  publishedAt: "2026-12-05T10:00:00.000Z",
  category: "Video and animation"
};

test("normalizes public creative gigs and preserves original listing URLs", () => {
  const [job] = normalizeOpenRadarLeads({ leads: [base] });
  assert.equal(job.title, base.title);
  assert.equal(job.stream, "ویدئو");
  assert.equal(job.sourceType, "freelance");
  assert.equal(job.url, base.canonicalUrl);
  assert.equal(job.salary, "$150 fixed");
  assert.match(job.actionNote, /۱۲ ساعت تأخیر/);
  assert.match(job.paymentNote, /تضمین نمی‌کند/);
});

test("classifies design from category and skills even when title is generic", () => {
  const [job] = normalizeOpenRadarLeads([{ ...base, title: "Creative production brief", text: "Prepare assets", category: "Design", skills: ["graphic design"] }]);
  assert.equal(job.stream, "عکس و طراحی");
});

test("does not ingest employment listings, skip verdicts, or unrelated gigs", () => {
  const rows = [
    { ...base, type: "job" },
    { ...base, verdict: "skip" },
    { ...base, title: "Senior backend engineer", text: "Build APIs" }
  ];
  assert.deepEqual(normalizeOpenRadarLeads(rows), []);
});

test("rejects unsafe URLs, upfront fees, and explicit country-only restrictions", () => {
  const rows = [
    { ...base, url: "http://client.example/project" , canonicalUrl: null },
    { ...base, text: "Edit videos after paying a mandatory upfront deposit." },
    { ...base, text: "Video editing for United States residents only." }
  ];
  assert.deepEqual(normalizeOpenRadarLeads(rows), []);
});

test("handles missing optional fields without inventing payout or date", () => {
  const [job] = normalizeOpenRadarLeads([{ ...base, rawSalary: "", normalizedUsdMin: null, normalizedUsdMax: null, budget: null, publishedAt: "not-a-date", createdAt: null }]);
  assert.equal(job.salary, "بودجه مشخص نشده");
  assert.equal(job.postedAt, null);
  assert.match(job.paymentNote, /روش پرداخت/);
});

test("strips markup and ignores malformed records", () => {
  const [job] = normalizeOpenRadarLeads([
    null,
    { ...base, text: "<p>Client needs <strong>video editing</strong>.</p><script>alert(1)</script>" }
  ]);
  assert.equal(job.description, "Client needs video editing .");
  assert.doesNotMatch(job.description, /script|alert|</);
});
