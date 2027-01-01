import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat, mkdir, symlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { claimSessionOnboardingGrant, createSessionOnboardingGrant, revokeSessionOnboardingGrant } from "../browser-agent/session-onboarding-grants.mjs";

const ownerId = "39ff2a4a-5852-4a95-8313-984014098dd6";
async function fixture(run) {
  const root = await mkdtemp(path.join(os.tmpdir(), "browser-onboarding-"));
  try { return await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test("grant stores only a digest and binds owner/provider/account", async () => fixture(async storeDir => {
  const grant = await createSessionOnboardingGrant({ storeDir, ownerId, provider: "chrome", accountId: "instagram-main", now: 1000 });
  assert.match(grant.token, /^[A-Za-z0-9_-]{40,64}$/);
  assert.equal(grant.expiresAt, 301000);
  const names = await readdir(storeDir);
  assert.equal(names.length, 1);
  assert.equal(names[0], createHash("sha256").update(grant.token).digest("hex") + ".grant");
  assert.equal((await readFile(path.join(storeDir, names[0]), "utf8")).includes(grant.token), false);
  assert.deepEqual(await claimSessionOnboardingGrant({ storeDir, token: grant.token, now: 2000 }), { ok: true, ownerId, provider: "chrome", accountId: "instagram-main", expiresAt: 301000 });
  assert.equal((await stat(storeDir)).mode & 0o777, 0o700);
}));

test("grant is claimed only once under concurrent requests", async () => fixture(async storeDir => {
  const grant = await createSessionOnboardingGrant({ storeDir, ownerId, now: 1000 });
  const results = await Promise.all([claimSessionOnboardingGrant({ storeDir, token: grant.token, now: 2000 }), claimSessionOnboardingGrant({ storeDir, token: grant.token, now: 2000 })]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(results.filter(result => result.reason === "grant_already_claimed").length, 1);
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: grant.token, now: 2001 })).reason, "grant_already_claimed");
}));

test("expired, malformed and unknown grants fail closed", async () => fixture(async storeDir => {
  const grant = await createSessionOnboardingGrant({ storeDir, ownerId, now: 1000, ttlMs: 30000 });
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: grant.token, now: 31000 })).reason, "grant_expired");
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: "bad", now: 31000 })).reason, "grant_invalid");
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: "A".repeat(43), now: 31000 })).reason, "grant_not_found");
}));

test("creation rejects invalid owner, scope and excessive lifetime", async () => fixture(async storeDir => {
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir, ownerId: "not-an-owner" }), /owner_invalid/);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir, ownerId, accountId: "../escape" }), /account_invalid/);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir, ownerId, ttlMs: 3600000 }), /ttl_invalid/);
}));

test("grant claim and revocation reject a different expected owner", async () => fixture(async storeDir => {
  const grant = await createSessionOnboardingGrant({ storeDir, ownerId });
  const otherOwner = "39ff2a4a-5852-4a95-8313-984014098dd9";
  assert.deepEqual(await claimSessionOnboardingGrant({ storeDir, token: grant.token, expectedOwnerId: otherOwner }), { ok: false, reason: "grant_owner_mismatch" });
  assert.deepEqual(await revokeSessionOnboardingGrant({ storeDir, token: grant.token, expectedOwnerId: otherOwner }), { revoked: false, reason: "grant_owner_mismatch" });
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: grant.token, expectedOwnerId: ownerId })).ok, true);
}));

test("revocation removes a grant and makes its token unusable", async () => fixture(async storeDir => {
  const grant = await createSessionOnboardingGrant({ storeDir, ownerId });
  assert.deepEqual(await revokeSessionOnboardingGrant({ storeDir, token: grant.token }), { revoked: true });
  assert.equal((await claimSessionOnboardingGrant({ storeDir, token: grant.token })).reason, "grant_not_found");
  assert.deepEqual(await revokeSessionOnboardingGrant({ storeDir, token: grant.token }), { revoked: false });
}));

test("grant storage requires an explicit absolute non-root directory", async () => {
  await assert.rejects(() => createSessionOnboardingGrant({ ownerId }), /store_directory_invalid/);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir: "", ownerId }), /store_directory_invalid/);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir: "relative/path", ownerId }), /store_directory_invalid/);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir: path.parse(process.cwd()).root, ownerId }), /store_directory_invalid/);
});

test("grant storage refuses a symlinked root", async () => fixture(async storeDir => {
  const real = path.join(storeDir, "real");
  const link = path.join(storeDir, "linked");
  await mkdir(real);
  await symlink(real, link);
  await assert.rejects(() => createSessionOnboardingGrant({ storeDir: link, ownerId }), /unsafe_directory/);
}));
