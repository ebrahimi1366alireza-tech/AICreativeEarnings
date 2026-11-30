import test from "node:test";
import assert from "node:assert/strict";
import { normalizeJobicyJobs } from "../lib/jobicy-feed.mjs";

test("normalizes eligible worldwide Jobicy roles and preserves source attribution", () => {
  const [job] = normalizeJobicyJobs({ jobs: [{
    id: 12345,
    url: "https://jobicy.com/jobs/12345-remote-content-writer",
    jobTitle: "Remote Content Writer",
    companyName: "Example Studio",
    jobGeo: "Anywhere",
    jobType: ["Contract"],
    jobIndustry: ["Writing"],
    jobDescription: "Create clear product articles and editorial content.",
    pubDate: "2026-11-29T10:00:00Z",
    jobSalaryMin: 500,
    jobSalaryMax: 900,
    jobSalaryCurrency: "USD",
    jobSalaryPeriod: "month"
  }] });
  assert.ok(job);
  assert.equal(job.id, "jobicy-12345");
  assert.equal(job.stream, "نوشتن و مقاله");
  assert.equal(job.sourceType, "freelance");
  assert.equal(job.url, "https://jobicy.com/jobs/12345-remote-content-writer");
  assert.match(job.actionNote, /پذیرش پاسپورت ایرانی/);
});

test("rejects unsafe URLs, unrelated work and explicitly restricted locations", () => {
  const jobs = normalizeJobicyJobs({ jobs: [
    { id: 1, url: "https://evil.example/jobs/1", jobTitle: "Remote Content Writer" },
    { id: 2, url: "https://jobicy.com/jobs/2-remote-game-tester", jobTitle: "Install mobile games and test them" },
    { id: 3, url: "https://jobicy.com/jobs/3-us-only-writer", jobTitle: "Remote Content Writer", jobGeo: "USA only" },
    { id: 4, url: "https://jobicy.com/jobs/4-security-engineer", jobTitle: "Security Software Engineer", jobGeo: "Anywhere", jobIndustry: ["Cybersecurity"] }
  ] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].id, "jobicy-4");
  assert.equal(jobs[0].stream, "امنیت سایبری و باگ‌بانتی");
});
