import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, readFile, writeFile, chmod } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset } from "../lib/creative-engine/asset-store.mjs";
import { createCreativeAssetBackupManifest, verifyCreativeAssetBackup } from "../lib/creative-engine/asset-backup.mjs";

const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const KEY = "0123456789abcdef".repeat(4);

test("creates and verifies a private authenticated backup manifest without exporting encryption keys", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-backup-root-"));
  const backupDir = await mkdtemp(path.join(os.tmpdir(), "creative-backup-manifest-"));
  try {
    await chmod(backupDir, 0o700);
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY });
    assert.equal(saved.ok, true);
    const manifestPath = path.join(backupDir, "assets.manifest.json");
    const created = await createCreativeAssetBackupManifest({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY });
    assert.equal(created.ok, true);
    const raw = await readFile(manifestPath, "utf8");
    assert.equal(raw.includes(KEY), false);
    const manifest = JSON.parse(raw);
    assert.equal(manifest.assetCount, 1);
    assert.equal(Object.hasOwn(manifest, "encryptionKey"), false);
    const verified = await verifyCreativeAssetBackup({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY });
    assert.equal(verified.ok, true);
    assert.equal(verified.verifiedAssetCount, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(backupDir, { recursive: true, force: true });
  }
});

test("rejects backup manifest tampering and wrong owner", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-backup-root-"));
  const backupDir = await mkdtemp(path.join(os.tmpdir(), "creative-backup-manifest-"));
  try {
    await chmod(backupDir, 0o700);
    assert.equal((await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY })).ok, true);
    const manifestPath = path.join(backupDir, "assets.manifest.json");
    assert.equal((await createCreativeAssetBackupManifest({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY })).ok, true);
    assert.equal((await verifyCreativeAssetBackup({ ownerId: "owner-b", manifestPath }, { root, encryptionKey: KEY })).reason,
      "backup_manifest_integrity_failed");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    manifest.assets[0].byteLength += 1;
    await writeFile(manifestPath, JSON.stringify(manifest), { mode: 0o600 });
    assert.equal((await verifyCreativeAssetBackup({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY })).reason,
      "backup_manifest_integrity_failed");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(backupDir, { recursive: true, force: true });
  }
});

test("refuses to create a manifest when any source asset is invalid", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-backup-root-"));
  const backupDir = await mkdtemp(path.join(os.tmpdir(), "creative-backup-manifest-"));
  try {
    await chmod(backupDir, 0o700);
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY });
    const ownerDir = path.join(root, saved.asset.ownerKey);
    await writeFile(path.join(ownerDir, saved.asset.assetId), Buffer.from("tampered"));
    const result = await createCreativeAssetBackupManifest({ ownerId: "owner-a", manifestPath: path.join(backupDir, "manifest.json") }, { root, encryptionKey: KEY });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "backup_source_incomplete");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(backupDir, { recursive: true, force: true });
  }
});

test("rejects a backup manifest readable by group or other users", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-backup-root-"));
  const backupDir = await mkdtemp(path.join(os.tmpdir(), "creative-backup-manifest-"));
  try {
    await chmod(backupDir, 0o700);
    assert.equal((await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, encryptionKey: KEY })).ok, true);
    const manifestPath = path.join(backupDir, "manifest.json");
    assert.equal((await createCreativeAssetBackupManifest({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY })).ok, true);
    await chmod(manifestPath, 0o644);
    const result = await verifyCreativeAssetBackup({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "backup_verification_failed");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(backupDir, { recursive: true, force: true });
  }
});

test("refuses to overwrite an existing manifest", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-backup-root-"));
  const backupDir = await mkdtemp(path.join(os.tmpdir(), "creative-backup-manifest-"));
  try {
    await chmod(backupDir, 0o700);
    const manifestPath = path.join(backupDir, "manifest.json");
    await writeFile(manifestPath, "existing", { mode: 0o600 });
    const result = await createCreativeAssetBackupManifest({ ownerId: "owner-a", manifestPath }, { root, encryptionKey: KEY });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "backup_manifest_already_exists");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(backupDir, { recursive: true, force: true });
  }
});
