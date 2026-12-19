import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { persistPrivateTaskArtifact } from "../supabase/functions/assistant-jobs-worker/task-artifact-storage.mjs";

const ownerId = "00000000-0000-4000-8000-000000000001";
const jobId = "00000000-0000-4000-8000-000000000002";
const leaseToken = "00000000-0000-4000-8000-000000000003";
const content = "# Private task output\n\nمتن آزمایشی";
const sha256 = createHash("sha256").update(content, "utf8").digest("hex");
const metadata = { mediaType: "text/markdown; charset=utf-8", sha256 };

function fakeAdmin({ job = { id: jobId, owner_id: ownerId, status: "running", lease_token: leaseToken }, jobSequence = null, jobError = null, uploadError = null, removeError = null } = {}) {
  const uploads = [];
  const removals = [];
  let jobRead = 0;
  const admin = {
    from(table) {
      assert.equal(table, "assistant_jobs");
      const filters = {};
      const query = {
        select() { return query; },
        eq(key, value) { filters[key] = value; return query; },
        async maybeSingle() {
          if (jobError) return { data: null, error: jobError };
          const current = Array.isArray(jobSequence)
            ? jobSequence[Math.min(jobRead++, jobSequence.length - 1)]
            : job;
          if (!current || current.id !== filters.id || current.owner_id !== filters.owner_id || current.lease_token !== filters.lease_token) return { data: null, error: null };
          return { data: current, error: null };
        }
      };
      return query;
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "assistant-task-artifacts");
        return {
          async upload(path, bytes, options) {
            uploads.push({ path, bytes: new Uint8Array(bytes), options });
            return { error: uploadError };
          },
          async remove(paths) {
            removals.push(paths);
            return { error: removeError };
          }
        };
      }
    }
  };
  return { admin, uploads, removals };
}

test("persists a verified text artifact under the exact owner/job/hash path", async () => {
  const { admin, uploads } = fakeAdmin();
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, {
    ok: true,
    bucket: "assistant-task-artifacts",
    path: `${ownerId}/${jobId}/${leaseToken}/${sha256}.md`,
    sha256
  });
  assert.equal(uploads.length, 1);
  assert.equal(new TextDecoder().decode(uploads[0].bytes), content);
  assert.deepEqual(uploads[0].options, { contentType: "text/markdown", upsert: true, cacheControl: "0" });
});

test("rejects a job not owned by the requesting user before storage upload", async () => {
  const { admin, uploads } = fakeAdmin({ job: { id: jobId, owner_id: "00000000-0000-4000-8000-000000000099" } });
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_owner_check_failed" });
  assert.equal(uploads.length, 0);
});

test("rejects stale or non-running job leases before storage upload", async () => {
  const stale = fakeAdmin({ job: { id: jobId, owner_id: ownerId, status: "running", lease_token: "00000000-0000-4000-8000-000000000099" } });
  const staleResult = await persistPrivateTaskArtifact({ admin: stale.admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(staleResult, { ok: false, reason: "task_artifact_owner_check_failed" });
  assert.equal(stale.uploads.length, 0);

  const paused = fakeAdmin({ job: { id: jobId, owner_id: ownerId, status: "paused_for_human", lease_token: leaseToken } });
  const pausedResult = await persistPrivateTaskArtifact({ admin: paused.admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(pausedResult, { ok: false, reason: "task_artifact_owner_check_failed" });
  assert.equal(paused.uploads.length, 0);
});

test("removes an uploaded artifact if the worker loses its lease during storage write", async () => {
  const stale = { id: jobId, owner_id: ownerId, status: "running", lease_token: "00000000-0000-4000-8000-000000000099" };
  const { admin, uploads, removals } = fakeAdmin({
    jobSequence: [
      { id: jobId, owner_id: ownerId, status: "running", lease_token: leaseToken },
      stale
    ]
  });
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_owner_check_failed" });
  assert.equal(uploads.length, 1);
  assert.deepEqual(removals, [[`${ownerId}/${jobId}/${leaseToken}/${sha256}.md`]]);
});

test("fails closed when stale artifact cleanup fails after lease loss", async () => {
  const stale = { id: jobId, owner_id: ownerId, status: "running", lease_token: "00000000-0000-4000-8000-000000000099" };
  const { admin, uploads, removals } = fakeAdmin({
    jobSequence: [
      { id: jobId, owner_id: ownerId, status: "running", lease_token: leaseToken },
      stale
    ],
    removeError: new Error("storage cleanup unavailable")
  });
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_stale_upload_cleanup_failed" });
  assert.equal(uploads.length, 1);
  assert.equal(removals.length, 1);
});

test("rejects a corrupted hash before storage upload", async () => {
  const { admin, uploads } = fakeAdmin();
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata: { ...metadata, sha256: "0".repeat(64) } });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_integrity_check_failed" });
  assert.equal(uploads.length, 0);
});

test("fails closed when storage upload fails", async () => {
  const { admin, uploads } = fakeAdmin({ uploadError: new Error("storage unavailable") });
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_storage_failed" });
  assert.equal(uploads.length, 1);
});

test("rejects malformed owner or job identifiers and oversized content", async () => {
  const { admin, uploads } = fakeAdmin();
  assert.equal((await persistPrivateTaskArtifact({ admin, ownerId: "not-a-uuid", jobId, leaseToken, content, metadata })).reason, "task_artifact_payload_invalid");
  assert.equal((await persistPrivateTaskArtifact({ admin, ownerId, jobId: "not-a-uuid", leaseToken, content, metadata })).reason, "task_artifact_payload_invalid");
  assert.equal((await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken: "not-a-uuid", content, metadata })).reason, "task_artifact_payload_invalid");
  assert.equal((await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content: "x".repeat(100_001), metadata })).reason, "task_artifact_payload_invalid");
  assert.equal(uploads.length, 0);
});


test("different worker leases use different private object paths for identical draft bytes", async () => {
  const nextLease = "00000000-0000-4000-8000-000000000004";
  const first = fakeAdmin();
  const second = fakeAdmin({ job: { id: jobId, owner_id: ownerId, status: "running", lease_token: nextLease } });
  const firstResult = await persistPrivateTaskArtifact({ admin: first.admin, ownerId, jobId, leaseToken, content, metadata });
  const secondResult = await persistPrivateTaskArtifact({ admin: second.admin, ownerId, jobId, leaseToken: nextLease, content, metadata });
  assert.equal(firstResult.ok, true);
  assert.equal(secondResult.ok, true);
  assert.notEqual(firstResult.path, secondResult.path);
  assert.equal(firstResult.path, `${ownerId}/${jobId}/${leaseToken}/${sha256}.md`);
  assert.equal(secondResult.path, `${ownerId}/${jobId}/${nextLease}/${sha256}.md`);
});

test("fails closed when the owner-scoped running-job lookup returns a database error", async () => {
  const { admin, uploads } = fakeAdmin({ jobError: new Error("database unavailable") });
  const result = await persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata });
  assert.deepEqual(result, { ok: false, reason: "task_artifact_owner_check_failed" });
  assert.equal(uploads.length, 0);
});

test("rejects unsupported media type, malformed digest, and missing content before database access", async () => {
  let databaseReads = 0;
  const admin = {
    from() {
      databaseReads++;
      throw new Error("database must not be reached for invalid payloads");
    },
    storage: { from() { throw new Error("storage must not be reached for invalid payloads"); } }
  };
  const wrongMediaType = await persistPrivateTaskArtifact({
    admin, ownerId, jobId, leaseToken, content,
    metadata: { ...metadata, mediaType: "text/plain" }
  });
  const malformedDigest = await persistPrivateTaskArtifact({
    admin, ownerId, jobId, leaseToken, content,
    metadata: { ...metadata, sha256: "not-a-sha256" }
  });
  const missingContent = await persistPrivateTaskArtifact({
    admin, ownerId, jobId, leaseToken, content: "  ", metadata
  });
  assert.deepEqual(wrongMediaType, { ok: false, reason: "task_artifact_payload_invalid" });
  assert.deepEqual(malformedDigest, { ok: false, reason: "task_artifact_payload_invalid" });
  assert.deepEqual(missingContent, { ok: false, reason: "task_artifact_payload_invalid" });
  assert.equal(databaseReads, 0);
});
