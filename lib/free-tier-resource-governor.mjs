/**
 * Free-tier resource governor.
 *
 * Pure policy layer: callers must supply authoritative quota snapshots from a
 * durable store/provider. Missing or stale quota data fails closed. This module
 * never upgrades plans, tops up wallets, or silently selects a metered provider.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

function validCounter(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validProvider(provider) {
  return provider && typeof provider.id === "string" &&
    provider.id.trim() && provider.enabled === true && provider.free === true &&
    provider.paid === false && provider.metered === false &&
    Number.isSafeInteger(provider.limit) && provider.limit > 0 &&
    validCounter(provider.used) &&
    Number.isFinite(Date.parse(provider.windowResetsAt)) &&
    Date.parse(provider.windowResetsAt) > 0;
}

export function evaluateFreeTierCapacity(providers, {
  now = Date.now(),
  maxSnapshotAgeMs = 5 * 60 * 1000
} = {}) {
  if (!Array.isArray(providers) || !Number.isFinite(now)) {
    return { status: "quota_unknown", selectedProvider: null, candidates: [] };
  }

  const candidates = providers.map((provider) => {
    const observedAt = Date.parse(provider?.observedAt || "");
    const fresh = Number.isFinite(observedAt) &&
      observedAt <= now && now - observedAt <= maxSnapshotAgeMs;
    const valid = validProvider(provider);
    const remaining = valid ? Math.max(0, provider.limit - provider.used) : 0;
    const resetAt = valid ? Date.parse(provider.windowResetsAt) : null;
    const available = valid && fresh && remaining > 0 && resetAt > now;
    return {
      id: typeof provider?.id === "string" ? provider.id : null,
      available,
      remaining,
      resetsAt: resetAt ? new Date(resetAt).toISOString() : null,
      reason: !valid ? "provider_not_explicitly_free_or_quota_unknown"
        : !fresh ? "quota_snapshot_stale_or_missing"
        : resetAt <= now ? "quota_window_expired_waiting_for_refresh"
        : remaining <= 0 ? "free_quota_exhausted"
        : "available"
    };
  });

  const selected = candidates.find((item) => item.available);
  if (selected) {
    return { status: "available", selectedProvider: selected.id, candidates };
  }
  const anyValidFresh = providers.some((provider) => validProvider(provider) &&
    Number.isFinite(Date.parse(provider.observedAt)) &&
    Date.parse(provider.observedAt) <= now &&
    now - Date.parse(provider.observedAt) <= maxSnapshotAgeMs);
  return {
    status: anyValidFresh ? "quota_exhausted_or_waiting_for_reset" : "quota_unknown",
    selectedProvider: null,
    candidates
  };
}

/**
 * Return a safe scheduling decision. A task may only be queued for quota reset
 * when every candidate has a trustworthy reset timestamp. Otherwise it stays
 * paused for operator review instead of guessing a reset time.
 */
export function scheduleAfterQuotaExhaustion(capacity) {
  if (!capacity || !Array.isArray(capacity.candidates) || capacity.selectedProvider) {
    return { status: "not_needed", resumeAt: null };
  }
  if (capacity.status !== "quota_exhausted_or_waiting_for_reset" ||
      capacity.candidates.length === 0 ||
      capacity.candidates.some((item) => item.reason !== "free_quota_exhausted" || !item.resetsAt)) {
    return { status: "paused_quota_unknown", resumeAt: null };
  }
  const resets = capacity.candidates.map((item) => Date.parse(item.resetsAt));
  if (resets.some((value) => !Number.isFinite(value))) {
    return { status: "paused_quota_unknown", resumeAt: null };
  }
  return {
    status: "queued_for_quota_reset",
    resumeAt: new Date(Math.min(...resets)).toISOString()
  };
}

export const FREE_TIER_GOVERNOR_LIMITS = Object.freeze({
  maxSnapshotAgeMs: 5 * 60 * 1000,
  resetGraceMs: DAY_MS
});
