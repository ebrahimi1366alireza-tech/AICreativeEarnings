import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBrowserRelayNode, selectNextBrowserRelayNode } from "../lib/browser-relay-node-scheduler.mjs";

const now = Date.parse("2027-01-02T12:00:00.000Z");
const base = {
  id: "node-a", enabled: true, paid: false, verifiedFreeTier: true, termsVerified: true,
  browserRelayPermitted: true, mode: "https_relay", relayUrl: "https://relay-a.example.net",
  healthStatus: "healthy", healthObservedAt: "2027-01-02T11:59:00.000Z",
  vcpu: 2, memoryGiB: 8, diskGiB: 20, persistentStorage: true, encryptedSessionRestore: true,
  quotaPeriod: "daily", quotaUnit: "active_minutes", quotaLimit: 600, quotaUsed: 100,
  quotaReserved: 50, quotaObservedAt: "2027-01-02T11:58:00.000Z",
  resetAt: "2027-01-03T00:00:00.000Z", safetyMarginRatio: 0.1, priority: 1
};

test("selects an explicitly permitted, healthy, adequately sized free browser node", () => {
  const result = evaluateBrowserRelayNode(base, { now, requestedUnits: 10 });
  assert.equal(result.available, true);
  assert.equal(result.remaining, 390);
  assert.equal(result.relayUrl, "https://relay-a.example.net");
});

test("fails closed for unverified terms, paid routes, and unverified free tiers", () => {
  assert.equal(evaluateBrowserRelayNode({ ...base, termsVerified: false }, { now }).status, "terms_unverified");
  assert.equal(evaluateBrowserRelayNode({ ...base, browserRelayPermitted: false }, { now }).status, "terms_unverified");
  assert.equal(evaluateBrowserRelayNode({ ...base, paid: true }, { now }).status, "paid_route_blocked");
  assert.equal(evaluateBrowserRelayNode({ ...base, verifiedFreeTier: false }, { now }).status, "free_tier_unverified");
});

test("rejects small VPS nodes instead of pretending their RAM can be pooled", () => {
  const result = evaluateBrowserRelayNode({ ...base, memoryGiB: 0.5, vcpu: 1 }, { now });
  assert.equal(result.status, "insufficient_resources");
  assert.equal(result.available, false);
});

test("requires a fresh healthy probe and encrypted persistent session restore", () => {
  assert.equal(evaluateBrowserRelayNode({ ...base, healthStatus: "unhealthy" }, { now }).status, "unhealthy");
  assert.equal(evaluateBrowserRelayNode({ ...base, healthObservedAt: "2027-01-02T10:00:00.000Z" }, { now }).status, "unhealthy");
  assert.equal(evaluateBrowserRelayNode({ ...base, persistentStorage: false }, { now }).status, "session_storage_unavailable");
  assert.equal(evaluateBrowserRelayNode({ ...base, encryptedSessionRestore: false }, { now }).status, "session_storage_unavailable");
});

test("rejects incomplete or stale quota snapshots", () => {
  assert.equal(evaluateBrowserRelayNode({ ...base, quotaUsed: null }, { now }).status, "quota_unknown");
  assert.equal(evaluateBrowserRelayNode({ ...base, quotaObservedAt: "2027-01-02T10:00:00.000Z" }, { now }).status, "quota_stale");
  assert.equal(evaluateBrowserRelayNode({ ...base, resetAt: null }, { now }).status, "quota_unknown");
});

test("does not assume quota resets until a fresh post-reset snapshot confirms it", () => {
  const due = { ...base, quotaUsed: 600, quotaReserved: 0, resetAt: "2027-01-02T11:00:00.000Z", quotaObservedAt: "2027-01-02T11:55:00.000Z" };
  assert.equal(evaluateBrowserRelayNode(due, { now }).status, "quota_reset_unconfirmed");
  const confirmed = { ...due, resetConfirmed: true, quotaUsed: 25, quotaReserved: 5, quotaObservedAt: "2027-01-02T11:55:00.000Z" };
  const result = evaluateBrowserRelayNode(confirmed, { now });
  assert.equal(result.available, true);
  assert.equal(result.used, 25);
  assert.equal(result.reserved, 5);
  assert.equal(result.resetObserved, true);
});

test("reserves quota conservatively and blocks when requested work exceeds remaining budget", () => {
  const result = evaluateBrowserRelayNode({ ...base, quotaLimit: 200, quotaUsed: 100, quotaReserved: 70 }, { now, requestedUnits: 20 });
  assert.equal(result.status, "quota_exhausted");
  assert.equal(result.remaining, 10);
});

test("selects next eligible node, skipping attempted and exhausted nodes", () => {
  const result = selectNextBrowserRelayNode([
    { ...base, id: "primary", quotaUsed: 600 },
    { ...base, id: "secondary", priority: 2 },
    { ...base, id: "tertiary", priority: 3 }
  ], { now, requestedUnits: 10, attemptedIds: ["secondary"] });
  assert.equal(result.selected.id, "tertiary");
});

test("returns no node and never falls back to paid when every free node is unavailable", () => {
  const result = selectNextBrowserRelayNode([{ ...base, paid: true }], { now });
  assert.equal(result.selected, null);
  assert.equal(result.reason, "no_eligible_free_browser_relay_node");
});

test("rejects insecure relay URLs and invalid safety margins", () => {
  assert.equal(evaluateBrowserRelayNode({ ...base, relayUrl: "http://relay.example.net" }, { now }).status, "invalid_endpoint");
  assert.equal(evaluateBrowserRelayNode({ ...base, safetyMarginRatio: 0.9 }, { now }).status, "invalid_quota_policy");
});