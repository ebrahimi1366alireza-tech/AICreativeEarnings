import test from "node:test";
import assert from "node:assert/strict";
import { evaluateFreeTierCapacity, scheduleAfterQuotaExhaustion } from "../lib/free-tier-resource-governor.mjs";

const now = Date.parse("2026-12-24T00:00:00.000Z");
const provider = (overrides = {}) => ({
  id: "tinyfish-search-fetch",
  enabled: true,
  free: true,
  paid: false,
  metered: false,
  limit: 100,
  used: 25,
  observedAt: new Date(now).toISOString(),
  windowResetsAt: "2026-12-25T00:00:00.000Z",
  ...overrides
});

test("selects only an explicitly free provider with a fresh positive quota", () => {
  const result = evaluateFreeTierCapacity([provider()], { now });
  assert.equal(result.status, "available");
  assert.equal(result.selectedProvider, "tinyfish-search-fetch");
});

test("fails closed for stale, missing, paid, or metered quota data", () => {
  for (const candidate of [
    provider({ observedAt: "2026-12-23T23:00:00.000Z" }),
    provider({ observedAt: undefined }),
    provider({ free: undefined }),
    provider({ paid: undefined }),
    provider({ metered: undefined }),
    provider({ paid: true }),
    provider({ metered: true }),
    provider({ limit: undefined })
  ]) {
    const result = evaluateFreeTierCapacity([candidate], { now });
    assert.equal(result.selectedProvider, null);
  }
});

test("does not select exhausted quota and schedules only from known reset", () => {
  const result = evaluateFreeTierCapacity([provider({ used: 100 })], { now });
  assert.equal(result.status, "quota_exhausted_or_waiting_for_reset");
  assert.equal(scheduleAfterQuotaExhaustion(result).resumeAt, "2026-12-25T00:00:00.000Z");
});

test("does not guess a reset when quota metadata is unavailable", () => {
  const result = evaluateFreeTierCapacity([provider({ windowResetsAt: "" })], { now });
  assert.equal(scheduleAfterQuotaExhaustion(result).status, "paused_quota_unknown");
});

test("chooses the next eligible free provider when the first is exhausted", () => {
  const result = evaluateFreeTierCapacity([
    provider({ used: 100 }),
    provider({ id: "github-actions", limit: 1000, used: 10 })
  ], { now });
  assert.equal(result.selectedProvider, "github-actions");
});


test("fails closed when a quota snapshot is timestamped in the future", () => {
  const result = evaluateFreeTierCapacity([provider({ observedAt: "2026-12-24T00:01:00.000Z" })], { now });
  assert.equal(result.selectedProvider, null);
  assert.equal(result.status, "quota_unknown");
});


test("does not schedule from stale or mixed quota snapshots", () => {
  const stale = evaluateFreeTierCapacity([provider({ used: 100, observedAt: "2026-12-23T23:00:00.000Z" })], { now });
  assert.equal(scheduleAfterQuotaExhaustion(stale).status, "paused_quota_unknown");

  const mixed = evaluateFreeTierCapacity([
    provider({ used: 100 }),
    provider({ id: "unknown-provider", free: undefined })
  ], { now });
  assert.equal(scheduleAfterQuotaExhaustion(mixed).status, "paused_quota_unknown");
});
