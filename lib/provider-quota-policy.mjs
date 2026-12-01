const VALID_PERIODS = new Set(["daily", "weekly", "monthly", "rolling", "lifetime", "unknown"]);

function parseTime(value) {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/**
 * Evaluate a provider from a server-owned quota snapshot.
 * Unknown, unverified, manual-only, and paid routes are never selected.
 */
export function evaluateProviderAvailability(provider = {}, now = Date.now()) {
  const id = String(provider.id || "").trim();
  if (!id) return { available: false, status: "invalid_provider", reason: "missing_id" };
  if (provider.enabled !== true) return { id, available: false, status: "disabled", reason: "not_enabled" };
  if (provider.mode !== "api") return { id, available: false, status: "manual_only", reason: "not_api_routable" };
  if (provider.verifiedFreeTier !== true) return { id, available: false, status: "free_tier_unverified", reason: "free_tier_not_verified" };
  if (provider.paid !== false) return { id, available: false, status: "paid_route_blocked", reason: "paid_route_not_explicitly_disabled" };

  const period = VALID_PERIODS.has(provider.period) ? provider.period : "unknown";
  const limit = Number(provider.quotaLimit);
  const used = Number(provider.quotaUsed);
  const resetAt = parseTime(provider.resetAt);
  const observedAt = parseTime(provider.observedAt);
  const maxSnapshotAgeMs = Math.max(60_000, Number(provider.maxSnapshotAgeMs) || 24 * 60 * 60 * 1000);
  if (observedAt === null) {
    return { id, available: false, status: "quota_unknown", reason: "snapshot_timestamp_missing", period };
  }
  if (observedAt > now + 5 * 60 * 1000) {
    return { id, available: false, status: "quota_unknown", reason: "snapshot_timestamp_in_future", period };
  }
  // Validate completeness before freshness: an old snapshot with missing quota
  // fields is unknown, not merely stale, and must never be treated as measurable.
  const hasLimit = provider.quotaLimit !== null && provider.quotaLimit !== undefined && String(provider.quotaLimit).trim() !== "";
  const hasUsage = provider.quotaUsed !== null && provider.quotaUsed !== undefined && String(provider.quotaUsed).trim() !== "";
  if (!hasLimit || !hasUsage || !Number.isFinite(limit) || limit <= 0 || !Number.isFinite(used) || used < 0 || period === "unknown") {
    return { id, available: false, status: "quota_unknown", reason: "quota_snapshot_incomplete", period };
  }
  if (period !== "lifetime" && resetAt === null) {
    return { id, available: false, status: "quota_unknown", reason: "reset_time_missing", period };
  }

  if (now - observedAt > maxSnapshotAgeMs) {
    return { id, available: false, status: "quota_stale", reason: "snapshot_expired", period, observedAt: provider.observedAt };
  }

  const resetDue = resetAt !== null && now >= resetAt;
  const effectiveUsed = resetDue ? 0 : used;
  const remaining = Math.max(0, limit - effectiveUsed);
  if (remaining <= 0) {
    return { id, available: false, status: "quota_exhausted", reason: "quota_limit_reached", period, used: effectiveUsed, limit, remaining: 0, resetAt: provider.resetAt || null };
  }

  return {
    id, available: true, status: resetDue ? "available_after_reset" : "available",
    period, used: effectiveUsed, limit, remaining,
    resetAt: resetDue ? null : (provider.resetAt || null),
    resetObserved: resetDue
  };
}

/**
 * Select the first eligible provider by explicit priority, then remaining quota.
 * The caller must persist reservations before making an external request.
 */
export function selectNextFreeProvider(providers = [], attemptedIds = [], now = Date.now()) {
  const attempted = new Set(attemptedIds.map(String));
  const candidates = providers
    .map((provider) => ({ provider, availability: evaluateProviderAvailability(provider, now) }))
    .filter(({ provider, availability }) => availability.available && !attempted.has(String(provider.id)))
    .sort((a, b) => {
      const priorityDiff = (Number(a.provider.priority) || 100) - (Number(b.provider.priority) || 100);
      return priorityDiff || b.availability.remaining - a.availability.remaining;
    });
  if (!candidates.length) return { selected: null, reason: "no_verified_free_provider_available" };
  return {
    selected: {
      id: String(candidates[0].provider.id),
      model: String(candidates[0].provider.model || ""),
      baseUrl: String(candidates[0].provider.baseUrl || ""),
      availability: candidates[0].availability
    },
    reason: "highest_priority_eligible_provider"
  };
}
