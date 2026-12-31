import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset, readCreativeAsset } from "../lib/creative-engine/asset-store.mjs";

const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);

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
