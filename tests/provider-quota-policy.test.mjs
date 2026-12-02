import test from "node:test";
import assert from "node:assert/strict";
import { evaluateProviderAvailability, selectNextFreeProvider } from "../lib/provider-quota-policy.mjs";

const base = {
  id: "provider-a", enabled: true, mode: "api", verifiedFreeTier: true,
  paid: false, period: "monthly", quotaLimit: 1000, quotaUsed: 250,
  resetAt: "2026-12-01T00:00:00.000Z", observedAt: "2026-11-30T06:00:00.000Z", priority: 1, model: "free-model",
  baseUrl: "https://api.example.test/v1"
};

test("allows only an explicitly verified free API route with a known quota", () => {
  const result = evaluateProviderAvailability(base, Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(result.available, true);
  assert.equal(result.remaining, 750);
  assert.equal(result.period, "monthly");
});

test("blocks unverified, paid, and manual-only providers", () => {
  assert.equal(evaluateProviderAvailability({ ...base, verifiedFreeTier: false }).status, "free_tier_unverified");
  assert.equal(evaluateProviderAvailability({ ...base, paid: true }).status, "paid_route_blocked");
  assert.equal(evaluateProviderAvailability({ ...base, mode: "manual" }).status, "manual_only");
});

test("does not guess quota when limit, usage, or period is unknown", () => {
  assert.equal(evaluateProviderAvailability({ ...base, quotaLimit: null }).status, "quota_unknown");
  assert.equal(evaluateProviderAvailability({ ...base, quotaUsed: undefined }).status, "quota_unknown");
  assert.equal(evaluateProviderAvailability({ ...base, period: "unknown" }).status, "quota_unknown");
});

test("blocks missing, stale, and implausibly future quota snapshots", () => {
  assert.equal(evaluateProviderAvailability({ ...base, observedAt: null }).reason, "snapshot_timestamp_missing");
  const stale = evaluateProviderAvailability({ ...base, observedAt: "2026-11-28T00:00:00Z" }, Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(stale.status, "quota_stale");
  const future = evaluateProviderAvailability({ ...base, observedAt: "2026-12-02T00:00:00Z" }, Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(future.reason, "snapshot_timestamp_in_future");
});

test("blocks recurring quota snapshots without an authoritative reset time", () => {
  const result = evaluateProviderAvailability({ ...base, resetAt: null }, Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(result.available, false);
  assert.equal(result.status, "quota_unknown");
  assert.equal(result.reason, "reset_time_missing");
});

test("marks exhausted monthly quota unavailable until its reset", () => {
  const result = evaluateProviderAvailability({ ...base, quotaUsed: 1000 }, Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(result.available, false);
  assert.equal(result.status, "quota_exhausted");
  assert.equal(result.resetAt, base.resetAt);
});

test("recognizes a recorded reset without carrying old-window usage forward", () => {
  const result = evaluateProviderAvailability(base, Date.parse("2026-12-01T00:00:01Z"));
  assert.equal(result.available, true);
  assert.equal(result.used, 0);
  assert.equal(result.remaining, 1000);
  assert.equal(result.resetObserved, true);
});

test("selects the next eligible provider and skips attempted or exhausted providers", () => {
  const providers = [
    { ...base, id: "primary", priority: 1, quotaUsed: 1000 },
    { ...base, id: "secondary", priority: 2, quotaUsed: 100 },
    { ...base, id: "third", priority: 3, quotaUsed: 0 }
  ];
  const result = selectNextFreeProvider(providers, ["secondary"], Date.parse("2026-11-30T12:00:00Z"));
  assert.equal(result.selected.id, "third");
});

test("never routes to paid fallback when no free provider remains", () => {
  const result = selectNextFreeProvider([{ ...base, paid: true }]);
  assert.equal(result.selected, null);
  assert.equal(result.reason, "no_verified_free_provider_available");
});
