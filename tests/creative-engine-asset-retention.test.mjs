import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset } from "../lib/creative-engine/asset-store.mjs";
import { planCreativeAssetRetention } from "../lib/creative-engine/asset-retention.mjs";

const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const KEY = "0123456789abcdef".repeat(4);

test("retention planner identifies old owner assets without deleting anything", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-retention-"));
  try {
    const old = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY, createdAt: "2020-01-01T00:00:00.000Z" });
    const recent = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY });
    assert.equal(old.ok && recent.ok, true);
    const plan = await planCreativeAssetRetention({ ownerId: "owner-a", retentionDays: 90 }, {
      root, encryptionKey: KEY, now: "2026-12-31T00:00:00.000Z"
    });
    assert.equal(plan.ok, true);
    assert.equal(plan.plan.candidateCount, 1);
    assert.equal(plan.plan.candidates[0].assetId, old.asset.assetId);
    assert.equal(plan.plan.destructive, false);
    assert.equal(plan.plan.requiresExplicitApproval, true);
    assert.equal(plan.plan.requiresOperatorReview, true);
    assert.equal(plan.plan.complete, true);
    assert.equal(plan.plan.scannedCount, 2);
    assert.equal(plan.deleted, false);
    assert.equal(plan.plan.planHash.length, 64);

    const oldStillExists = await saveCheck(root, old.asset, KEY);
    const recentStillExists = await saveCheck(root, recent.asset, KEY);
    assert.equal(oldStillExists, true);
    assert.equal(recentStillExists, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function saveCheck(root, asset, encryptionKey) {
  const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
  return (await readCreativeAsset({ ownerId: asset.ownerId || "owner-a", assetId: asset.assetId }, { root, encryptionKey })).ok;
}

test("retention planner is owner-scoped and validates policy and clock", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-retention-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY });
    const otherOwnerAsset = await saveCreativeAsset({ ownerId: "owner-b", bytes: png }, { root, encryptionKey: KEY });
    assert.equal(saved.ok && otherOwnerAsset.ok, true);
    const denied = await planCreativeAssetRetention({ ownerId: "owner-b" }, {
      root, encryptionKey: KEY, now: "2026-12-31T00:00:00.000Z"
    });
    assert.equal(denied.ok, true);
    assert.equal(denied.plan.candidateCount, 0);
    assert.notEqual(denied.plan.ownerIdHash, undefined);

    assert.equal((await planCreativeAssetRetention({ ownerId: "owner-a", retentionDays: 0 }, { root, encryptionKey: KEY })).reason,
      "asset_retention_policy_invalid");
    assert.equal((await planCreativeAssetRetention({ ownerId: "owner-a" }, { root, encryptionKey: KEY, now: "not-a-date" })).reason,
      "asset_retention_clock_invalid");
    assert.equal((await planCreativeAssetRetention({}, { root, encryptionKey: KEY })).reason,
      "asset_storage_or_owner_missing");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("retention planner fails closed when encryption key or storage is unavailable", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-retention-"));
  try {
    const missingKey = await planCreativeAssetRetention({ ownerId: "owner-a" }, { root, encryptionKey: "" });
    assert.equal(missingKey.ok, false);
    assert.equal(missingKey.reason, "asset_encryption_key_missing_or_invalid");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("retention timestamps cannot be forged by editing plaintext metadata", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-retention-auth-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY });
    assert.equal(saved.ok, true);
    const metadataPath = path.join(root, saved.asset.ownerKey, saved.asset.assetId + ".json");
    const metadata = JSON.parse(await readFile(metadataPath, "utf8"));
    metadata.createdAt = "2020-01-01T00:00:00.000Z";
    await writeFile(metadataPath, JSON.stringify(metadata), { mode: 0o600 });

    const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
    const tampered = await readCreativeAsset({ ownerId: "owner-a", assetId: saved.asset.assetId }, { root, encryptionKey: KEY });
    assert.equal(tampered.ok, false);
    assert.equal(tampered.reason, "asset_integrity_check_failed");
    const plan = await planCreativeAssetRetention({ ownerId: "owner-a" }, { root, encryptionKey: KEY });
    assert.equal(plan.ok, true);
    assert.equal(plan.plan.candidateCount, 0);
    assert.equal(plan.plan.complete, false);
    assert.equal(plan.plan.scannedCount, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
