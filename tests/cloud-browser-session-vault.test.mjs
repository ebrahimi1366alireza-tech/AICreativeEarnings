import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile, stat, open } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { encryptBrowserProfile, restoreBrowserProfile } from "../lib/cloud-browser-session-vault.mjs";

const key = Buffer.alloc(32, 7).toString("base64");

test("browser session vault encrypts and restores an owner/provider-scoped profile", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-test-"));
  try {
    const profile = path.join(root, "profile");
    const restored = path.join(root, "restored");
    const vault = path.join(root, "persistent", "account.enc");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "synthetic-cookie-value");
    await writeFile(path.join(profile, "Preferences"), JSON.stringify({ profile: "synthetic" }));
    await encryptBrowserProfile({ profileDir: profile, vaultFile: vault, ownerId: "owner-1", provider: "instagram", accountId: "account-1", env: { CLOUD_BROWSER_SESSION_KEY: key + "\n" } });
    const encrypted = await readFile(vault);
    assert.equal(encrypted.includes(Buffer.from("synthetic-cookie-value")), false);
    assert.equal((await stat(vault)).mode & 0o777, 0o600);
    assert.equal((await stat(path.dirname(vault))).mode & 0o777, 0o700);
    await restoreBrowserProfile({ vaultFile: vault, profileDir: restored, ownerId: "owner-1", provider: "instagram", accountId: "account-1", env: { CLOUD_BROWSER_SESSION_KEY: key + "\n" } });
    assert.equal(await readFile(path.join(restored, "Cookies"), "utf8"), "synthetic-cookie-value");
    assert.deepEqual(JSON.parse(await readFile(path.join(restored, "Preferences"), "utf8")), { profile: "synthetic" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("browser session vault denies cross-owner and cross-provider restore", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-scope-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "private");
    const vault = path.join(root, "account.enc");
    await encryptBrowserProfile({ profileDir: profile, vaultFile: vault, ownerId: "owner-1", provider: "facebook", accountId: "page-1", env: { CLOUD_BROWSER_SESSION_KEY: key } });
    await assert.rejects(restoreBrowserProfile({ vaultFile: vault, profileDir: path.join(root, "wrong-owner"), ownerId: "owner-2", provider: "facebook", accountId: "page-1", env: { CLOUD_BROWSER_SESSION_KEY: key } }), /session_context_mismatch/);
    await assert.rejects(restoreBrowserProfile({ vaultFile: vault, profileDir: path.join(root, "wrong-provider"), ownerId: "owner-1", provider: "instagram", accountId: "page-1", env: { CLOUD_BROWSER_SESSION_KEY: key } }), /session_context_mismatch/);
    await assert.rejects(restoreBrowserProfile({ vaultFile: vault, profileDir: path.join(root, "wrong-account"), ownerId: "owner-1", provider: "facebook", accountId: "page-2", env: { CLOUD_BROWSER_SESSION_KEY: key } }), /session_context_mismatch/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("browser session vault rejects missing key and tampered ciphertext", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-tamper-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "secret-cookie");
    const vault = path.join(root, "account.enc");
    await assert.rejects(encryptBrowserProfile({ profileDir: profile, vaultFile: vault, ownerId: "owner-1", provider: "x", accountId: "account-1", env: {} }), /session_key_not_configured/);
    await encryptBrowserProfile({ profileDir: profile, vaultFile: vault, ownerId: "owner-1", provider: "x", accountId: "account-1", env: { CLOUD_BROWSER_SESSION_KEY: key } });
    const data = await readFile(vault);
    data[data.length - 20] ^= 0x01;
    await writeFile(vault, data);
    await assert.rejects(restoreBrowserProfile({ vaultFile: vault, profileDir: path.join(root, "tampered"), ownerId: "owner-1", provider: "x", accountId: "account-1", env: { CLOUD_BROWSER_SESSION_KEY: key } }));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore rejects symlinks and does not write outside the restore root", async () => {
  const { symlink } = await import("node:fs/promises");
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-link-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    await symlink("../../outside-target", path.join(profile, "escape-link"));
    const vault = path.join(root, "account.enc");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: vault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    const outside = path.join(root, "outside-target");
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vault,
        profileDir: path.join(root, "restored"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /archive_link_or_special_file_denied/
    );
    await assert.rejects(stat(outside), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session vault refuses a symlinked persistent directory", async () => {
  const { symlink } = await import("node:fs/promises");
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-parent-link-"));
  try {
    const profile = path.join(root, "profile");
    const outside = path.join(root, "outside");
    const linked = path.join(root, "linked");
    await mkdir(profile);
    await mkdir(outside);
    await writeFile(path.join(profile, "Cookies"), "synthetic");
    await symlink(outside, linked);
    await assert.rejects(
      encryptBrowserProfile({
        profileDir: profile,
        vaultFile: path.join(linked, "account.enc"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /unsafe_session_directory_ancestry/
    );
    await assert.rejects(stat(path.join(outside, "account.enc")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("browser session restore refuses a symlinked vault file", async () => {
  const { symlink } = await import("node:fs/promises");
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-file-link-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "synthetic");
    const realVault = path.join(root, "real.session.enc");
    const linkedVault = path.join(root, "linked.session.enc");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: realVault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    await symlink(realVault, linkedVault);
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: linkedVault,
        profileDir: path.join(root, "restored"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /invalid_vault_file/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore leaves an existing profile untouched on collision", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-collision-"));
  try {
    const profile = path.join(root, "profile");
    const vault = path.join(root, "account.enc");
    const target = path.join(root, "restored");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "encrypted-session");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: vault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    await mkdir(target);
    await writeFile(path.join(target, "sentinel"), "keep-this-profile");
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vault,
        profileDir: target,
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      })
    );
    assert.equal(await readFile(path.join(target, "sentinel"), "utf8"), "keep-this-profile");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore rejects oversized vaults before reading their contents", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-oversized-"));
  try {
    const vault = path.join(root, "oversized.enc");
    const handle = await open(vault, "w");
    try {
      await handle.truncate(256 * 1024 * 1024 + 8192);
    } finally {
      await handle.close();
    }
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vault,
        profileDir: path.join(root, "restored"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /profile_archive_too_large/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore rejects archives whose expanded size exceeds the limit", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-expansion-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    const oversized = await open(path.join(profile, "large-profile-file"), "w");
    try {
      await oversized.truncate(256 * 1024 * 1024 + 1);
    } finally {
      await oversized.close();
    }
    const vault = path.join(root, "account.enc");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: vault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vault,
        profileDir: path.join(root, "restored"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /archive_expansion_limit/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore refuses a symlinked vault parent directory", async () => {
  const { symlink } = await import("node:fs/promises");
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-parent-restore-link-"));
  try {
    const profile = path.join(root, "profile");
    const realDirectory = path.join(root, "real-vault-directory");
    const linkedDirectory = path.join(root, "linked-vault-directory");
    await mkdir(profile);
    await mkdir(realDirectory);
    await writeFile(path.join(profile, "Cookies"), "synthetic");
    const realVault = path.join(realDirectory, "account.enc");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: realVault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    await symlink(realDirectory, linkedDirectory);
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: path.join(linkedDirectory, "account.enc"),
        profileDir: path.join(root, "restored"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /unsafe_session_directory_ancestry/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session restore refuses an existing empty target directory", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-empty-collision-"));
  try {
    const profile = path.join(root, "profile");
    const vault = path.join(root, "account.enc");
    const target = path.join(root, "restored");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "encrypted-session");
    await encryptBrowserProfile({
      profileDir: profile,
      vaultFile: vault,
      ownerId: "owner-1",
      provider: "chrome",
      accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: key }
    });
    await mkdir(target);
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vault,
        profileDir: target,
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /restore_target_already_exists/
    );
    assert.deepEqual(await (await import("node:fs/promises")).readdir(target), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session vault supports versioned key rotation while retaining legacy v1 restore", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-key-rotation-"));
  const v1 = Buffer.alloc(32, 7).toString("base64");
  const v2 = Buffer.alloc(32, 8).toString("base64");
  try {
    const profile = path.join(root, "profile");
    const restoredV1 = path.join(root, "restored-v1");
    const rotatedProfile = path.join(root, "rotated-profile");
    const restoredV2 = path.join(root, "restored-v2");
    const vaultV1 = path.join(root, "v1.session.enc");
    const vaultV2 = path.join(root, "v2.session.enc");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "synthetic-rotating-session");

    await encryptBrowserProfile({
      profileDir: profile, vaultFile: vaultV1, ownerId: "owner-1", provider: "chrome", accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: v1 }
    });
    await restoreBrowserProfile({
      vaultFile: vaultV1, profileDir: restoredV1, ownerId: "owner-1", provider: "chrome", accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY: v1, CLOUD_BROWSER_SESSION_KEY_V2: v2 }
    });
    assert.equal(await readFile(path.join(restoredV1, "Cookies"), "utf8"), "synthetic-rotating-session");

    await encryptBrowserProfile({
      profileDir: restoredV1, vaultFile: vaultV2, ownerId: "owner-1", provider: "chrome", accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY_V2: v2, CLOUD_BROWSER_SESSION_KEY_VERSION: "2" }
    });
    const encrypted = await readFile(vaultV2);
    const headerLength = encrypted.readUInt32BE(8);
    const header = JSON.parse(encrypted.subarray(12, 12 + headerLength).toString("utf8"));
    assert.equal(header.keyVersion, 2);

    await restoreBrowserProfile({
      vaultFile: vaultV2, profileDir: restoredV2, ownerId: "owner-1", provider: "chrome", accountId: "primary",
      env: { CLOUD_BROWSER_SESSION_KEY_V2: v2 }
    });
    assert.equal(await readFile(path.join(restoredV2, "Cookies"), "utf8"), "synthetic-rotating-session");
    await assert.rejects(
      restoreBrowserProfile({
        vaultFile: vaultV2, profileDir: path.join(root, "wrong-key"), ownerId: "owner-1", provider: "chrome", accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY_V2: v1 }
      })
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("browser session encryption rejects malformed active key versions", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-key-version-"));
  try {
    const profile = path.join(root, "profile");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "synthetic");
    await assert.rejects(
      encryptBrowserProfile({
        profileDir: profile, vaultFile: path.join(root, "bad-version.enc"),
        ownerId: "owner-1", provider: "chrome", accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key, CLOUD_BROWSER_SESSION_KEY_VERSION: "01" }
      }),
      /invalid_session_key_version/
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("browser session encryption refuses a symlinked profile parent", async () => {
  const { symlink } = await import("node:fs/promises");
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-profile-parent-link-"));
  try {
    const realParent = path.join(root, "real-parent");
    const linkedParent = path.join(root, "linked-parent");
    await mkdir(realParent);
    const profile = path.join(realParent, "profile");
    await mkdir(profile);
    await writeFile(path.join(profile, "Cookies"), "synthetic");
    await symlink(realParent, linkedParent);
    await assert.rejects(
      encryptBrowserProfile({
        profileDir: path.join(linkedParent, "profile"),
        vaultFile: path.join(root, "account.enc"),
        ownerId: "owner-1",
        provider: "chrome",
        accountId: "primary",
        env: { CLOUD_BROWSER_SESSION_KEY: key }
      }),
      /unsafe_session_directory_ancestry/
    );
    await assert.rejects(stat(path.join(root, "account.enc")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("process identity capture retries after a transient /proc failure", async () => {
  const { spawnSync } = await import("node:child_process");
  const root = await mkdtemp(path.join(os.tmpdir(), "cloud-browser-identity-"));
  const record = path.join(root, "chrome.pid");
  try {
    const helper = path.resolve("scripts/cloud-browser-process-identity.sh");
    const script = [
      `source "${helper}"`,
      "calls=0",
      "cloud_browser_process_starttime() { calls=$((calls + 1)); if (( calls < 3 )); then return 1; fi; printf 123456; }",
      `cloud_browser_record_process_identity "$$" "$1" 4 0`
    ].join("\\n");
    const result = spawnSync("bash", ["-c", script, "test", record], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(await readFile(record, "utf8"), /^\\d+ 123456\\n$/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("failed process identity capture retains a provisional record", async () => {
  const { spawnSync } = await import("node:child_process");
  const root = await mkdtemp(path.join(os.tmpdir(), "cloud-browser-identity-pending-"));
  const record = path.join(root, "chrome.pid");
  try {
    const helper = path.resolve("scripts/cloud-browser-process-identity.sh");
    const script = [
      `source "${helper}"`,
      "cloud_browser_process_starttime() { return 1; }",
      `cloud_browser_record_process_identity "$$" "$1" 2 0`
    ].join("\\n");
    const result = spawnSync("bash", ["-c", script, "test", record], { encoding: "utf8" });
    assert.notEqual(result.status, 0);
    assert.match(await readFile(record, "utf8"), /^\\d+ pending\\n$/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
