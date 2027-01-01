import { createHash, createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, lstat, readdir, writeFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { readCreativeAsset } from "./asset-store.mjs";

const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_ASSETS = 200;
const MAX_ASSET_BYTES = 150 * 1024 * 1024;
const MAX_BUNDLE_BYTES = 250 * 1024 * 1024;
const MANIFEST_VERSION = 1;

function keyFrom(options) {
  const raw = options.encryptionKey ?? process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) return Buffer.from(value, "hex");
  const decoded = Buffer.from(value, "base64");
  return decoded.length === 32 && decoded.toString("base64") === value ? decoded : null;
}

function ownerHash(ownerId) {
  return createHash("sha256").update(String(ownerId).trim()).digest("hex");
}

function canonicalManifest(manifest) {
  return JSON.stringify({
    version: manifest.version,
    ownerIdHash: manifest.ownerIdHash,
    createdAt: manifest.createdAt,
    assetCount: manifest.assetCount,
    assets: manifest.assets
  });
}

function signManifest(manifest, key) {
  const macKey = createHmac("sha256", key).update("creative-asset-backup-manifest-mac-key:v1").digest();
  return createHmac("sha256", macKey).update("creative-asset-backup-manifest:v1").update(canonicalManifest(manifest)).digest("hex");
}

function validMac(manifest, key) {
  if (typeof manifest.mac !== "string" || !/^[0-9a-f]{64}$/i.test(manifest.mac)) return false;
  const expected = Buffer.from(signManifest(manifest, key), "hex");
  const actual = Buffer.from(manifest.mac, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readPrivateRegularFile(filePath, maxBytes) {
  const handle = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 1 || info.size > maxBytes || (info.mode & 0o077) !== 0) {
      throw new Error("backup_file_invalid");
    }
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

function validAssetEntry(entry) {
  return Boolean(entry && typeof entry === "object" &&
    typeof entry.assetId === "string" && /^[0-9a-f-]{36}$/i.test(entry.assetId) &&
    typeof entry.metadataMac === "string" && /^[0-9a-f]{64}$/i.test(entry.metadataMac) &&
    typeof entry.ciphertextSha256 === "string" && /^[0-9a-f]{64}$/i.test(entry.ciphertextSha256) &&
    Number.isSafeInteger(entry.byteLength) && entry.byteLength > 0 && entry.byteLength <= MAX_ASSET_BYTES &&
    typeof entry.mimeType === "string" && typeof entry.createdAt === "string" &&
    Number.isFinite(Date.parse(entry.createdAt)));
}

/**
 * Restore a portable bundle containing assets.manifest.json plus each encrypted
 * asset and its .json metadata sidecar. The destination owner directory must not
 * exist. All files are authenticated in a private staging directory before one
 * atomic directory rename makes the restored owner directory visible.
 */
export async function restoreCreativeAssetBackup(input = {}, options = {}) {
  const root = path.resolve(String(options.root || process.env.CREATIVE_ASSET_ROOT || ""));
  const bundleDir = path.resolve(String(input.bundleDir || ""));
  const ownerId = String(input.ownerId || "").trim();
  const key = keyFrom(options);
  if (!options.root && !process.env.CREATIVE_ASSET_ROOT) return { ok: false, reason: "asset_storage_or_owner_missing" };
  if (!ownerId || ownerId.length > 256 || !input.bundleDir || !key) return { ok: false, reason: "backup_configuration_invalid" };

  const owner = ownerHash(ownerId);
  const destination = path.join(root, owner);
  const stageRoot = path.join(root, ".restore-" + randomUUID());
  let stageCreated = false;
  try {
    const rootInfo = await lstat(root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || (rootInfo.mode & 0o077) !== 0) {
      return { ok: false, reason: "unsafe_asset_root_permissions" };
    }
    const bundleInfo = await lstat(bundleDir);
    if (!bundleInfo.isDirectory() || bundleInfo.isSymbolicLink() || (bundleInfo.mode & 0o077) !== 0) {
      return { ok: false, reason: "unsafe_backup_bundle_directory" };
    }
    try {
      await lstat(destination);
      return { ok: false, reason: "restore_destination_already_exists" };
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }

    const names = await readdir(bundleDir, { withFileTypes: true });
    if (names.some((item) => !item.isFile() || item.isSymbolicLink())) {
      return { ok: false, reason: "backup_bundle_entry_invalid" };
    }
    const rawManifest = await readPrivateRegularFile(path.join(bundleDir, "assets.manifest.json"), MAX_MANIFEST_BYTES);
    const manifest = JSON.parse(rawManifest.toString("utf8"));
    if (manifest.version !== MANIFEST_VERSION || manifest.ownerIdHash !== owner ||
        !Array.isArray(manifest.assets) || manifest.assetCount !== manifest.assets.length ||
        manifest.assets.length > MAX_ASSETS || !Number.isFinite(Date.parse(manifest.createdAt)) ||
        !validMac(manifest, key)) {
      return { ok: false, reason: "backup_manifest_integrity_failed" };
    }

    const ids = new Set();
    let totalBytes = 0;
    const expectedNames = new Set(["assets.manifest.json"]);
    for (const entry of manifest.assets) {
      if (!validAssetEntry(entry) || ids.has(entry.assetId)) {
        return { ok: false, reason: "backup_manifest_integrity_failed" };
      }
      ids.add(entry.assetId);
      expectedNames.add(entry.assetId);
      expectedNames.add(entry.assetId + ".json");
    }
    if (names.length !== expectedNames.size || names.some((item) => !expectedNames.has(item.name))) {
      return { ok: false, reason: "backup_bundle_asset_set_mismatch" };
    }

    await mkdir(stageRoot, { mode: 0o700 });
    stageCreated = true;
    const stagedOwnerDir = path.join(stageRoot, owner);
    await mkdir(stagedOwnerDir, { mode: 0o700 });

    for (const entry of manifest.assets) {
      const ciphertext = await readPrivateRegularFile(path.join(bundleDir, entry.assetId), MAX_ASSET_BYTES + 32);
      const metadataBytes = await readPrivateRegularFile(path.join(bundleDir, entry.assetId + ".json"), 16 * 1024);
      totalBytes += ciphertext.length;
      if (ciphertext.length < 33 || totalBytes > MAX_BUNDLE_BYTES ||
          createHash("sha256").update(ciphertext).digest("hex") !== entry.ciphertextSha256) {
        return { ok: false, reason: "backup_ciphertext_mismatch", assetId: entry.assetId };
      }
      const metadata = JSON.parse(metadataBytes.toString("utf8"));
      if (metadata.assetId !== entry.assetId || metadata.ownerKey !== owner ||
          metadata.metadataMac !== entry.metadataMac || metadata.byteLength !== entry.byteLength ||
          metadata.mimeType !== entry.mimeType || metadata.createdAt !== entry.createdAt) {
        return { ok: false, reason: "backup_asset_metadata_mismatch", assetId: entry.assetId };
      }
      await writeFile(path.join(stagedOwnerDir, entry.assetId), ciphertext, { flag: "wx", mode: 0o600 });
      await writeFile(path.join(stagedOwnerDir, entry.assetId + ".json"), metadataBytes, { flag: "wx", mode: 0o600 });
      const verified = await readCreativeAsset({ ownerId, assetId: entry.assetId }, { ...options, root: stageRoot });
      if (!verified.ok || verified.asset.metadataMac !== entry.metadataMac ||
          verified.asset.byteLength !== entry.byteLength || verified.asset.mimeType !== entry.mimeType) {
        return { ok: false, reason: "backup_asset_authentication_failed", assetId: entry.assetId };
      }
    }

    // Recheck immediately before the atomic publish step; never merge into an
    // existing owner directory or overwrite any of its assets.
    try {
      await lstat(destination);
      return { ok: false, reason: "restore_destination_already_exists" };
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await rename(stagedOwnerDir, destination);
    await rm(stageRoot, { recursive: true, force: true });
    stageCreated = false;
    return { ok: true, restoredAssetCount: manifest.assets.length, ownerIdHash: owner };
  } catch {
    return { ok: false, reason: "backup_restore_failed" };
  } finally {
    if (stageCreated) await rm(stageRoot, { recursive: true, force: true }).catch(() => {});
  }
}
