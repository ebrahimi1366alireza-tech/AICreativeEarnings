import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, chmod, readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { saveCreativeAsset } from "../lib/creative-engine/asset-store.mjs";

const script = path.resolve("scripts/creative-engine-backup.mjs");
const ownerId = "8b0a6f2e-91d4-4b37-8f12-12eac5a9b001";
const key = "0123456789abcdef".repeat(4);
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

function run(args, env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env }
  });
}

test("backup CLI requires explicit restore confirmation and never accepts key arguments", () => {
  const baseEnv = {
    CREATIVE_ENGINE_OWNER_ID: ownerId,
    CREATIVE_ASSET_ENCRYPTION_KEY: key
  };
  const missingConfirmation = run(["restore", "--bundle-dir", "/tmp/nonexistent"], baseEnv);
  assert.notEqual(missingConfirmation.status, 0);
  assert.match(missingConfirmation.stderr, /explicit/);
  const keyArgument = run(["export", "--bundle-dir", "/tmp/new", "--key", key], baseEnv);
  assert.notEqual(keyArgument.status, 0);
  assert.equal(keyArgument.stdout.includes(key), false);
  assert.equal(keyArgument.stderr.includes(key), false);
});

test("backup CLI exports, verifies, and restores a portable encrypted bundle", async () => {
  const sourceRoot = await mkdtemp(path.join(os.tmpdir(), "creative-cli-source-"));
  const targetRoot = await mkdtemp(path.join(os.tmpdir(), "creative-cli-target-"));
  const bundleParent = await mkdtemp(path.join(os.tmpdir(), "creative-cli-bundle-"));
  try {
    const saved = await saveCreativeAsset({ ownerId, bytes: png }, { root: sourceRoot, encryptionKey: key });
    assert.equal(saved.ok, true);
    const bundleDir = path.join(bundleParent, "bundle");
    const env = {
      CREATIVE_ENGINE_OWNER_ID: ownerId,
      CREATIVE_ASSET_ENCRYPTION_KEY: key,
      CREATIVE_ASSET_ROOT: sourceRoot
    };
    const exported = run(["export", "--bundle-dir", bundleDir], env);
    assert.equal(exported.status, 0, exported.stderr);
    assert.match(exported.stdout, /"assetCount": 1/);
    assert.equal(exported.stdout.includes(key), false);

    const verified = run(["verify", "--bundle-dir", bundleDir], env);
    assert.equal(verified.status, 0, verified.stderr);
    assert.match(verified.stdout, /"verifiedAssetCount": 1/);

    const restored = run(["restore", "--bundle-dir", bundleDir, "--confirm-restore"], {
      ...env,
      CREATIVE_ASSET_ROOT: targetRoot
    });
    assert.equal(restored.status, 0, restored.stderr);
    assert.match(restored.stdout, /"restoredAssetCount": 1/);
    assert.equal((await readdir(targetRoot)).some((name) => /^[0-9a-f]{64}$/.test(name)), true);

    const overwrite = run(["restore", "--bundle-dir", bundleDir, "--confirm-restore"], {
      ...env,
      CREATIVE_ASSET_ROOT: targetRoot
    });
    assert.notEqual(overwrite.status, 0);
    assert.match(overwrite.stderr, /already_exists/);
  } finally {
    await rm(sourceRoot, { recursive: true, force: true });
    await rm(targetRoot, { recursive: true, force: true });
    await rm(bundleParent, { recursive: true, force: true });
  }
});

test("backup CLI help is available without secrets", () => {
  const result = run(["export", "--help"]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /CREATIVE_ASSET_ENCRYPTION_KEY/);
});
