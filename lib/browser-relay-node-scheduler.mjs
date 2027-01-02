const PERIODS = new Set(["daily", "weekly", "monthly", "rolling", "lifetime"]);
const MIN_BROWSER_RESOURCES = Object.freeze({ vcpu: 2, memoryGiB: 8, diskGiB: 15 });

function timestamp(value) {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function finiteNonNegative(value) {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function unavailable(id, status, reason) {
  return { id: id || null, available: false, status, reason };
}

/**
 * Evaluate one self-hosted browser Relay node using only an authoritative,
 * server-owned snapshot. Unknown terms, health, resources, or quota fail closed.
 */
export function evaluateBrowserRelayNode(node = {}, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const requestedUnits = finiteNonNegative(options.requestedUnits ?? 1);
  const id = String(node.id || "").trim();
  if (!id) return unavailable(null, "invalid_node", "missing_node_id");
  if (node.enabled !== true) return unavailable(id, "disabled", "node_not_enabled");
  if (node.paid !== false) return unavailable(id, "paid_route_blocked", "paid_route_not_explicitly_disabled");
  if (node.verifiedFreeTier !== true) return unavailable(id, "free_tier_unverified", "free_tier_not_verified");
  if (node.termsVerified !== true || node.browserRelayPermitted !== true) {
    return unavailable(id, "terms_unverified", "provider_terms_do_not_explicitly_allow_browser_relay");
  }
  if (node.mode !== "https_relay") return unavailable(id, "unsupported_mode", "node_is_not_an_https_relay");
  if (requestedUnits === null || requestedUnits <= 0) return unavailable(id, "invalid_reservation", "requested_quota_units_must_be_positive");

  let relayUrl;
  try { relayUrl = new URL(String(node.relayUrl || "")); } catch {
    return unavailable(id, "invalid_endpoint", "relay_url_invalid");
  }
  if (relayUrl.protocol !== "https:" || relayUrl.username || relayUrl.password || relayUrl.search || relayUrl.hash) {
    return unavailable(id, "invalid_endpoint", "relay_url_must_be_clean_https_origin");
  }

  const healthAt = timestamp(node.healthObservedAt);
  const maxHealthAgeMs = Math.max(30_000, Number(node.maxHealthAgeMs) || 5 * 60_000);
  if (node.healthStatus !== "healthy" || healthAt === null || healthAt > now + 60_000 || now - healthAt > maxHealthAgeMs) {
    return unavailable(id, "unhealthy", "health_snapshot_missing_stale_or_unhealthy");
  }

  const resources = {
    vcpu: finiteNonNegative(node.vcpu),
    memoryGiB: finiteNonNegative(node.memoryGiB),
    diskGiB: finiteNonNegative(node.diskGiB)
  };
  if (Object.entries(MIN_BROWSER_RESOURCES).some(([key, minimum]) => resources[key] === null || resources[key] < minimum)) {
    return { ...unavailable(id, "insufficient_resources", "browser_node_below_minimum_resource_floor"), required: MIN_BROWSER_RESOURCES, actual: resources };
  }
  if (node.persistentStorage !== true || node.encryptedSessionRestore !== true) {
    return unavailable(id, "session_storage_unavailable", "persistent_encrypted_session_restore_not_verified");
  }

  const period = String(node.quotaPeriod || "");
  const unit = String(node.quotaUnit || "").trim();
  const limit = finiteNonNegative(node.quotaLimit);
  const used = finiteNonNegative(node.quotaUsed);
  const reserved = finiteNonNegative(node.quotaReserved ?? 0);
  const observedAt = timestamp(node.quotaObservedAt);
  const resetAt = timestamp(node.resetAt);
  const maxQuotaAgeMs = Math.max(60_000, Number(node.maxQuotaAgeMs) || 15 * 60_000);
  if (!PERIODS.has(period) || !unit || limit === null || limit <= 0 || used === null || reserved === null || observedAt === null) {
    return unavailable(id, "quota_unknown", "quota_snapshot_incomplete");
  }
  if (period !== "lifetime" && resetAt === null) return unavailable(id, "quota_unknown", "quota_reset_time_missing");
  if (observedAt > now + 60_000 || now - observedAt > maxQuotaAgeMs) {
    return unavailable(id, "quota_stale", "quota_snapshot_stale_or_from_future");
  }

  let effectiveUsed = used;
  let effectiveReserved = reserved;
  let resetObserved = false;
  if (period !== "lifetime" && resetAt <= now) {
    if (node.resetConfirmed !== true || observedAt < resetAt) {
      return unavailable(id, "quota_reset_unconfirmed", "provider_reset_not_confirmed_by_post_reset_snapshot");
    }
    // The provider's fresh post-reset usage snapshot is authoritative. Never
    // zero counters locally: work may already have consumed quota in the new period.
    resetObserved = true;
  }

  const marginRatio = Number(node.safetyMarginRatio ?? 0.1);
  if (!Number.isFinite(marginRatio) || marginRatio < 0 || marginRatio >= 0.5) {
    return unavailable(id, "invalid_quota_policy", "safety_margin_ratio_out_of_range");
  }
  const safetyMargin = Math.ceil(limit * marginRatio);
  const remaining = Math.max(0, limit - effectiveUsed - effectiveReserved - safetyMargin);
  if (remaining < requestedUnits) {
    return { ...unavailable(id, "quota_exhausted", "quota_remaining_below_requested_reservation"), period, unit, remaining, requestedUnits, resetAt: resetAt ? new Date(resetAt).toISOString() : null };
  }

  return {
    id, available: true, status: resetObserved ? "available_after_confirmed_reset" : "available",
    relayUrl: relayUrl.origin, period, unit, limit, used: effectiveUsed, reserved: effectiveReserved,
    safetyMargin, remaining, requestedUnits, resetAt: resetObserved || period === "lifetime" ? null : node.resetAt,
    resetObserved, priority: Number.isFinite(Number(node.priority)) ? Number(node.priority) : 100
  };
}

/**
 * Choose a single eligible node. This is a pure planner, not an atomic quota
 * reservation: callers must persist a reservation under a database transaction
 * before dispatching work and must never replay an ambiguous task execution.
 */
export function selectNextBrowserRelayNode(nodes = [], options = {}) {
  const attempted = new Set((Array.isArray(options.attemptedIds) ? options.attemptedIds : []).map(String));
  const evaluated = nodes.map(node => ({ node, availability: evaluateBrowserRelayNode(node, options) }));
  const candidates = evaluated.filter(({ node, availability }) => availability.available && !attempted.has(String(node.id)))
    .sort((a, b) => a.availability.priority - b.availability.priority || b.availability.remaining - a.availability.remaining || a.availability.id.localeCompare(b.availability.id));
  if (!candidates.length) {
    return { selected: null, reason: "no_eligible_free_browser_relay_node", rejected: evaluated.map(({ availability }) => ({ id: availability.id, status: availability.status, reason: availability.reason })) };
  }
  const selected = candidates[0].availability;
  return {
    selected: { id: selected.id, relayUrl: selected.relayUrl, quotaPeriod: selected.period, quotaUnit: selected.unit,
      remainingBeforeReservation: selected.remaining, requestedUnits: selected.requestedUnits, resetAt: selected.resetAt },
    reason: "highest_priority_eligible_free_browser_node"
  };
}

export const BROWSER_RELAY_MINIMUM_RESOURCES = MIN_BROWSER_RESOURCES;
/**
 * Reserve quota before any browser task is dispatched. The injected callback
 * must perform an atomic durable compare-and-increment (for example, a database
 * transaction/RPC). This helper retries reservation conflicts only; it never
 * sends or replays browser commands.
 */
export async function reserveNextBrowserRelayNode(nodes = [], options = {}, reserveQuota) {
  if (typeof reserveQuota !== "function") return { reserved: false, reason: "atomic_reservation_callback_required" };
  const reservationKey = String(options.reservationKey || "").trim();
  if (!reservationKey || reservationKey.length > 200) return { reserved: false, reason: "stable_reservation_key_required" };
  const attemptedIds = new Set((Array.isArray(options.attemptedIds) ? options.attemptedIds : []).map(String));
  for (let attempt = 0; attempt < nodes.length; attempt++) {
    const plan = selectNextBrowserRelayNode(nodes, { ...options, attemptedIds: [...attemptedIds] });
    if (!plan.selected) return { reserved: false, reason: plan.reason, rejected: plan.rejected || [] };
    const node = plan.selected;
    let result;
    try {
      result = await reserveQuota({
        nodeId: node.id, reservationKey, units: node.requestedUnits,
        quotaPeriod: node.quotaPeriod, quotaUnit: node.quotaUnit
      });
    } catch {
      return { reserved: false, reason: "atomic_quota_reservation_failed_closed" };
    }
    if (result?.reserved === true && typeof result.reservationId === "string" && result.reservationId.trim()) {
      return { reserved: true, selected: node, reservationId: result.reservationId, reason: "quota_reserved_before_dispatch" };
    }
    if (["quota_exhausted", "reservation_conflict", "node_unavailable"].includes(result?.status)) {
      attemptedIds.add(node.id);
      continue;
    }
    return { reserved: false, reason: "atomic_quota_reservation_rejected", status: String(result?.status || "unknown") };
  }
  return { reserved: false, reason: "no_unreserved_free_browser_node_available" };
}