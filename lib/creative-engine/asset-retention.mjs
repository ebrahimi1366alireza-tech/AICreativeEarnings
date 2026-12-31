import { createHash } from "node:crypto";
import { listCreativeAssets } from "./asset-store.mjs";

const DEFAULT_RETENTION_DAYS = 90;
const MAX_RETENTION_DAYS = 36500;

export async function planCreativeAssetRetention(input = {}, options = {}) {
  const ownerId = typeof input.ownerId === "string" ? input.ownerId.trim() : "";
  if (!ownerId || ownerId.length > 256) {
    return { ok: false, reason: "asset_storage_or_owner_missing" };
  }

  const retentionDays = input.retentionDays ?? DEFAULT_RETENTION_DAYS;
  if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > MAX_RETENTION_DAYS) {
    return { ok: false, reason: "asset_retention_policy_invalid" };
  }

  const nowValue = options.now ?? Date.now();
  const now = nowValue instanceof Date ? nowValue.getTime() :
    typeof nowValue === "string" ? Date.parse(nowValue) : Number(nowValue);
  if (!Number.isFinite(now) || now < 0) {
    return { ok: false, reason: "asset_retention_clock_invalid" };
  }

  const listed = await listCreativeAssets({ ownerId, limit: 200 }, options);
  if (!listed.ok) return { ok: false, reason: listed.reason || "asset_listing_unavailable" };

  const cutoffMs = now - retentionDays * 24 * 60 * 60 * 1000;
  const candidates = listed.assets
    .filter((asset) => {
      const createdAt = Date.parse(asset.createdAt);
      return Number.isFinite(createdAt) && createdAt <= cutoffMs;
    })
    .map((asset) => ({
      assetId: asset.assetId,
      mimeType: asset.mimeType,
      byteLength: asset.byteLength,
      createdAt: asset.createdAt,
      status: asset.status
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.assetId.localeCompare(b.assetId));

  const plan = {
    ownerIdHash: createHash("sha256").update(ownerId).digest("hex"),
    retentionDays,
    cutoff: new Date(cutoffMs).toISOString(),
    scannedCount: listed.assets.length,
    invalidAssetCount: listed.invalidCount || 0,
    scanLimit: 200,
    complete: listed.total <= listed.assets.length,
    timestampSource: "hmac_authenticated_metadata",
    candidateCount: candidates.length,
    reclaimableBytes: candidates.reduce((total, item) => total + item.byteLength, 0),
    candidates,
    destructive: false,
    requiresExplicitApproval: true,
    requiresOperatorReview: true
  };
  const planHash = createHash("sha256").update(JSON.stringify(plan)).digest("hex");
  return { ok: true, plan: { ...plan, planHash }, deleted: false };
}
