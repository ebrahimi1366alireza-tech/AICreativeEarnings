import { createHash, randomUUID, createCipheriv, createDecipheriv } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, lstat, readdir, open, rename, unlink, rmdir } from "node:fs/promises";
import path from "node:path";
import { createCreativeJob, transitionCreativeJob } from "./job-contract.mjs";

const STATES = ["queued", "running", "review_required", "failed", "cancelled"];
const TERMINAL = new Set(["review_required", "failed", "cancelled"]);

function ownerKey(value) {
  const owner = String(value || "").trim();
  return owner && owner.length <= 256 ? createHash("sha256").update(owner).digest("hex") : null;
}
function rootPath(options) {
  const value = String(options.root || process.env.CREATIVE_JOB_QUEUE_ROOT || "").trim();
  return value ? path.resolve(value) : null;
}
function validId(value) {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
}
function idempotentJobId(ownerId, idempotencyKey) {
  const bytes = createHash("sha256").update(String(ownerId) + "\\0" + String(idempotencyKey)).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
}
function queueEncryptionKey(options = {}) {
  const raw = String(options.encryptionKey || process.env.CREATIVE_QUEUE_ENCRYPTION_KEY || "").trim();
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  try {
    const decoded = Buffer.from(raw, "base64");
    return decoded.length === 32 && decoded.toString("base64").replace(/=+$/, "") === raw.replace(/=+$/, "") ? decoded : null;
  } catch { return null; }
}
function encryptJobField(job, value, key, field) {
  if (!job || !key) throw new Error("queue_encryption_required");
  const iv = Buffer.from(randomUUID().replace(/-/g, "").slice(0, 24), "hex");
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(job.ownerId + ":" + job.jobId + ":" + field, "utf8"));
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    version: 1,
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("base64"),
    data: ciphertext.toString("base64")
  };
}
function decryptJobField(job, envelope, key, field) {
  if (!key || envelope?.version !== 1 || typeof envelope.iv !== "string" ||
      typeof envelope.tag !== "string" || typeof envelope.data !== "string") {
    throw new Error("queue_" + field + "_unavailable");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(envelope.iv, "hex"));
  decipher.setAAD(Buffer.from(job.ownerId + ":" + job.jobId + ":" + field, "utf8"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8"));
}
function sealJobRecord(job, key) {
  if (!job || !key) throw new Error("queue_encryption_required");
  const sealed = { ...job };
  if (Object.hasOwn(sealed, "payload")) {
    sealed.payloadEncrypted = encryptJobField(sealed, sealed.payload, key, "payload");
    delete sealed.payload;
  }
  if (Object.hasOwn(sealed, "result")) {
    if (sealed.result === null) {
      delete sealed.resultEncrypted;
    } else {
      sealed.resultEncrypted = encryptJobField(sealed, sealed.result, key, "result");
    }
    delete sealed.result;
  }
  return sealed;
}
function openJobPayload(job, key) {
  return { ...job, payload: decryptJobField(job, job?.payloadEncrypted, key, "payload") };
}
function openJobResult(job, key) {
  if (!job?.resultEncrypted) return job;
  return { ...job, result: decryptJobField(job, job.resultEncrypted, key, "result") };
}
function publicQueueJob(job, key) {
  const opened = openJobResult(job, key);
  const { payload, payloadEncrypted, payloadDigest, resultEncrypted, ...safeJob } = opened;
  return safeJob;
}
async function privateDir(dir, create = false) {
  if (create) await mkdir(dir, { recursive: true, mode: 0o700 });
  const info = await lstat(dir);
  if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077) !== 0) {
    throw new Error("unsafe_queue_directory");
  }
}
async function ownerDirectory(root, owner, create = false) {
  if (create) await mkdir(root, { recursive: true, mode: 0o700 });
  await privateDir(root);
  const dir = path.join(root, owner);
  if (create) await mkdir(dir, { recursive: true, mode: 0o700 });
  await privateDir(dir);
  for (const state of STATES) {
    const stateDir = path.join(dir, state);
    if (create) await mkdir(stateDir, { recursive: true, mode: 0o700 });
    await privateDir(stateDir);
  }
  return dir;
}
async function writeAtomic(file, value) {
  const temp = path.join(path.dirname(file), "." + path.basename(file) + "." + randomUUID() + ".tmp");
  const handle = await open(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW || 0), 0o600);
  try {
    await handle.writeFile(JSON.stringify(value), "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  try { await rename(temp, file); }
  catch (error) { await unlink(temp).catch(() => {}); throw error; }
}
async function readJob(file) {
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 2 || info.size > 256 * 1024) throw new Error("invalid_queue_record");
    return JSON.parse(await handle.readFile("utf8"));
  } finally { await handle.close(); }
}
async function acquireLock(dir, name, waitMs = 3000) {
  const lock = path.join(dir, name);
  const deadline = Date.now() + waitMs;
  while (true) {
    try {
      await mkdir(lock, { mode: 0o700 });
      return async () => rmdir(lock);
    } catch (error) {
      if (error?.code !== "EEXIST" || Date.now() >= deadline) throw new Error("creative_queue_busy");
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}
function safeOptions(options) {
  const maxPending = Number(options.maxPending ?? 1000);
  const leaseMs = Number(options.leaseMs ?? 60_000);
  if (!Number.isSafeInteger(maxPending) || maxPending < 1 || maxPending > 100_000 ||
      !Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 24 * 60 * 60 * 1000) return null;
  return { maxPending, leaseMs };
}
async function locateJob(dir, id) {
  for (const state of STATES) {
    const file = path.join(dir, state, id + ".json");
    try {
      const job = await readJob(file);
      return { file, state, job: { ...job, state } };
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  return null;
}

export async function enqueueCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), config = safeOptions(options), key = queueEncryptionKey(options);
  if (!root || !owner) return { ok: false, reason: "creative_queue_storage_or_owner_missing" };
  if (!config) return { ok: false, reason: "creative_queue_config_invalid" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  const created = createCreativeJob(input, options);
  if (!created.ok) return created;
  let dir;
  try {
    dir = await ownerDirectory(root, owner, true);
    if (created.job.idempotencyKey) {
      created.job.jobId = idempotentJobId(created.job.ownerId, created.job.idempotencyKey);
    }
    const release = await acquireLock(dir, ".enqueue-lock");
    try {
      const releaseJob = await acquireLock(dir, created.job.jobId + ".lock");
      try {
        if (created.job.idempotencyKey) {
          const existing = await locateJob(dir, created.job.jobId);
          if (existing) {
            if (existing.job.ownerId !== created.job.ownerId ||
                existing.job.idempotencyKey !== created.job.idempotencyKey ||
                existing.job.payloadDigest !== created.job.payloadDigest) {
              return { ok: false, reason: "creative_job_idempotency_conflict" };
            }
            const opened = openJobPayload(existing.job, key);
            delete opened.payloadEncrypted;
            return { ok: true, job: opened, deduplicated: true };
          }
        }
        const queuedDir = path.join(dir, "queued");
        const names = await readdir(queuedDir);
        if (names.filter((name) => name.endsWith(".json")).length >= config.maxPending) {
          return { ok: false, reason: "creative_queue_full" };
        }
        await writeAtomic(path.join(queuedDir, created.job.jobId + ".json"), sealJobRecord(created.job, key));
        return { ok: true, job: created.job, deduplicated: false };
      } finally { await releaseJob().catch(() => {}); }
    } finally { await release().catch(() => {}); }
  } catch {
    return { ok: false, reason: "creative_queue_unavailable" };
  }
}

export async function claimCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), config = safeOptions(options), key = queueEncryptionKey(options);
  if (!root || !owner) return { ok: false, reason: "creative_queue_storage_or_owner_missing" };
  if (!config) return { ok: false, reason: "creative_queue_config_invalid" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  try {
    const dir = await ownerDirectory(root, owner, true);
    const queuedDir = path.join(dir, "queued"), runningDir = path.join(dir, "running");
    const names = (await readdir(queuedDir)).filter((name) => /^[0-9a-f-]{36}\.json$/i.test(name)).sort();
    for (const name of names) {
      const source = path.join(queuedDir, name), target = path.join(runningDir, name);
      const release = await acquireLock(dir, name.slice(0, -5) + ".lock");
      try {
        try { await rename(source, target); }
        catch (error) { if (error?.code === "ENOENT" || error?.code === "EEXIST") continue; throw error; }
        const claimed = await readJob(target);
        const started = transitionCreativeJob({ ...claimed, state: "queued" }, { ownerId: input.ownerId, state: "running" });
        if (!started.ok) {
          await rename(target, source).catch(() => {});
          return started;
        }
        started.job.leaseUntil = new Date(Date.now() + config.leaseMs).toISOString();
        started.job.workerId = String(input.workerId || "local-worker").slice(0, 128);
        await writeAtomic(target, started.job);
        const opened = openJobPayload(started.job, key);
        delete opened.payloadEncrypted;
        return { ok: true, job: opened };
      } finally { await release().catch(() => {}); }
    }
    return { ok: true, job: null };
  } catch {
    return { ok: false, reason: "creative_queue_claim_failed" };
  }
}

export async function heartbeatCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), config = safeOptions(options), key = queueEncryptionKey(options);
  if (!root || !owner || !validId(input.jobId)) return { ok: false, reason: "creative_job_not_found" };
  if (!config) return { ok: false, reason: "creative_queue_config_invalid" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  try {
    const dir = await ownerDirectory(root, owner);
    const release = await acquireLock(dir, input.jobId + ".lock");
    try {
      const found = await locateJob(dir, input.jobId);
      if (!found || found.state !== "running" || found.job.ownerId !== String(input.ownerId) || (input.workerId != null && String(found.job.workerId || "") !== String(input.workerId))) return { ok: false, reason: "creative_worker_lease_lost" };
      const next = { ...found.job, leaseUntil: new Date(Date.now() + config.leaseMs).toISOString(), updatedAt: new Date().toISOString() };
      await writeAtomic(found.file, next);
      return { ok: true, job: publicQueueJob(next, key) };
    } finally { await release().catch(() => {}); }
  } catch { return { ok: false, reason: "creative_queue_heartbeat_failed" }; }
}

export async function recoverExpiredCreativeJobs(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), config = safeOptions(options);
  if (!root || !owner) return { ok: false, reason: "creative_queue_storage_or_owner_missing" };
  if (!config) return { ok: false, reason: "creative_queue_config_invalid" };
  try {
    const dir = await ownerDirectory(root, owner, true);
    const runningDir = path.join(dir, "running"), queuedDir = path.join(dir, "queued");
    const names = (await readdir(runningDir)).filter((name) => /^[0-9a-f-]{36}\.json$/i.test(name));
    let recovered = 0;
    for (const name of names) {
      const id = name.slice(0, -5), release = await acquireLock(dir, id + ".lock");
      try {
        const running = path.join(runningDir, name);
        let job;
        try { job = await readJob(running); } catch (error) { if (error?.code === "ENOENT") continue; throw error; }
        const expiry = Date.parse(job.leaseUntil || "");
        if (Number.isFinite(expiry) && expiry > Date.now()) continue;
        const queued = transitionCreativeJob({ ...job, state: "running" }, { ownerId: input.ownerId, state: "failed", errorCode: "worker_lease_expired" });
        if (!queued.ok) continue;
        queued.job.leaseUntil = null;
        queued.job.workerId = null;
        const target = path.join(dir, "failed", name);
        await rename(running, target);
        await writeAtomic(target, queued.job);
        recovered += 1;
      } finally { await release().catch(() => {}); }
    }
    return { ok: true, recovered };
  } catch { return { ok: false, reason: "creative_queue_recovery_failed" }; }
}

export async function getCreativeQueuedJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), key = queueEncryptionKey(options);
  if (!root || !owner || !validId(input.jobId)) return { ok: false, reason: "creative_job_not_found" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  try {
    const dir = await ownerDirectory(root, owner);
    const release = await acquireLock(dir, input.jobId + ".lock");
    try {
      const found = await locateJob(dir, input.jobId);
      if (!found || found.job.ownerId !== String(input.ownerId)) return { ok: false, reason: "creative_job_not_found" };
      return { ok: true, job: publicQueueJob(found.job, key) };
    } finally { await release().catch(() => {}); }
  } catch (error) {
    if (error?.code === "ENOENT") return { ok: false, reason: "creative_job_not_found" };
    if (error?.message === "creative_queue_busy") return { ok: false, reason: "creative_queue_busy" };
    return { ok: false, reason: "creative_queue_read_failed" };
  }
}

export async function listCreativeQueuedJobs(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), key = queueEncryptionKey(options);
  if (!root || !owner) return { ok: false, reason: "creative_queue_storage_or_owner_missing" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  try {
    const dir = await ownerDirectory(root, owner, true);
    const jobs = [];
    for (const state of STATES) {
      const folder = path.join(dir, state);
      const names = (await readdir(folder)).filter((name) => /^[0-9a-f-]{36}\.json$/i.test(name));
      for (const name of names) {
        const job = await readJob(path.join(folder, name));
        if (job.ownerId !== String(input.ownerId)) continue;
        jobs.push(publicQueueJob(job, key));
      }
    }
    jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const limit = Math.max(1, Math.min(200, Number(input.limit) || 50));
    return { ok: true, jobs: jobs.slice(0, limit), total: jobs.length };
  } catch { return { ok: false, reason: "creative_queue_listing_unavailable" }; }
}

export async function finishCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), key = queueEncryptionKey(options);
  if (!root || !owner || !validId(input.jobId)) return { ok: false, reason: "creative_job_not_found" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  const nextState = String(input.state || "");
  if (!TERMINAL.has(nextState)) return { ok: false, reason: "creative_job_terminal_state_invalid" };
  try {
    const dir = await ownerDirectory(root, owner);
    const release = await acquireLock(dir, input.jobId + ".lock");
    try {
      const found = await locateJob(dir, input.jobId);
      if (!found || found.job.ownerId !== String(input.ownerId)) return { ok: false, reason: "creative_job_not_found" };
      if (input.workerId != null && (found.state !== "running" || String(found.job.workerId || "") !== String(input.workerId))) return { ok: false, reason: "creative_worker_lease_lost" };
      const moved = transitionCreativeJob(found.job, { ownerId: input.ownerId, state: nextState, result: input.result, errorCode: input.errorCode });
      if (!moved.ok) return moved;
      moved.job.leaseUntil = null;
      moved.job.workerId = null;
      const target = path.join(dir, nextState, input.jobId + ".json");
      await rename(found.file, target);
      await writeAtomic(target, sealJobRecord(moved.job, key));
      return { ok: true, job: publicQueueJob(moved.job, key) };
    } finally { await release().catch(() => {}); }
  } catch { return { ok: false, reason: "creative_queue_finish_failed" }; }
}

export async function retryFailedCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), key = queueEncryptionKey(options);
  if (!root || !owner || !validId(input.jobId)) return { ok: false, reason: "creative_job_not_found" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  const maxAttempts = Number(options.maxAttempts ?? 3);
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    return { ok: false, reason: "creative_queue_retry_config_invalid" };
  }
  const retryable = new Set([
    "local_runtime_unavailable",
    "worker_lease_expired",
    "creative_worker_heartbeat_failed",
    "creative_worker_api_unreachable",
    "creative_worker_api_timeout"
  ]);
  try {
    const dir = await ownerDirectory(root, owner);
    const release = await acquireLock(dir, input.jobId + ".lock");
    try {
      const found = await locateJob(dir, input.jobId);
      if (!found || found.job.ownerId !== String(input.ownerId)) return { ok: false, reason: "creative_job_not_found" };
      if (found.state !== "failed") return { ok: false, reason: "creative_job_not_retryable_state" };
      if (!retryable.has(String(found.job.error || ""))) return { ok: false, reason: "creative_job_error_not_retryable" };
      if ((Number(found.job.attempt) || 0) >= maxAttempts) return { ok: false, reason: "creative_job_retry_limit_reached" };
      try { openJobPayload(found.job, key); }
      catch { return { ok: false, reason: "creative_job_payload_unavailable" }; }
      const queued = {
        ...found.job,
        state: "queued",
        error: null,
        result: null,
        leaseUntil: null,
        workerId: null,
        updatedAt: new Date().toISOString()
      };
      delete queued.resultEncrypted;
      const target = path.join(dir, "queued", input.jobId + ".json");
      await rename(found.file, target);
      await writeAtomic(target, queued);
      return { ok: true, job: publicQueueJob(queued, key), remainingAttempts: maxAttempts - (Number(queued.attempt) || 0) };
    } finally { await release().catch(() => {}); }
  } catch (error) {
    if (error?.code === "ENOENT") return { ok: false, reason: "creative_job_not_found" };
    if (error?.message === "creative_queue_busy") return { ok: false, reason: "creative_queue_busy" };
    return { ok: false, reason: "creative_queue_retry_failed" };
  }
}

export async function cancelCreativeJob(input = {}, options = {}) {
  const root = rootPath(options), owner = ownerKey(input.ownerId), key = queueEncryptionKey(options);
  if (!root || !owner || !validId(input.jobId)) return { ok: false, reason: "creative_job_not_found" };
  if (!key) return { ok: false, reason: "creative_queue_encryption_key_missing" };
  try {
    const dir = await ownerDirectory(root, owner);
    const release = await acquireLock(dir, input.jobId + ".lock");
    try {
      const found = await locateJob(dir, input.jobId);
      if (!found || found.job.ownerId !== String(input.ownerId)) {
        return { ok: false, reason: "creative_job_not_found" };
      }
      if (found.state === "cancelled") {
        return { ok: true, job: publicQueueJob(found.job, key), deduplicated: true };
      }
      if (found.state === "running") {
        return { ok: false, reason: "creative_job_already_running" };
      }
      const moved = transitionCreativeJob(found.job, {
        ownerId: input.ownerId,
        state: "cancelled"
      });
      if (!moved.ok) return moved;
      moved.job.leaseUntil = null;
      moved.job.workerId = null;
      delete moved.job.resultEncrypted;
      const target = path.join(dir, "cancelled", input.jobId + ".json");
      await rename(found.file, target);
      await writeAtomic(target, sealJobRecord(moved.job, key));
      return { ok: true, job: publicQueueJob(moved.job, key) };
    } finally {
      await release().catch(() => {});
    }
  } catch (error) {
    if (error?.code === "ENOENT") return { ok: false, reason: "creative_job_not_found" };
    if (error?.message === "creative_queue_busy") return { ok: false, reason: "creative_queue_busy" };
    return { ok: false, reason: "creative_job_cancel_failed" };
  }
}
