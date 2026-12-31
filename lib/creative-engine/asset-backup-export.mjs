import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, lstat, mkdir, readdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { createCreativeAssetBackupManifest } from "./asset-backup.mjs";
import { listCreativeAssets } from "./asset-store.mjs";

const MAX_ASSETS = 200;
const MAX_ASSET_BYTES = 25 * 1024 * 1024 + 32;
const MAX_BUNDLE_BYTES = 250 * 1024 * 1024;

async function readPrivateFile(filePath, maxBytes) {
  const handle = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 1 || info.size > maxBytes || (info.mode & 0o077) !== 0) {
      throw new Error("backup_source_file_invalid");
    }
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

/**
 * Creates a portable encrypted bundle containing the signed manifest, encrypted
 * asset envelopes and authenticated metadata sidecars. It never writes plaintext
 * media or exports the encryption key. The destination must not already exist.
 */
export async function exportCreativeAssetBackup(input = {}, options = {}) {
  const root = path.resolve(String(options.root || process.env.CREATIVE_ASSET_ROOT || ""));
  const bundleDir = path.resolve(String(input.bundleDir || ""));
  const ownerId = String(input.ownerId || "").trim();
  if ((!options.root && !process.env.CREATIVE_ASSET_ROOT) || !ownerId || ownerId.length > 256 || !input.bundleDir ||
      typeof (options.encryptionKey ?? process.env.CREATIVE_ASSET_ENCRYPTION_KEY) !== "string") {
    return { ok: false, reason: "backup_configuration_invalid" };
  }
  let created = false;
  try {
    const rootInfo = await lstat(root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || (rootInfo.mode & 0o077) !== 0) {
      return { ok: false, reason: "unsafe_asset_root_permissions" };
    }
    const parent = path.dirname(bundleDir);
    const parentInfo = await lstat(parent);
    if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink() || (parentInfo.mode & 0o077) !== 0) {
      return { ok: false, reason: "unsafe_backup_destination_directory" };
    }
    const listed = await listCreativeAssets({ ownerId, limit: MAX_ASSETS }, { ...options, root });
    if (!listed.ok || listed.invalidCount > 0 || listed.total !== listed.assets.length || listed.total > MAX_ASSETS) {
      return { ok: false, reason: "backup_source_incomplete" };
    }
    await mkdir(bundleDir, { mode: 0o700 });
    created = true;
    const manifestPath = path.join(bundleDir, "assets.manifest.json");
    const manifest = await createCreativeAssetBackupManifest({ ownerId, manifestPath }, { ...options, root });
    if (!manifest.ok) throw new Error("backup_manifest_creation_failed");

    // Derive the owner directory using the same stable SHA-256 key as the asset store.
    const sourceOwnerDir = path.join(root, createHash("sha256").update(ownerId).digest("hex"));
    const signedManifest = JSON.parse(await (await open(manifestPath, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))).readFile("utf8"));
    const manifestEntries = new Map(signedManifest.assets.map((entry) => [entry.assetId, entry]));
    let totalBytes = (await lstat(manifestPath)).size;
    for (const asset of listed.assets) {
      const ciphertext = await readPrivateFile(path.join(sourceOwnerDir, asset.assetId), MAX_ASSET_BYTES);
      const metadata = await readPrivateFile(path.join(sourceOwnerDir, asset.assetId + ".json"), 16 * 1024);
      const metadataRecord = JSON.parse(metadata.toString("utf8"));
      const entry = manifestEntries.get(asset.assetId);
      const ciphertextSha256 = createHash("sha256").update(ciphertext).digest("hex");
      if (!entry || ciphertextSha256 !== entry.ciphertextSha256 ||
          metadataRecord.assetId !== asset.assetId || metadataRecord.metadataMac !== entry.metadataMac ||
          metadataRecord.byteLength !== entry.byteLength || metadataRecord.mimeType !== entry.mimeType ||
          metadataRecord.createdAt !== entry.createdAt) {
        throw new Error("backup_source_changed_during_export");
      }
      totalBytes += ciphertext.length + metadata.length;
      if (totalBytes > MAX_BUNDLE_BYTES) throw new Error("backup_bundle_size_limit");
      await writeFile(path.join(bundleDir, asset.assetId), ciphertext, { flag: "wx", mode: 0o600 });
      await writeFile(path.join(bundleDir, asset.assetId + ".json"), metadata, { flag: "wx", mode: 0o600 });
    }
    const names = await readdir(bundleDir);
    if (names.length !== 1 + listed.assets.length * 2) throw new Error("backup_bundle_file_set_mismatch");
    return {
      ok: true,
      bundleDir,
      assetCount: listed.assets.length,
      byteLength: totalBytes,
      manifestPath
    };
  } catch {
    if (created) await rm(bundleDir, { recursive: true, force: true }).catch(() => {});
    return { ok: false, reason: "backup_export_failed" };
  }
}
