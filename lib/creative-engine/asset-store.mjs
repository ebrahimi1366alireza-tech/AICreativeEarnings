import { createHash, createHmac, timingSafeEqual, randomUUID, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, lstat, readdir, unlink, rmdir } from "node:fs/promises";
import path from "node:path";

const MAX_ASSET_BYTES = 150 * 1024 * 1024;
const MIME_SIGNATURES = Object.freeze({
  "image/png": (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/jpeg": (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
  "audio/wav": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WAVE",
  "audio/mpeg": (b) => b.length >= 3 && (b.toString("ascii", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)),
  "video/mp4": (b) => b.length >= 12 && b.toString("ascii", 4, 8) === "ftyp",
  "video/webm": (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3,
  "image/gif": (b) => b.length >= 6 && ["GIF87a", "GIF89a"].includes(b.toString("ascii", 0, 6)),
  "audio/flac": (b) => b.length >= 4 && b.toString("ascii", 0, 4) === "fLaC",
  "audio/ogg": (b) => b.length >= 4 && b.toString("ascii", 0, 4) === "OggS"
});

function ownerKey(ownerId) {
  const value = String(ownerId || "").trim();
  if (!value || value.length > 256) return null;
  return createHash("sha256").update(value).digest("hex");
}

const ASSET_ENVELOPE_MAGIC = Buffer.from("MCA1", "ascii");
const ASSET_ENVELOPE_OVERHEAD = 32;

function assetEncryptionKey(options = {}) {
  const raw = options.encryptionKey ?? process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) return Buffer.from(value, "hex");
  const decoded = Buffer.from(value, "base64");
  return decoded.length === 32 && decoded.toString("base64") === value ? decoded : null;
}

function assetAad(owner, assetId) {
  return Buffer.from(`creative-asset:v1:${owner}:${assetId}`, "utf8");
}

function metadataAuthPayload(metadata) {
  return JSON.stringify({
    assetId: metadata.assetId,
    ownerKey: metadata.ownerKey,
    mimeType: metadata.mimeType,
    byteLength: metadata.byteLength,
    encryption: metadata.encryption,
    sha256: metadata.sha256,
    createdAt: metadata.createdAt,
    status: metadata.status
  });
}

function signAssetMetadata(metadata, key) {
  const macKey = createHmac("sha256", key).update("creative-asset-metadata-mac-key:v1").digest();
  return createHmac("sha256", macKey).update("creative-asset-metadata:v1\\0").update(metadataAuthPayload(metadata)).digest("hex");
}

function verifyAssetMetadata(metadata, key) {
  if (typeof metadata.metadataMac !== "string" || !/^[0-9a-f]{64}$/i.test(metadata.metadataMac)) return false;
  const expected = Buffer.from(signAssetMetadata(metadata, key), "hex");
  const actual = Buffer.from(metadata.metadataMac, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function encryptAsset(bytes, key, owner, assetId) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(assetAad(owner, assetId));
  const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([ASSET_ENVELOPE_MAGIC, nonce, cipher.getAuthTag(), ciphertext]);
}

function decryptAsset(envelope, key, owner, assetId) {
  if (envelope.length < ASSET_ENVELOPE_OVERHEAD || !envelope.subarray(0, 4).equals(ASSET_ENVELOPE_MAGIC)) throw new Error("asset_envelope_invalid");
  const decipher = createDecipheriv("aes-256-gcm", key, envelope.subarray(4, 16));
  decipher.setAAD(assetAad(owner, assetId));
  decipher.setAuthTag(envelope.subarray(16, 32));
  return Buffer.concat([decipher.update(envelope.subarray(32)), decipher.final()]);
}

function detectMime(bytes) {
  for (const [mime, matches] of Object.entries(MIME_SIGNATURES)) if (matches(bytes)) return mime;
  return null;
}

function safeRoot(value) {
  const root = String(value || "").trim();
  return root ? path.resolve(root) : null;
}

function validAssetId(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function ensurePrivateOwnerDir(root, owner, create = false) {
  const ownerDir = path.join(root, owner);
  if (create) await mkdir(root, { recursive: true, mode: 0o700 });
  const rootInfo = await lstat(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || (rootInfo.mode & 0o077) !== 0) {
    throw new Error("unsafe_asset_root_permissions");
  }
  if (create) await mkdir(ownerDir, { recursive: true, mode: 0o700 });
  const info = await lstat(ownerDir);
  if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077) !== 0) {
    throw new Error("unsafe_owner_directory");
  }
  return ownerDir;
}

async function readRegularFile(filePath, maxBytes) {
  const handle = await open(filePath, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 1 || info.size > maxBytes) throw new Error("invalid_asset_file");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

async function writeExclusive(filePath, bytes) {
  const handle = await open(filePath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW || 0), 0o600);
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function acquireOwnerQuotaLock(ownerDir) {
  const lockDir = path.join(ownerDir, ".quota-lock");
  const deadline = Date.now() + 5000;
  while (true) {
    try {
      await mkdir(lockDir, { mode: 0o700 });
      return async () => rmdir(lockDir);
    } catch (error) {
      if (error?.code !== "EEXIST" || Date.now() >= deadline) {
        throw new Error("asset_quota_lock_unavailable");
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

async function reconcileOwnerAssets(ownerDir) {
  const names = await readdir(ownerDir, { withFileTypes: true });
  const regularFiles = new Set(names.filter((item) => item.isFile()).map((item) => item.name));
  const assetIds = new Set();
  for (const name of regularFiles) {
    if (validAssetId(name)) assetIds.add(name);
    else if (name.endsWith(".json") && validAssetId(name.slice(0, -5))) assetIds.add(name.slice(0, -5));
  }
  let removedOrphans = 0;
  for (const assetId of assetIds) {
    const hasCiphertext = regularFiles.has(assetId);
    const hasMetadata = regularFiles.has(assetId + ".json");
    if (hasCiphertext && hasMetadata) continue;
    if (hasCiphertext) await unlink(path.join(ownerDir, assetId));
    if (hasMetadata) await unlink(path.join(ownerDir, assetId + ".json"));
    removedOrphans += 1;
  }
  return { removedOrphans };
}

async function measureOwnerUsage(ownerDir) {
  const names = await readdir(ownerDir, { withFileTypes: true });
  let assetCount = 0;
  let totalBytes = 0;
  for (const item of names) {
    if (!validAssetId(item.name)) continue;
    const info = await lstat(path.join(ownerDir, item.name));
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("unsafe_asset_entry");
    assetCount += 1;
    totalBytes += info.size;
  }
  return { assetCount, totalBytes };
}

export async function saveCreativeAsset(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  if (!root || !owner) return { ok: false, reason: "asset_storage_or_owner_missing" };
  const bytes = Buffer.isBuffer(input.bytes) ? input.bytes : Buffer.from(input.bytes || []);
  const maxBytes = Number(options.maxBytes ?? MAX_ASSET_BYTES);
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || !bytes.length || bytes.length > maxBytes) return { ok: false, reason: "asset_size_invalid" };
  const key = assetEncryptionKey(options);
  if (!key) return { ok: false, reason: "asset_encryption_key_missing_or_invalid" };
  const mimeType = detectMime(bytes);
  if (!mimeType || (input.mimeType && input.mimeType !== mimeType)) return { ok: false, reason: "asset_mime_invalid" };

  const assetId = randomUUID();
  let ownerDir;
  try {
    ownerDir = await ensurePrivateOwnerDir(root, owner, true);
    const maxAssets = Number(options.maxAssets ?? 1000);
    const maxTotalBytes = Number(options.maxTotalBytes ?? 250 * 1024 * 1024);
    if (!Number.isSafeInteger(maxAssets) || maxAssets < 1 || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1) {
      return { ok: false, reason: "asset_quota_config_invalid" };
    }
    let releaseQuotaLock;
    try {
      releaseQuotaLock = await acquireOwnerQuotaLock(ownerDir);
    } catch {
      return { ok: false, reason: "asset_quota_busy" };
    }
    try {
      await reconcileOwnerAssets(ownerDir);
      const usage = await measureOwnerUsage(ownerDir);
      const encryptedByteLength = bytes.length + ASSET_ENVELOPE_OVERHEAD;
      if (usage.assetCount + 1 > maxAssets || usage.totalBytes + encryptedByteLength > maxTotalBytes) {
        return { ok: false, reason: "asset_quota_exceeded", quota: { maxAssets, maxTotalBytes, assetCount: usage.assetCount, totalBytes: usage.totalBytes } };
      }
      const filePath = path.join(ownerDir, assetId);
      const metadataPath = path.join(ownerDir, assetId + ".json");
      const encryptedBytes = encryptAsset(bytes, key, owner, assetId);
      const metadata = {
        assetId, ownerKey: owner, mimeType, byteLength: bytes.length, encryption: "aes-256-gcm-v1",
        sha256: createHash("sha256").update(bytes).digest("hex"),
        createdAt: options.createdAt || new Date().toISOString(), status: "private_draft"
      };
      metadata.metadataMac = signAssetMetadata(metadata, key);
      await writeExclusive(filePath, encryptedBytes);
      try {
        await writeExclusive(metadataPath, Buffer.from(JSON.stringify(metadata), "utf8"));
      } catch (error) {
        await unlink(filePath).catch(() => {});
        throw error;
      }
      return { ok: true, asset: { ...metadata } };
    } finally {
      await releaseQuotaLock().catch(() => {});
    }
  } catch {
    return { ok: false, reason: "asset_storage_write_failed" };
  }
}

export async function readCreativeAsset(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  const assetId = input.assetId;
  if (!root || !owner || !validAssetId(assetId)) return { ok: false, reason: "asset_not_found" };
  const key = assetEncryptionKey(options);
  if (!key) return { ok: false, reason: "asset_encryption_key_missing_or_invalid" };
  const maxBytes = Number(options.maxBytes ?? MAX_ASSET_BYTES);
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) return { ok: false, reason: "asset_size_limit_invalid" };
  try {
    const ownerDir = await ensurePrivateOwnerDir(root, owner);
    const [bytes, raw] = await Promise.all([
      readRegularFile(path.join(ownerDir, assetId), maxBytes + ASSET_ENVELOPE_OVERHEAD),
      readRegularFile(path.join(ownerDir, assetId + ".json"), 16 * 1024)
    ]);
    const metadata = JSON.parse(raw.toString("utf8"));
    if (metadata.assetId !== assetId || metadata.ownerKey !== owner || metadata.encryption !== "aes-256-gcm-v1" || !verifyAssetMetadata(metadata, key)) {
      return { ok: false, reason: "asset_integrity_check_failed" };
    }
    let plaintext;
    try { plaintext = decryptAsset(bytes, key, owner, assetId); } catch {
      return { ok: false, reason: "asset_integrity_check_failed" };
    }
    if (metadata.byteLength !== plaintext.length ||
        metadata.sha256 !== createHash("sha256").update(plaintext).digest("hex") || detectMime(plaintext) !== metadata.mimeType) {
      return { ok: false, reason: "asset_integrity_check_failed" };
    }
    return { ok: true, asset: metadata, bytes: plaintext };
  } catch {
    return { ok: false, reason: "asset_not_found" };
  }
}

export async function getCreativeAssetUsage(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  if (!root || !owner) return { ok: false, reason: "asset_storage_or_owner_missing" };
  const maxAssets = Number(options.maxAssets ?? 1000);
  const maxTotalBytes = Number(options.maxTotalBytes ?? 250 * 1024 * 1024);
  if (!Number.isSafeInteger(maxAssets) || maxAssets < 1 || !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1) {
    return { ok: false, reason: "asset_quota_config_invalid" };
  }
  try {
    const ownerDir = await ensurePrivateOwnerDir(root, owner);
    let releaseQuotaLock;
    try { releaseQuotaLock = await acquireOwnerQuotaLock(ownerDir); }
    catch { return { ok: false, reason: "asset_quota_busy" }; }
    let usage;
    try {
      await reconcileOwnerAssets(ownerDir);
      usage = await measureOwnerUsage(ownerDir);
    } finally {
      await releaseQuotaLock().catch(() => {});
    }
    return {
      ok: true,
      ...usage,
      quota: {
        maxAssets,
        maxTotalBytes,
        remainingAssets: Math.max(0, maxAssets - usage.assetCount),
        remainingBytes: Math.max(0, maxTotalBytes - usage.totalBytes)
      }
    };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return {
        ok: true,
        assetCount: 0,
        totalBytes: 0,
        quota: { maxAssets, maxTotalBytes, remainingAssets: maxAssets, remainingBytes: maxTotalBytes }
      };
    }
    return { ok: false, reason: "asset_usage_unavailable" };
  }
}

export async function listCreativeAssets(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  if (!root || !owner) return { ok: false, reason: "asset_storage_or_owner_missing" };
  if (!assetEncryptionKey(options)) return { ok: false, reason: "asset_encryption_key_missing_or_invalid", assets: [], total: 0 };
  try {
    const ownerDir = await ensurePrivateOwnerDir(root, owner);
    const names = await readdir(ownerDir, { withFileTypes: true });
    const ids = names.filter((item) => item.isFile() && validAssetId(item.name)).map((item) => item.name);
    const assets = [];
    let invalidCount = 0;
    for (const assetId of ids) {
      const result = await readCreativeAsset({ ownerId: input.ownerId, assetId }, options);
      if (result.ok) assets.push(result.asset);
      else invalidCount += 1;
    }
    assets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limit = Math.max(1, Math.min(200, Number(input.limit) || 50));
    return { ok: true, assets: assets.slice(0, limit), total: ids.length, invalidCount };
  } catch {
    return { ok: false, reason: "asset_listing_unavailable", assets: [], total: 0 };
  }
}

export async function deleteCreativeAsset(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  const assetId = input.assetId;
  if (!root || !owner || !validAssetId(assetId)) return { ok: false, reason: "asset_not_found" };
  try {
    const ownerDir = await ensurePrivateOwnerDir(root, owner);
    let releaseQuotaLock;
    try {
      releaseQuotaLock = await acquireOwnerQuotaLock(ownerDir);
    } catch {
      return { ok: false, reason: "asset_quota_busy" };
    }
    try {
      const verified = await readCreativeAsset({ ownerId: input.ownerId, assetId }, options);
      if (!verified.ok) return { ok: false, reason: "asset_not_found" };
      await unlink(path.join(ownerDir, assetId));
      await unlink(path.join(ownerDir, assetId + ".json"));
      return { ok: true, assetId, deleted: true };
    } finally {
      await releaseQuotaLock().catch(() => {});
    }
  } catch {
    return { ok: false, reason: "asset_delete_failed" };
  }
}
