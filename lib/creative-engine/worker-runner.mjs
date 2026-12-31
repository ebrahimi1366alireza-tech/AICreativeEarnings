import { claimCreativeJob, heartbeatCreativeJob, finishCreativeJob } from "./job-queue.mjs";

function boundedResult(value, maxBytes = 32 * 1024) {
  let serialized;
  try { serialized = JSON.stringify(value); } catch { return null; }
  if (typeof serialized !== "string" || Buffer.byteLength(serialized, "utf8") > maxBytes) return null;
  try { return JSON.parse(serialized); } catch { return null; }
}
function safeErrorCode(error) {
  const value = String(error?.code || "creative_worker_execution_failed");
  return /^[a-zA-Z0-9._:-]{1,96}$/.test(value) ? value : "creative_worker_execution_failed";
}

export async function runCreativeWorkerOnce(input = {}, options = {}) {
  if (typeof input.execute !== "function") return { ok: false, reason: "creative_worker_executor_required" };
  const ownerId = String(input.ownerId || "").trim();
  if (!ownerId) return { ok: false, reason: "creative_worker_owner_required" };
  const workerId = String(input.workerId || "local-worker").slice(0, 128);
  const leaseMs = Number(options.leaseMs ?? 60_000);
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 1000 || leaseMs > 24 * 60 * 60 * 1000) {
    return { ok: false, reason: "creative_worker_lease_invalid" };
  }

  const claimed = await claimCreativeJob({ ownerId, workerId }, { ...options, leaseMs });
  if (!claimed.ok) return claimed;
  if (!claimed.job) return { ok: true, job: null };

  const job = claimed.job;
  let heartbeatBusy = false;
  const heartbeatEveryMs = Math.max(1000, Math.min(30_000, Math.floor(leaseMs / 3)));
  const heartbeat = setInterval(async () => {
    if (heartbeatBusy) return;
    heartbeatBusy = true;
    try { await heartbeatCreativeJob({ ownerId, jobId: job.jobId }, options); }
    finally { heartbeatBusy = false; }
  }, heartbeatEveryMs);
  heartbeat.unref?.();

  try {
    const output = await input.execute(job);
    const result = boundedResult(output);
    if (result === null) {
      const failed = await finishCreativeJob({
        ownerId, jobId: job.jobId, state: "failed", errorCode: "creative_worker_result_invalid"
      }, options);
      return { ok: false, reason: "creative_worker_result_invalid", job: failed.job || null };
    }
    const finished = await finishCreativeJob({
      ownerId, jobId: job.jobId, state: "review_required", result
    }, options);
    return finished.ok ? { ok: true, job: finished.job } : finished;
  } catch (error) {
    const failed = await finishCreativeJob({
      ownerId, jobId: job.jobId, state: "failed", errorCode: safeErrorCode(error)
    }, options);
    return { ok: false, reason: "creative_worker_execution_failed", job: failed.job || null };
  } finally {
    clearInterval(heartbeat);
  }
}
