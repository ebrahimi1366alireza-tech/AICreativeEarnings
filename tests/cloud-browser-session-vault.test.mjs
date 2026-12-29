import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile, stat, chmod, truncate, symlink } from "node:fs/promises";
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


test("vault tar subprocesses never inherit the session encryption key", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-env-"));
  const previousPath = process.env.PATH;
  try {
    const bin = path.join(root, "bin");
    const profile = path.join(root, "profile");
    const restored = path.join(root, "restored");
    const vault = path.join(root, "account.enc");
    await mkdir(bin);
    await mkdir(profile);
    await writeFile(path.join(profile, "Preferences"), "synthetic");
    const fakeTar = path.join(bin, "tar");
    await writeFile(fakeTar, "#!/bin/sh\nif [ \"${CLOUD_BROWSER_SESSION_KEY+x}\" = x ]; then exit 91; fi\nif [ \"$1\" = \"-czf\" ]; then printf synthetic-archive; else cat >/dev/null; fi\n");
    await chmod(fakeTar, 0o700);
    process.env.PATH = bin + ":" + (previousPath || "/usr/bin:/bin");
    await encryptBrowserProfile({ profileDir: profile, vaultFile: vault, ownerId: "owner-1", provider: "chrome", accountId: "primary", env: { CLOUD_BROWSER_SESSION_KEY: key } });
    await restoreBrowserProfile({ vaultFile: vault, profileDir: restored, ownerId: "owner-1", provider: "chrome", accountId: "primary", env: { CLOUD_BROWSER_SESSION_KEY: key } });
    assert.equal((await stat(restored)).isDirectory(), true);
  } finally {
    process.env.PATH = previousPath;
    await rm(root, { recursive: true, force: true });
  }
});


test("vault restore rejects oversized and symlinked vault files before reading", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-vault-file-guard-"));
  try {
    const oversized = path.join(root, "oversized.enc");
    await writeFile(oversized, "x");
    await truncate(oversized, 256 * 1024 * 1024 + 8192);
    await assert.rejects(restoreBrowserProfile({ vaultFile: oversized, profileDir: path.join(root, "restored"), ownerId: "owner-1", provider: "chrome", accountId: "primary", env: { CLOUD_BROWSER_SESSION_KEY: key } }), /profile_archive_too_large/);

    const target = path.join(root, "target.enc");
    const link = path.join(root, "link.enc");
    await writeFile(target, "not-a-vault");
    await symlink(target, link);
    await assert.rejects(restoreBrowserProfile({ vaultFile: link, profileDir: path.join(root, "symlink-restore"), ownerId: "owner-1", provider: "chrome", accountId: "primary", env: { CLOUD_BROWSER_SESSION_KEY: key } }), /invalid_vault_file/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
