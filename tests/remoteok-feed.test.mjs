import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRemoteOkJobs } from "../lib/remoteok-feed.mjs";

const job = (overrides = {}) => ({
  id: "12345",
  slug: "remote-graphic-designer-example-12345",
  position: "Graphic Designer",
  company: "Example Studio",
  location: "Worldwide",
  tags: ["design", "contract"],
  description: "Create product graphics, campaign visuals, and social media assets.",
  salary_min: 60000,
  salary_max: 80000,
  date: "2026-11-27T09:00:00Z",
  original: true,
  ...overrides
});

test("normalizes a creative Remote OK listing with attribution and salary", () => {
  const [result] = normalizeRemoteOkJobs([{ legal: "API terms" }, job()]);
  assert.equal(result.stream, "عکس و طراحی");
  assert.equal(result.sourceType, "freelance");
  assert.equal(result.contractType, true);
  assert.equal(result.company, "Example Studio");
  assert.match(result.salary, /60,000-80,000/);
  assert.equal(result.url, "https://remoteok.com/remote-jobs/remote-graphic-designer-example-12345");
  assert.equal(result.source, "Remote OK · فید عمومی فرصت‌های دورکار");
});

test("keeps employment roles distinct from contract roles", () => {
  const [result] = normalizeRemoteOkJobs([job({ position: "Video Editor", tags: ["video", "full-time"] })]);
  assert.equal(result.stream, "ویدئو");
  assert.equal(result.sourceType, "employment");
  assert.equal(result.contractType, false);
});

test("includes legitimate general remote roles beyond creative categories", () => {\n  const [result] = normalizeRemoteOkJobs([job({ position: "Data Entry Specialist", tags: ["admin", "remote"], description: "Enter and validate records in a web dashboard." })]);\n  assert.equal(result.stream, "دورکاری عمومی");\n  assert.equal(result.sourceType, "employment");\n});\n\ntest("excludes listings explicitly restricted to another country", () => {
  for (const location of ["US Only", "United States only", "Only UK", "Canada residents only", "Must be based in Australia"]) {
    assert.deepEqual(normalizeRemoteOkJobs([job({ location })]), [], location);
  }
});

test("keeps worldwide and unclear locations for manual eligibility review", () => {
  for (const location of ["Worldwide", "Remote", "Location not specified", "Europe"]) {
    assert.equal(normalizeRemoteOkJobs([job({ location })]).length, 1, location);
  }
});

test("ignores unrelated, duplicate, and prohibited game-install listings", () => {
  assert.deepEqual(normalizeRemoteOkJobs([
    job({ position: "Account Manager", description: "Manage client accounts and sales." }),
    job({ original: false }),
    job({ position: "Install mobile game and earn", description: "Game testing." })
  ]), []);
});

test("rejects unsafe slugs and handles malformed payloads", () => {
  assert.deepEqual(normalizeRemoteOkJobs(null), []);
  assert.deepEqual(normalizeRemoteOkJobs({ jobs: [job()] }), []);
  assert.deepEqual(normalizeRemoteOkJobs([job({ slug: "https://evil.example/x" })]), []);
});
