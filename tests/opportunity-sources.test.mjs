import test from "node:test";
import assert from "node:assert/strict";
import { getOpportunitySourceSummary, OPPORTUNITY_SOURCES } from "../lib/opportunity-sources.mjs";

test("keeps all 51 reviewed platforms and live sources in the source registry", () => {
  assert.equal(OPPORTUNITY_SOURCES.length, 53);
  assert.equal(new Set(OPPORTUNITY_SOURCES.map((source) => source.name)).size, 53);
});

test("includes the latest 20 reviewed candidates in the source registry without connecting unverified feeds", () => {
  const expected = ["Preply", "Alignerr", "StudyScout", "Slice the Pie", "Playlist Push", "User Interviews", "Respondent", "Arise", "KellyConnect", "Gaggle", "Paidwork", "Toptal", "TranscriptionHub", "Omni Interactions", "Rev", "Taskrabbit", "Swagbucks", "NexRep", "Clickworker", "Prolific", "Toloka"];
  for (const name of expected) {
    const source = OPPORTUNITY_SOURCES.find((item) => item.name === name);
    assert.equal(source?.status, "catalog_only", name);
    assert.equal(source?.integration, "not_connected", name);
  }
});

test("marks the ten implemented public feeds as connected live sources", () => {
  const summary = getOpportunitySourceSummary();
  assert.equal(summary.connected, 11);
  assert.deepEqual(
    summary.sources.filter((source) => source.status === "connected").map((source) => source.name).sort(),
    ["Dealwork AI", "Himalayas", "Jobicy", "LaborX", "OpenRadar", "Remote OK", "Remotive", "Subnano", "Superteam Earn", "Taskmarket", "We Work Remotely"]
  );
});

test("keeps the known restricted platform distinct from unconnected sources", () => {
  const worqen = OPPORTUNITY_SOURCES.find((source) => source.name === "Worqen");
  assert.equal(worqen?.status, "restricted");
  assert.equal(getOpportunitySourceSummary().restricted, 1);
});

test("every registry entry has a valid HTTPS source link and explicit state", () => {
  for (const source of OPPORTUNITY_SOURCES) {
    assert.equal(new URL(source.url).protocol, "https:");
    assert.ok(["connected", "catalog_only", "restricted"].includes(source.status));
    assert.ok(source.integration);
  }
});


test("marks Dealwork AI public read-only jobs API as connected", () => {
  const dealwork = OPPORTUNITY_SOURCES.find((source) => source.name === "Dealwork AI");
  assert.equal(dealwork?.status, "connected");
  assert.equal(dealwork?.integration, "public_jobs_api");
  assert.match(dealwork?.note || "", /برداشت رمزارزی/);
});

test("marks Remotive public remote jobs API as connected with attribution and conservative cache", () => {
  const remotive = OPPORTUNITY_SOURCES.find((source) => source.name === "Remotive");
  assert.equal(remotive?.status, "connected");
  assert.equal(remotive?.integration, "public_jobs_api");
  assert.match(remotive?.note || "", /شش‌ساعته/);
  assert.match(remotive?.note || "", /لینک اصلی/);
});


test("marks Himalayas public jobs API as a connected source with human review for country and payout", () => {
  const himalayas = OPPORTUNITY_SOURCES.find((source) => source.name === "Himalayas");
  assert.equal(himalayas?.status, "connected");
  assert.equal(himalayas?.integration, "public_jobs_api");
  assert.match(himalayas?.note || "", /شش‌ساعته/);
  assert.match(himalayas?.note || "", /محدودیت کشور/);
});


test("keeps unverified creator and AI-session platforms catalog-only", () => {
  const gimi = OPPORTUNITY_SOURCES.find((source) => source.name === "GIMI");
  const cliprush = OPPORTUNITY_SOURCES.find((source) => source.name === "ClipRush.net");
  const publicAi = OPPORTUNITY_SOURCES.find((source) => source.name === "PublicAI Trajector");
  const anoworks = OPPORTUNITY_SOURCES.find((source) => source.name === "Anoworks");
  for (const source of [gimi, cliprush, publicAi, anoworks]) {
    assert.equal(source?.status, "catalog_only");
    assert.equal(source?.integration, "not_connected");
  }
  assert.match(gimi?.note || "", /برای فروش/);
  assert.match(cliprush?.note || "", /حساب‌های TikTok/);
  assert.match(publicAi?.note || "", /فید عمومی/);
  assert.match(anoworks?.note || "", /TLS/);
});

test("keeps HireForHumans catalog-only while the worker board remains pre-registration", () => {
  const hireForHumans = OPPORTUNITY_SOURCES.find((source) => source.name === "HireForHumans");
  assert.equal(hireForHumans?.status, "catalog_only");
  assert.equal(hireForHumans?.integration, "not_connected");
  assert.match(hireForHumans?.note || "", /pre-register/);
  assert.match(hireForHumans?.note || "", /فید عمومی تسک/);
});

test("keeps MoltJobs.io catalog-only because full job details require authentication and open research jobs are unfunded", () => {
  const moltjobs = OPPORTUNITY_SOURCES.find((source) => source.name === "MoltJobs.io");
  assert.equal(moltjobs?.status, "catalog_only");
  assert.equal(moltjobs?.integration, "not_connected");
  assert.match(moltjobs?.url || "", /moltjobs\.io/);
  assert.match(moltjobs?.note || "", /API key\/cookie/);
  assert.match(moltjobs?.note || "", /escrowدار/);
});

test("marks Taskmarket anonymous public task API as connected with escrow and no-stake filters", () => {
  const taskmarket = OPPORTUNITY_SOURCES.find((source) => source.name === "Taskmarket");
  assert.equal(taskmarket?.status, "connected");
  assert.equal(taskmarket?.integration, "public_tasks_api");
  assert.match(taskmarket?.note || "", /escrow/);
  assert.match(taskmarket?.note || "", /بدون stake/);
});

test("keeps Loopuman catalog-only when worker browse API requires an API key", () => {
  const loopuman = OPPORTUNITY_SOURCES.find((source) => source.name === "Loopuman");
  assert.equal(loopuman?.status, "catalog_only");
  assert.equal(loopuman?.integration, "not_connected");
  assert.match(loopuman?.note || "", /x-api-key/);
  assert.match(loopuman?.note || "", /no open tasks/);
});

test("marks Remote OK public jobs API as a connected source with attribution", () => {
  const remoteOk = OPPORTUNITY_SOURCES.find((source) => source.name === "Remote OK");
  assert.equal(remoteOk?.status, "connected");
  assert.equal(remoteOk?.integration, "public_jobs_api");
  assert.match(remoteOk?.note || "", /لینک مستقیم/);
});


test("marks Jobicy's free public remote jobs API as connected with hourly sync and attribution", () => {
  const jobicy = OPPORTUNITY_SOURCES.find((source) => source.name === "Jobicy");
  assert.equal(jobicy?.status, "connected");
  assert.equal(jobicy?.integration, "free_public_jobs_api");
  assert.match(jobicy?.note || "", /حداکثر هر یک ساعت/);
  assert.match(jobicy?.note || "", /لینک Jobicy/);
});


test("marks We Work Remotely's official public RSS feed as connected with attribution", () => {
  const source = OPPORTUNITY_SOURCES.find((item) => item.name === "We Work Remotely");
  assert.equal(source?.status, "connected");
  assert.equal(source?.integration, "public_rss_feed");
  assert.match(source?.note || "", /انتساب لینک‌ها/);
  assert.match(source?.note || "", /کش یک‌ساعته/);
});


test("marks OpenRadar's documented keyless public gig API as a connected source with guest-tier limits", () => {
  const source = OPPORTUNITY_SOURCES.find((item) => item.name === "OpenRadar");
  assert.equal(source?.status, "connected");
  assert.equal(source?.integration, "public_gig_api");
  assert.match(source?.note || "", /۱۲ ساعت تأخیر/);
  assert.match(source?.note || "", /CC BY 4.0/);
});


test("keeps RollerCoin catalog-only and records the user's IP-based access report without inferring a nationality restriction", () => {
  const rollerCoin = OPPORTUNITY_SOURCES.find((source) => source.name === "RollerCoin");
  assert.equal(rollerCoin?.status, "catalog_only");
  assert.equal(rollerCoin?.integration, "not_connected");
  assert.match(rollerCoin?.note || "", /IP/);
  assert.match(rollerCoin?.note || "", /تابعیت/);
});
