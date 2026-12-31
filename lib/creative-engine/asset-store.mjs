import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, lstat } from "node:fs/promises";
import path from "node:path";

const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const MIME_SIGNATURES = Object.freeze({
  "image/png": (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  "image/jpeg": (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
  "audio/wav": (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WAVE",
  "audio/mpeg": (b) => b.length >= 3 && (b.toString("ascii", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)),
  "video/mp4": (b) => b.length >= 12 && b.toString("ascii", 4, 8) === "ftyp"
});

function ownerKey(ownerId) {
  const value = String(ownerId || "").trim();
  if (!value || value.length > 256) return null;
  return createHash("sha256").update(value).digest("hex");
}

function detectMime(bytes) {
  for (const [mime, matches] of Object.entries(MIME_SIGNATURES)) if (matches(bytes)) return mime;
  return null;
}

function safeRoot(value) {
  const root = String(value || "").trim();
  if (!root) return null;
  return path.resolve(root);
}

async function ensureRegularFile(filePath) {
  const info = await lstat(filePath);
  return info.isFile() && !info.isSymbolicLink();
}

export async function saveCreativeAsset(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  if (!root || !owner) return { ok: false, reason: "asset_storage_or_owner_missing" };
  const bytes = Buffer.isBuffer(input.bytes) ? input.bytes : Buffer.from(input.bytes || []);
  if (!bytes.length || bytes.length > (options.maxBytes || MAX_ASSET_BYTES)) return { ok: false, reason: "asset_size_invalid" };
  const mimeType = detectMime(bytes);
  if (!mimeType || (input.mimeType && input.mimeType !== mimeType)) return { ok: false, reason: "asset_mime_invalid" };

  const assetId = randomUUID();
  const ownerDir = path.join(root, owner);
  const filePath = path.join(ownerDir, assetId);
  const metadataPath = path.join(ownerDir, assetId + ".json");
  try {
    await mkdir(ownerDir, { recursive: true, mode: 0o700 });
    const handle = await open(filePath, "wx", 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    const metadata = {
      assetId, ownerKey: owner, mimeType, byteLength: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      createdAt: new Date().toISOString(), status: "private_draft"
    };
    const metaHandle = await open(metadataPath, "wx", 0o600);
    try { await metaHandle.writeFile(JSON.stringify(metadata), "utf8"); await metaHandle.sync(); } finally { await metaHandle.close(); }
    return { ok: true, asset: { ...metadata } };
  } catch {
    return { ok: false, reason: "asset_storage_write_failed" };
  }
}

export async function readCreativeAsset(input = {}, options = {}) {
  const root = safeRoot(options.root || process.env.CREATIVE_ASSET_ROOT);
  const owner = ownerKey(input.ownerId);
  const assetId = String(input.assetId || "");
  if (!root || !owner || !/^[0-9a-f-]{36}$/i.test(assetId)) return { ok: false, reason: "asset_not_found" };
  const ownerDir = path.join(root, owner);
  const filePath = path.join(ownerDir, assetId);
  const metadataPath = path.join(ownerDir, assetId + ".json");
  try {
    if (!(await ensureRegularFile(filePath)) || !(await ensureRegularFile(metadataPath))) return { ok: false, reason: "asset_not_found" };
    const [bytes, raw] = await Promise.all([readFile(filePath), readFile(metadataPath, "utf8")]);
    const metadata = JSON.parse(raw);
    if (metadata.assetId !== assetId || metadata.ownerKey !== owner || metadata.byteLength !== bytes.length ||
        metadata.sha256 !== createHash("sha256").update(bytes).digest("hex") || detectMime(bytes) !== metadata.mimeType) {
      return { ok: false, reason: "asset_integrity_check_failed" };
    }
    return { ok: true, asset: metadata, bytes };
  } catch {
    return { ok: false, reason: "asset_not_found" };
  }
}
