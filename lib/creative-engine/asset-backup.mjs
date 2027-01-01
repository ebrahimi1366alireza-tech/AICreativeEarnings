import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { constants } from "node:fs";
import { open, lstat } from "node:fs/promises";
import path from "node:path";
import { listCreativeAssets, readCreativeAsset } from "./asset-store.mjs";

const MAX_MANIFEST_BYTES = 256 * 1024;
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

async function readBoundedRegularFile(filePath, maxBytes) {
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

async function writePrivateExclusive(filePath, bytes) {
  const parent = path.dirname(filePath);
  const parentInfo = await lstat(parent);
  if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink() || (parentInfo.mode & 0o077) !== 0) {
    throw new Error("unsafe_backup_directory");
  }
  const handle = await open(filePath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW || 0), 0o600);
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function hashRegularFile(filePath, maxBytes) {
  const bytes = await readBoundedRegularFile(filePath, maxBytes);
  return createHash("sha256").update(bytes).digest("hex");
}

export async function createCreativeAssetBackupManifest(input = {}, options = {}) {
  const root = path.resolve(String(options.root || process.env.CREATIVE_ASSET_ROOT || ""));
  const manifestPath = path.resolve(String(input.manifestPath || ""));
  const key = keyFrom(options);
  if (!options.root && !process.env.CREATIVE_ASSET_ROOT) return { ok: false, reason: "asset_storage_or_owner_missing" };
  if (!input.ownerId || input.ownerId.length > 256 || !input.manifestPath || !key) {
    return { ok: false, reason: "backup_configuration_invalid" };
  }
  try {
    // Refuse an existing destination before inspecting source assets. This also
    // makes the no-overwrite contract deterministic when the owner has no assets.
    try {
      await lstat(manifestPath);
      return { ok: false, reason: "backup_manifest_already_exists" };
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    const listed = await listCreativeAssets({ ownerId: input.ownerId, limit: 200 }, { ...options, root });
    if (!listed.ok) return { ok: false, reason: listed.reason || "asset_listing_unavailable" };
    if (listed.invalidCount > 0 || listed.total !== listed.assets.length) {
      return { ok: false, reason: "backup_source_incomplete", invalidAssetCount: listed.invalidCount, total: listed.total };
    }
    const owner = ownerHash(input.ownerId);
    const ownerDir = path.join(root, owner);
    const entries = [];
    for (const asset of listed.assets) {
      const ciphertextSha256 = await hashRegularFile(path.join(ownerDir, asset.assetId), 150 * 1024 * 1024 + 32);
      entries.push({
        assetId: asset.assetId,
        metadataMac: asset.metadataMac,
        ciphertextSha256,
        byteLength: asset.byteLength,
        mimeType: asset.mimeType,
        createdAt: asset.createdAt
      });
    }
    entries.sort((a, b) => a.assetId.localeCompare(b.assetId));
    const manifest = {
      version: MANIFEST_VERSION,
      ownerIdHash: owner,
      createdAt: new Date(options.now ?? Date.now()).toISOString(),
      assetCount: entries.length,
      assets: entries
    };
    manifest.mac = signManifest(manifest, key);
    await writePrivateExclusive(manifestPath, Buffer.from(JSON.stringify(manifest), "utf8"));
    return { ok: true, manifest: { version: manifest.version, createdAt: manifest.createdAt, assetCount: manifest.assetCount, ownerIdHash: owner, mac: manifest.mac }, manifestPath };
  } catch (error) {
    return { ok: false, reason: error?.code === "EEXIST" ? "backup_manifest_already_exists" : "backup_manifest_write_failed" };
  }
}

export async function verifyCreativeAssetBackup(input = {}, options = {}) {
  const root = path.resolve(String(options.root || process.env.CREATIVE_ASSET_ROOT || ""));
  const manifestPath = path.resolve(String(input.manifestPath || ""));
  const key = keyFrom(options);
  if (!options.root && !process.env.CREATIVE_ASSET_ROOT) return { ok: false, reason: "asset_storage_or_owner_missing" };
  if (!input.ownerId || input.ownerId.length > 256 || !input.manifestPath || !key) {
    return { ok: false, reason: "backup_configuration_invalid" };
  }
  try {
    const raw = await readBoundedRegularFile(manifestPath, MAX_MANIFEST_BYTES);
    const manifest = JSON.parse(raw.toString("utf8"));
    if (manifest.version !== MANIFEST_VERSION || manifest.ownerIdHash !== ownerHash(input.ownerId) ||
        !Array.isArray(manifest.assets) || manifest.assetCount !== manifest.assets.length || manifest.assets.length > 200 ||
        !Number.isFinite(Date.parse(manifest.createdAt)) || !validMac(manifest, key)) {
      return { ok: false, reason: "backup_manifest_integrity_failed" };
    }
    const listed = await listCreativeAssets({ ownerId: input.ownerId, limit: 200 }, { ...options, root });
    if (!listed.ok) return { ok: false, reason: listed.reason || "asset_listing_unavailable" };
    if (listed.invalidCount > 0 || listed.total !== manifest.assets.length || listed.total !== listed.assets.length) {
      return { ok: false, reason: "backup_asset_set_mismatch" };
    }
    const ownerDir = path.join(root, manifest.ownerIdHash);
    const expectedIds = new Set(listed.assets.map((asset) => asset.assetId));
    const seenIds = new Set();
    for (const entry of manifest.assets) {
      if (!entry || typeof entry.assetId !== "string" || !/^[0-9a-f-]{36}$/i.test(entry.assetId) ||
          typeof entry.ciphertextSha256 !== "string" || !/^[0-9a-f]{64}$/i.test(entry.ciphertextSha256)) {
        return { ok: false, reason: "backup_manifest_integrity_failed" };
      }
      if (seenIds.has(entry.assetId) || !expectedIds.has(entry.assetId)) return { ok: false, reason: "backup_asset_set_mismatch" };
      seenIds.add(entry.assetId);
      const actualCipherHash = await hashRegularFile(path.join(ownerDir, entry.assetId), 150 * 1024 * 1024 + 32);
      if (actualCipherHash !== entry.ciphertextSha256) return { ok: false, reason: "backup_ciphertext_mismatch", assetId: entry.assetId };
      const verified = await readCreativeAsset({ ownerId: input.ownerId, assetId: entry.assetId }, { ...options, root });
      if (!verified.ok || verified.asset.metadataMac !== entry.metadataMac ||
          verified.asset.byteLength !== entry.byteLength || verified.asset.mimeType !== entry.mimeType) {
        return { ok: false, reason: "backup_asset_authentication_failed", assetId: entry.assetId };
      }
    }
    if (seenIds.size !== expectedIds.size) return { ok: false, reason: "backup_asset_set_mismatch" };
    return { ok: true, verifiedAssetCount: manifest.assets.length, ownerIdHash: manifest.ownerIdHash, manifestCreatedAt: manifest.createdAt };
  } catch {
    return { ok: false, reason: "backup_verification_failed" };
  }
}
