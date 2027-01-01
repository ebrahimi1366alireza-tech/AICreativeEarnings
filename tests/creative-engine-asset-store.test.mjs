import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, symlink, chmod, access } from "node:fs/promises";
import { createHash, createHmac } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset, readCreativeAsset, listCreativeAssets, deleteCreativeAsset, getCreativeAssetUsage } from "../lib/creative-engine/asset-store.mjs";

const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const ASSET_KEY = "0123456789abcdef".repeat(4);
process.env.CREATIVE_ASSET_ENCRYPTION_KEY = ASSET_KEY;

test("stores a private asset with owner scope and verifies its digest", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png, mimeType: "image/png" }, { root });
    assert.equal(saved.ok, true);
    assert.equal(saved.asset.status, "private_draft");
    const read = await readCreativeAsset({ ownerId: "owner-a", assetId: saved.asset.assetId }, { root });
    assert.equal(read.ok, true);
    assert.equal(read.asset.sha256, saved.asset.sha256);
    assert.deepEqual(read.bytes, png);
    const denied = await readCreativeAsset({ ownerId: "owner-b", assetId: saved.asset.assetId }, { root });
    assert.equal(denied.ok, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects spoofed MIME types and oversized assets before writing", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const spoofed = await saveCreativeAsset({ ownerId: "owner-a", bytes: Buffer.from("not an image"), mimeType: "image/png" }, { root });
    assert.equal(spoofed.ok, false);
    assert.equal(spoofed.reason, "asset_mime_invalid");
    const oversized = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root, maxBytes: 4 });
    assert.equal(oversized.ok, false);
    assert.equal(oversized.reason, "asset_size_invalid");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("detects modified asset bytes on read", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root });
    assert.equal(saved.ok, true);
    const ownerKey = saved.asset.ownerKey;
    await writeFile(path.join(root, ownerKey, saved.asset.assetId), Buffer.from("changed"));
    const read = await readCreativeAsset({ ownerId: "owner-a", assetId: saved.asset.assetId }, { root });
    assert.equal(read.ok, false);
    assert.equal(read.reason, "asset_integrity_check_failed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("lists and deletes only the owner's verified private assets", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const first = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root });
    const second = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root });
    const other = await saveCreativeAsset({ ownerId: "owner-b", bytes: png }, { root });
    assert.equal(first.ok && second.ok && other.ok, true);

    const listed = await listCreativeAssets({ ownerId: "owner-a" }, { root });
    assert.equal(listed.ok, true);
    assert.equal(listed.total, 2);
    assert.deepEqual(new Set(listed.assets.map((item) => item.assetId)), new Set([first.asset.assetId, second.asset.assetId]));

    const denied = await deleteCreativeAsset({ ownerId: "owner-b", assetId: first.asset.assetId }, { root });
    assert.equal(denied.ok, false);
    const removed = await deleteCreativeAsset({ ownerId: "owner-a", assetId: first.asset.assetId }, { root });
    assert.equal(removed.ok, true);
    assert.equal(removed.deleted, true);
    assert.equal((await readCreativeAsset({ ownerId: "owner-a", assetId: first.asset.assetId }, { root })).ok, false);
    assert.equal((await readCreativeAsset({ ownerId: "owner-b", assetId: other.asset.assetId }, { root })).ok, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("refuses a symlinked owner directory", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  const outside = await mkdtemp(path.join(os.tmpdir(), "creative-assets-outside-"));
  try {
    const ownerHash = (await import("node:crypto")).createHash("sha256").update("owner-a").digest("hex");
    await symlink(outside, path.join(root, ownerHash), "dir");
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root });
    assert.equal(saved.ok, false);
    const listed = await listCreativeAssets({ ownerId: "owner-a" }, { root });
    assert.equal(listed.ok, false);
    assert.equal(listed.reason, "asset_listing_unavailable");
    assert.equal(listed.total, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("refuses an asset root with group or world permissions", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    await chmod(root, 0o755);
    const saved = await saveCreativeAsset({ ownerId: "owner-a", bytes: png }, { root });
    assert.equal(saved.ok, false);
    assert.equal(saved.reason, "asset_storage_write_failed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("accepts validated WebM, GIF, FLAC and OGG media signatures", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  const fixtures = [
    ["video/webm", Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00])],
    ["image/gif", Buffer.from("GIF89a0000", "ascii")],
    ["audio/flac", Buffer.from("fLaC0000", "ascii")],
    ["audio/ogg", Buffer.from("OggS0000", "ascii")]
  ];
  try {
    for (const [mimeType, bytes] of fixtures) {
      const saved = await saveCreativeAsset({ ownerId: "media-owner", bytes, mimeType }, { root });
      assert.equal(saved.ok, true, mimeType);
      const loaded = await readCreativeAsset({ ownerId: "media-owner", assetId: saved.asset.assetId }, { root });
      assert.equal(loaded.ok, true, mimeType);
      assert.equal(loaded.asset.mimeType, mimeType);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("enforces per-owner asset-count and byte quotas without pruning existing assets", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const first = await saveCreativeAsset({ ownerId: "quota-owner", bytes: png }, { root, maxAssets: 1, maxTotalBytes: 1024 });
    assert.equal(first.ok, true);
    const countBlocked = await saveCreativeAsset({ ownerId: "quota-owner", bytes: png }, { root, maxAssets: 1, maxTotalBytes: 1024 });
    assert.equal(countBlocked.ok, false);
    assert.equal(countBlocked.reason, "asset_quota_exceeded");
    const bytesBlocked = await saveCreativeAsset({ ownerId: "quota-owner", bytes: png }, { root, maxAssets: 2, maxTotalBytes: png.length });
    assert.equal(bytesBlocked.ok, false);
    assert.equal(bytesBlocked.reason, "asset_quota_exceeded");
    assert.equal((await readCreativeAsset({ ownerId: "quota-owner", assetId: first.asset.assetId }, { root })).ok, true);
    assert.equal((await listCreativeAssets({ ownerId: "quota-owner" }, { root })).total, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects invalid quota configuration", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "quota-owner", bytes: png }, { root, maxAssets: 0 });
    assert.equal(saved.ok, false);
    assert.equal(saved.reason, "asset_quota_config_invalid");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("serializes concurrent writes so per-owner quotas cannot be exceeded", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const results = await Promise.all([
      saveCreativeAsset({ ownerId: "concurrent-owner", bytes: png }, { root, maxAssets: 1, maxTotalBytes: 1024 }),
      saveCreativeAsset({ ownerId: "concurrent-owner", bytes: png }, { root, maxAssets: 1, maxTotalBytes: 1024 })
    ]);
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal(results.filter((result) => result.reason === "asset_quota_exceeded").length, 1);
    const listed = await listCreativeAssets({ ownerId: "concurrent-owner" }, { root });
    assert.equal(listed.total, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reports owner-scoped asset quota usage and remaining capacity", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    const first = await saveCreativeAsset({ ownerId: "usage-owner", bytes: png }, { root, maxAssets: 4, maxTotalBytes: 100 });
    const second = await saveCreativeAsset({ ownerId: "usage-owner", bytes: png }, { root, maxAssets: 4, maxTotalBytes: 100 });
    assert.equal(first.ok && second.ok, true);
    const usage = await getCreativeAssetUsage({ ownerId: "usage-owner" }, { root, maxAssets: 4, maxTotalBytes: 100 });
    assert.equal(usage.ok, true);
    assert.equal(usage.assetCount, 2);
    assert.equal(usage.totalBytes, (png.length + 32) * 2);
    assert.equal(usage.quota.remainingAssets, 2);
    assert.equal(usage.quota.remainingBytes, 100 - (png.length + 32) * 2);
    const other = await getCreativeAssetUsage({ ownerId: "unused-owner" }, { root, maxAssets: 4, maxTotalBytes: 100 });
    assert.equal(other.ok, true);
    assert.equal(other.assetCount, 0);
    assert.equal(other.quota.remainingAssets, 4);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("fails closed instead of reporting an empty list when asset storage is unsafe", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-"));
  try {
    await chmod(root, 0o755);
    const listed = await listCreativeAssets({ ownerId: "unsafe-list-owner" }, { root });
    assert.equal(listed.ok, false);
    assert.equal(listed.reason, "asset_listing_unavailable");
    assert.deepEqual(listed.assets, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("stores ciphertext at rest and rejects missing or wrong asset keys", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-encrypted-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "encrypted-owner", bytes: png }, { root });
    assert.equal(saved.ok, true);
    const stored = await (await import("node:fs/promises")).readFile(path.join(root, saved.asset.ownerKey, saved.asset.assetId));
    assert.equal(stored.subarray(0, 4).toString("ascii"), "MCA1");
    assert.equal(stored.includes(png), false);

    const originalKey = process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
    delete process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
    const noKey = await readCreativeAsset({ ownerId: "encrypted-owner", assetId: saved.asset.assetId }, { root });
    assert.equal(noKey.ok, false);
    assert.equal(noKey.reason, "asset_encryption_key_missing_or_invalid");
    const noKeyList = await listCreativeAssets({ ownerId: "encrypted-owner" }, { root });
    assert.equal(noKeyList.ok, false);
    assert.equal(noKeyList.reason, "asset_encryption_key_missing_or_invalid");
    process.env.CREATIVE_ASSET_ENCRYPTION_KEY = "ffffffff".repeat(8);
    const wrongKey = await readCreativeAsset({ ownerId: "encrypted-owner", assetId: saved.asset.assetId }, { root });
    assert.equal(wrongKey.ok, false);
    assert.equal(wrongKey.reason, "asset_integrity_check_failed");
    process.env.CREATIVE_ASSET_ENCRYPTION_KEY = originalKey;

    const restored = await readCreativeAsset({ ownerId: "encrypted-owner", assetId: saved.asset.assetId }, { root });
    assert.equal(restored.ok, true);
    assert.deepEqual(restored.bytes, png);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("refuses asset writes when the dedicated encryption key is missing", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-no-key-"));
  const originalKey = process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
  try {
    delete process.env.CREATIVE_ASSET_ENCRYPTION_KEY;
    const saved = await saveCreativeAsset({ ownerId: "no-key-owner", bytes: png }, { root });
    assert.equal(saved.ok, false);
    assert.equal(saved.reason, "asset_encryption_key_missing_or_invalid");
  } finally {
    process.env.CREATIVE_ASSET_ENCRYPTION_KEY = originalKey;
    await rm(root, { recursive: true, force: true });
  }
});


test("stores and reads media larger than the former 25 MiB ceiling", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-large-media-"));
  const largePng = Buffer.alloc(26 * 1024 * 1024);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(largePng);
  try {
    const saved = await saveCreativeAsset({ ownerId: "large-media-owner", bytes: largePng, mimeType: "image/png" }, { root });
    assert.equal(saved.ok, true);
    assert.equal(saved.asset.byteLength, largePng.length);
    const loaded = await readCreativeAsset({ ownerId: "large-media-owner", assetId: saved.asset.assetId }, { root });
    assert.equal(loaded.ok, true);
    assert.equal(loaded.bytes.length, largePng.length);
    const listed = await listCreativeAssets({ ownerId: "large-media-owner" }, { root });
    assert.equal(listed.ok, true);
    assert.equal(listed.total, 1);
    assert.equal(listed.assets[0].assetId, saved.asset.assetId);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("fails closed for invalid asset size limits on both write and read", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-invalid-limit-"));
  try {
    const invalidWrite = await saveCreativeAsset(
      { ownerId: "limit-owner", bytes: png },
      { root, maxBytes: 0 }
    );
    assert.equal(invalidWrite.ok, false);
    assert.equal(invalidWrite.reason, "asset_size_invalid");

    const saved = await saveCreativeAsset({ ownerId: "limit-owner", bytes: png }, { root });
    assert.equal(saved.ok, true);
    for (const maxBytes of [0, -1, "not-a-number", Number.NaN, Number.POSITIVE_INFINITY]) {
      const loaded = await readCreativeAsset(
        { ownerId: "limit-owner", assetId: saved.asset.assetId },
        { root, maxBytes }
      );
      assert.equal(loaded.ok, false, String(maxBytes));
      assert.equal(loaded.reason, "asset_size_limit_invalid", String(maxBytes));
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("enforces byte quota against encrypted on-disk size", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-encrypted-quota-"));
  try {
    const exactLimit = png.length + 32;
    const saved = await saveCreativeAsset(
      { ownerId: "encrypted-quota-owner", bytes: png },
      { root, maxTotalBytes: exactLimit }
    );
    assert.equal(saved.ok, true);
    const usage = await getCreativeAssetUsage(
      { ownerId: "encrypted-quota-owner" },
      { root, maxTotalBytes: exactLimit }
    );
    assert.equal(usage.ok, true);
    assert.equal(usage.totalBytes, exactLimit);
    assert.equal(usage.quota.remainingBytes, 0);

    const second = await saveCreativeAsset(
      { ownerId: "encrypted-quota-owner", bytes: Buffer.from(png) },
      { root, maxTotalBytes: exactLimit * 2 - 1 }
    );
    assert.equal(second.ok, false);
    assert.equal(second.reason, "asset_quota_exceeded");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("serializes concurrent deletes for the same owner asset", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-delete-race-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "delete-race-owner", bytes: png }, { root });
    assert.equal(saved.ok, true);
    const results = await Promise.all([
      deleteCreativeAsset({ ownerId: "delete-race-owner", assetId: saved.asset.assetId }, { root }),
      deleteCreativeAsset({ ownerId: "delete-race-owner", assetId: saved.asset.assetId }, { root })
    ]);
    assert.equal(results.filter((result) => result.ok).length, 1);
    assert.equal((await getCreativeAssetUsage({ ownerId: "delete-race-owner" }, { root })).assetCount, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("rejects non-canonical asset identifiers and recovers incomplete asset pairs", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-recovery-"));
  try {
    const saved = await saveCreativeAsset({ ownerId: "recovery-owner", bytes: png }, { root });
    assert.equal(saved.ok, true);
    const ownerDir = path.join(root, saved.asset.ownerKey);
    const orphanId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    await writeFile(path.join(ownerDir, orphanId), Buffer.from("orphan-ciphertext"));
    await writeFile(path.join(ownerDir, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.json"), Buffer.from("{}"));
    const invalid = await readCreativeAsset(
      { ownerId: "recovery-owner", assetId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" },
      { root }
    );
    assert.equal(invalid.ok, false);
    const usage = await getCreativeAssetUsage({ ownerId: "recovery-owner" }, { root });
    assert.equal(usage.ok, true);
    assert.equal(usage.assetCount, 1);
    await assert.rejects(access(path.join(ownerDir, orphanId)));
    await assert.rejects(access(path.join(ownerDir, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.json")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("derives a domain-separated metadata MAC key from the asset root key", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "creative-assets-mac-key-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const saved = await saveCreativeAsset({ ownerId: "mac-owner", bytes: png }, { root });
  assert.equal(saved.ok, true);
  const ownerHash = createHash("sha256").update("mac-owner").digest("hex");
  const metadata = JSON.parse(await readFile(path.join(root, ownerHash, saved.asset.assetId + ".json"), "utf8"));
  const authPayload = JSON.stringify({
    assetId: metadata.assetId,
    ownerKey: metadata.ownerKey,
    mimeType: metadata.mimeType,
    byteLength: metadata.byteLength,
    encryption: metadata.encryption,
    sha256: metadata.sha256,
    createdAt: metadata.createdAt,
    status: metadata.status
  });
  const rootKey = Buffer.from(ASSET_KEY, "hex");
  const macKey = createHmac("sha256", rootKey).update("creative-asset-metadata-mac-key:v1").digest();
  const expected = createHmac("sha256", macKey)
    .update("creative-asset-metadata:v1\\0")
    .update(authPayload)
    .digest("hex");
  const reusedRootKey = createHmac("sha256", rootKey)
    .update("creative-asset-metadata:v1\\0")
    .update(authPayload)
    .digest("hex");
  assert.equal(metadata.metadataMac, expected);
  assert.notEqual(metadata.metadataMac, reusedRootKey);
});
