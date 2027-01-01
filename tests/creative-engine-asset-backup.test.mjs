import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, readFile, writeFile, chmod } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset } from "../lib/creative-engine/asset-store.mjs";
import { createCreativeAssetBackupManifest, verifyCreativeAssetBackup } from "../lib/creative-engine/asset-backup.mjs";
import { restoreCreativeAssetBackup } from "../lib/creative-engine/asset-restore.mjs";
import { exportCreativeAssetBackup } from "../lib/creative-engine/asset-backup-export.mjs";
import { createHash } from "node:crypto";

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

import { copyFile, readdir } from "node:fs/promises";

async function makePortableBundle(root, bundleDir, ownerId) {
  await chmod(bundleDir, 0o700);
  const saved = await saveCreativeAsset({ ownerId, bytes: png }, { root, encryptionKey: KEY });
  assert.equal(saved.ok, true);
  const manifestPath = path.join(bundleDir, "assets.manifest.json");
  assert.equal((await createCreativeAssetBackupManifest({ ownerId, manifestPath }, { root, encryptionKey: KEY })).ok, true);
  const ownerDir = path.join(root, saved.asset.ownerKey);
  await copyFile(path.join(ownerDir, saved.asset.assetId), path.join(bundleDir, saved.asset.assetId));
  await copyFile(path.join(ownerDir, saved.asset.assetId + ".json"), path.join(bundleDir, saved.asset.assetId + ".json"));
  return saved.asset;
}

test("restores a portable encrypted bundle atomically and preserves asset identity", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-target-"));
  const bundleDir = await mkdtemp(path.join(os.tmpdir(), "creative-restore-bundle-"));
  try {
    const original = await makePortableBundle(sourceRoot, bundleDir, "owner-restore");
    const restored = await restoreCreativeAssetBackup({ ownerId: "owner-restore", bundleDir }, { root: targetRoot, encryptionKey: KEY });
    assert.equal(restored.ok, true);
    assert.equal(restored.restoredAssetCount, 1);
    const { readCreativeAsset } = await import("../lib/creative-engine/asset-store.mjs");
    const asset = await readCreativeAsset({ ownerId: "owner-restore", assetId: original.assetId }, { root: targetRoot, encryptionKey: KEY });
    assert.equal(asset.ok, true);
    assert.deepEqual(asset.bytes, png);
    assert.equal(asset.asset.assetId, original.assetId);
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(bundleDir, { recursive: true, force: true });
  }
});

test("rejects a damaged portable bundle without publishing a partial owner directory", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-target-"));
  const bundleDir = await mkdtemp(path.join(os.tmpdir(), "creative-restore-bundle-"));
  try {
    const original = await makePortableBundle(sourceRoot, bundleDir, "owner-restore");
    await writeFile(path.join(bundleDir, original.assetId), Buffer.from("damaged"), { mode: 0o600 });
    const restored = await restoreCreativeAssetBackup({ ownerId: "owner-restore", bundleDir }, { root: targetRoot, encryptionKey: KEY });
    assert.equal(restored.ok, false);
    assert.equal((await readdir(targetRoot)).some((name) => /^[0-9a-f]{64}$/.test(name)), false);
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(bundleDir, { recursive: true, force: true });
  }
});

test("refuses restore over an existing owner directory and rejects a bundle for another owner", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-restore-target-"));
  const bundleDir = await mkdtemp(path.join(os.tmpdir(), "creative-restore-bundle-"));
  try {
    await makePortableBundle(sourceRoot, bundleDir, "owner-restore");
    assert.equal((await restoreCreativeAssetBackup({ ownerId: "different-owner", bundleDir }, { root: targetRoot, encryptionKey: KEY })).reason,
      "backup_manifest_integrity_failed");
    await mkdir(path.join(targetRoot, createHashOwner("owner-restore")), { mode: 0o700 });
    assert.equal((await restoreCreativeAssetBackup({ ownerId: "owner-restore", bundleDir }, { root: targetRoot, encryptionKey: KEY })).reason,
      "restore_destination_already_exists");
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(bundleDir, { recursive: true, force: true });
  }
});

function createHashOwner(value) {
  return createHash("sha256").update(value).digest("hex");
}


test("exports a portable encrypted bundle that can be restored without plaintext or key material", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-export-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-export-target-"));
  const exportParent = await mkdtemp(path.join(os.tmpdir(), "creative-export-parent-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "owner-export", bytes: png }, { root: sourceRoot, encryptionKey: KEY });
    assert.equal(saved.ok, true);
    const bundleDir = path.join(exportParent, "portable-bundle");
    const exported = await exportCreativeAssetBackup({ ownerId: "owner-export", bundleDir }, { root: sourceRoot, encryptionKey: KEY });
    assert.equal(exported.ok, true);
    assert.equal(exported.assetCount, 1);
    const names = await readdir(bundleDir);
    assert.deepEqual(new Set(names), new Set(["assets.manifest.json", saved.asset.assetId, saved.asset.assetId + ".json"]));
    const manifestText = await readFile(path.join(bundleDir, "assets.manifest.json"), "utf8");
    assert.equal(manifestText.includes(KEY), false);
    assert.equal(manifestText.includes(png.toString("base64")), false);
    const ciphertext = await readFile(path.join(bundleDir, saved.asset.assetId));
    assert.equal(ciphertext.includes(png), false);
    const restored = await restoreCreativeAssetBackup({ ownerId: "owner-export", bundleDir }, { root: targetRoot, encryptionKey: KEY });
    assert.equal(restored.ok, true);
    assert.equal(restored.restoredAssetCount, 1);
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(exportParent, { recursive: true, force: true });
  }
});

test("export refuses to overwrite an existing bundle and cleans failed partial exports", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-export-source-"));
  const exportParent = await mkdtemp(path.join(os.tmpdir(), "creative-export-parent-"));
  try {
    assert.equal((await saveCreativeAsset({ ownerId: "owner-export", bytes: png }, { root: sourceRoot, encryptionKey: KEY })).ok, true);
    const bundleDir = path.join(exportParent, "portable-bundle");
    await mkdir(bundleDir, { mode: 0o700 });
    const result = await exportCreativeAssetBackup({ ownerId: "owner-export", bundleDir }, { root: sourceRoot, encryptionKey: KEY });
    assert.equal(result.ok, false);
    assert.equal((await readdir(bundleDir)).length, 0);
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(exportParent, { recursive: true, force: true });
  }
});


test("exports, verifies and restores a media asset larger than 25 MiB", async (t) => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-large-backup-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-large-backup-target-"));
  const exportParent = await mkdtemp(path.join(os.tmpdir(), "creative-large-backup-export-"));
  const manifestParent = await mkdtemp(path.join(os.tmpdir(), "creative-large-backup-manifest-"));
  t.after(async () => {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(exportParent, { recursive: true, force: true });
    await rm(manifestParent, { recursive: true, force: true });
  });
  await chmod(exportParent, 0o700);
  await chmod(manifestParent, 0o700);
  const largePng = Buffer.alloc(26 * 1024 * 1024);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(largePng);
  const saved = await saveCreativeAsset({ ownerId: "large-backup-owner", bytes: largePng, mimeType: "image/png" }, { root: sourceRoot, encryptionKey: KEY });
  assert.equal(saved.ok, true);
  const manifestPath = path.join(manifestParent, "assets.manifest.json");
  assert.equal((await createCreativeAssetBackupManifest({ ownerId: "large-backup-owner", manifestPath }, { root: sourceRoot, encryptionKey: KEY })).ok, true);
  assert.equal((await verifyCreativeAssetBackup({ ownerId: "large-backup-owner", manifestPath }, { root: sourceRoot, encryptionKey: KEY })).ok, true);
  const bundleDir = path.join(exportParent, "bundle");
  assert.equal((await exportCreativeAssetBackup({ ownerId: "large-backup-owner", bundleDir }, { root: sourceRoot, encryptionKey: KEY })).ok, true);
  const restored = await restoreCreativeAssetBackup({ ownerId: "large-backup-owner", bundleDir }, { root: targetRoot, encryptionKey: KEY });
  assert.equal(restored.ok, true);
  const loaded = await (await import("../lib/creative-engine/asset-store.mjs")).readCreativeAsset(
    { ownerId: "large-backup-owner", assetId: saved.asset.assetId },
    { root: targetRoot, encryptionKey: KEY }
  );
  assert.equal(loaded.ok, true);
  assert.equal(loaded.bytes.length, largePng.length);
});
