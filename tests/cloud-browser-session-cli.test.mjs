import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, lstat, rm, symlink } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const cli = new URL("../scripts/cloud-browser-session.mjs", import.meta.url).pathname;

test("session CLI refuses a symlinked profile parent before creating anything through it", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-session-cli-link-"));
  try {
    const outside = path.join(root, "outside");
    const linked = path.join(root, "linked");
    await mkdir(outside);
    await symlink(outside, linked);
    const profile = path.join(linked, "chrome-profile");
    const result = spawnSync(process.execPath, [cli, "restore"], {
      encoding: "utf8",
      env: {
        ...process.env,
        CLOUD_BROWSER_PROFILE_DIR: profile,
        CLOUD_BROWSER_SESSION_DIR: path.join(root, "vault"),
        CLOUD_BROWSER_OWNER_ID: "",
        CLOUD_BROWSER_SESSION_KEY: ""
      }
    });
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stderr, /invalid_session_directory/);
    await assert.rejects(lstat(profile), { code: "ENOENT" });
    assert.deepEqual((await import("node:fs/promises")).readdir
      ? await (await import("node:fs/promises")).readdir(outside)
      : [], []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("session CLI creates a private profile parent for an ephemeral restore", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-session-cli-safe-"));
  try {
    const profile = path.join(root, "private-parent", "chrome-profile");
    const result = spawnSync(process.execPath, [cli, "restore"], {
      encoding: "utf8",
      env: {
        ...process.env,
        CLOUD_BROWSER_PROFILE_DIR: profile,
        CLOUD_BROWSER_SESSION_DIR: path.join(root, "vault"),
        CLOUD_BROWSER_OWNER_ID: "",
        CLOUD_BROWSER_SESSION_KEY: ""
      }
    });
    assert.equal(result.status, 0, result.stderr);
    const info = await lstat(path.dirname(profile));
    assert.equal(info.isDirectory(), true);
    assert.equal(info.mode & 0o777, 0o700);
    assert.equal((await lstat(profile)).isDirectory(), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
