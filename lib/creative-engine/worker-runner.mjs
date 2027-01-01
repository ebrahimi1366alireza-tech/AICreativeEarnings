import { claimCreativeJob, heartbeatCreativeJob, finishCreativeJob, recoverExpiredCreativeJobs } from "./job-queue.mjs";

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
  const controller = new AbortController();
  let heartbeatBusy = false;
  let heartbeatTask = Promise.resolve();
  let leaseLost = false;
  let heartbeatError = false;
  const heartbeatEveryMs = Math.max(1000, Math.min(30_000, Math.floor(leaseMs / 3)));
  const heartbeat = setInterval(() => {
    if (heartbeatBusy || leaseLost || heartbeatError) return;
    heartbeatBusy = true;
    heartbeatTask = (async () => {
      try {
        const renewed = await heartbeatCreativeJob({ ownerId, jobId: job.jobId, workerId }, options);
        if (!renewed.ok) {
          leaseLost = true;
          controller.abort(new Error("creative_worker_lease_lost"));
        }
      } catch {
        heartbeatError = true;
        controller.abort(new Error("creative_worker_heartbeat_failed"));
      } finally {
        heartbeatBusy = false;
      }
    })();
  }, heartbeatEveryMs);
  heartbeat.unref?.();

  const finish = (state, fields = {}) => finishCreativeJob({
    ownerId, jobId: job.jobId, workerId, state, ...fields
  }, options);

  const stopHeartbeat = async () => {
    clearInterval(heartbeat);
    await heartbeatTask;
  };

  try {
    const output = await input.execute(job, { signal: controller.signal });
    await stopHeartbeat();
    if (leaseLost || heartbeatError || controller.signal.aborted) {
      return { ok: false, reason: leaseLost ? "creative_worker_lease_lost" : "creative_worker_heartbeat_failed", job: null };
    }
    const result = boundedResult(output);
    if (result === null) {
      const failed = await finish("failed", { errorCode: "creative_worker_result_invalid" });
      return { ok: false, reason: "creative_worker_result_invalid", job: failed.job || null };
    }
    const finished = await finish("review_required", { result });
    return finished.ok ? { ok: true, job: finished.job } : finished;
  } catch (error) {
    await stopHeartbeat();
    if (leaseLost || heartbeatError) {
      return { ok: false, reason: leaseLost ? "creative_worker_lease_lost" : "creative_worker_heartbeat_failed", job: null };
    }
    const failed = await finish("failed", { errorCode: safeErrorCode(error) });
    return { ok: false, reason: "creative_worker_execution_failed", job: failed.job || null };
  } finally {
    clearInterval(heartbeat);
  }
}

function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal?.addEventListener("abort", finish, { once: true });
  });
}

export async function runCreativeWorkerLoop(input = {}, options = {}) {
  if (typeof input.execute !== "function") return { ok: false, reason: "creative_worker_executor_required" };
  const pollIntervalMs = Number(options.pollIntervalMs ?? 1500);
  const recoveryIntervalMs = Number(options.recoveryIntervalMs ?? 30_000);
  const maxJobs = options.maxJobs == null ? Infinity : Number(options.maxJobs);
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 250 || pollIntervalMs > 30_000 ||
      !Number.isSafeInteger(recoveryIntervalMs) || recoveryIntervalMs < 1000 || recoveryIntervalMs > 24 * 60 * 60 * 1000 ||
      !(maxJobs === Infinity || (Number.isSafeInteger(maxJobs) && maxJobs > 0 && maxJobs <= 100_000))) {
    return { ok: false, reason: "creative_worker_loop_config_invalid" };
  }
  let completed = 0, failed = 0, idlePolls = 0, lastRecoveryAt = 0;
  while (!input.signal?.aborted && completed + failed < maxJobs) {
    if (Date.now() - lastRecoveryAt >= recoveryIntervalMs) {
      const recovery = await recoverExpiredCreativeJobs({ ownerId: input.ownerId }, options);
      if (!recovery.ok) return { ok: false, reason: recovery.reason, completed, failed, idlePolls };
      lastRecoveryAt = Date.now();
    }
    const result = await runCreativeWorkerOnce(input, options);
    if (!result.ok) {
      failed += 1;
      if (result.reason === "creative_queue_claim_failed" || result.reason === "creative_queue_encryption_key_missing") {
        return { ok: false, reason: result.reason, completed, failed, idlePolls };
      }
      // Back off on transient storage/lock failures instead of spinning at full CPU.
      await delay(pollIntervalMs, input.signal);
    } else if (result.job) {
      if (result.job.state === "review_required") completed += 1;
      else failed += 1;
    } else {
      idlePolls += 1;
      await delay(pollIntervalMs, input.signal);
    }
  }
  return { ok: true, stopped: Boolean(input.signal?.aborted), completed, failed, idlePolls };
}
