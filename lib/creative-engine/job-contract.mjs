import { randomUUID, createHash } from "node:crypto";
import { getCreativeCapability } from "./capabilities.mjs";

const JOB_STATES = Object.freeze(["queued", "running", "review_required", "failed", "cancelled"]);
const TRANSITIONS = Object.freeze({
  queued: new Set(["running", "cancelled", "failed"]),
  running: new Set(["review_required", "failed", "cancelled"]),
  review_required: new Set(["cancelled"]),
  failed: new Set(),
  cancelled: new Set()
});

function normalizeOwner(ownerId) {
  const value = String(ownerId || "").trim();
  return value && value.length <= 256 ? value : null;
}

function normalizeIdempotencyKey(value) {
  const key = String(value || "").trim();
  return key && key.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(key) ? key : null;
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function createCreativeJob(input = {}, options = {}) {
  const ownerId = normalizeOwner(input.ownerId);
  const capability = String(input.capability || "").trim();
  const definition = getCreativeCapability(capability);
  if (!ownerId) return { ok: false, reason: "job_owner_invalid" };
  if (!definition) return { ok: false, reason: "job_capability_unsupported" };
  if (!input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) {
    return { ok: false, reason: "job_payload_invalid" };
  }

  let payload;
  try {
    payload = structuredClone(input.payload);
  } catch {
    return { ok: false, reason: "job_payload_invalid" };
  }
  let serialized;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    return { ok: false, reason: "job_payload_invalid" };
  }
  if (typeof serialized !== "string") return { ok: false, reason: "job_payload_invalid" };
  const maxPayloadBytes = Number(options.maxPayloadBytes ?? 64 * 1024);
  if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 1 ||
      Buffer.byteLength(serialized, "utf8") > maxPayloadBytes) {
    return { ok: false, reason: "job_payload_too_large" };
  }

  const idempotencyKey = input.idempotencyKey == null ? null : normalizeIdempotencyKey(input.idempotencyKey);
  if (input.idempotencyKey != null && !idempotencyKey) return { ok: false, reason: "job_idempotency_key_invalid" };
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  return {
    ok: true,
    job: {
      jobId: randomUUID(),
      ownerId,
      capability: definition.id,
      state: "queued",
      payload,
      payloadDigest: digest(serialized),
      idempotencyKey,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      attempt: 0,
      result: null,
      error: null,
      humanReviewRequired: true
    }
  };
}

export function transitionCreativeJob(job, input = {}, options = {}) {
  if (!job || typeof job !== "object" || !JOB_STATES.includes(job.state)) {
    return { ok: false, reason: "job_invalid" };
  }
  const ownerId = normalizeOwner(input.ownerId);
  if (!ownerId || ownerId !== job.ownerId) return { ok: false, reason: "job_owner_mismatch" };
  const nextState = String(input.state || "").trim();
  if (!JOB_STATES.includes(nextState) || !TRANSITIONS[job.state].has(nextState)) {
    return { ok: false, reason: "job_transition_not_allowed" };
  }

  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const updated = {
    ...job,
    state: nextState,
    updatedAt: new Date(now).toISOString()
  };
  if (nextState === "running") updated.attempt = Math.max(0, Number(job.attempt) || 0) + 1;
  if (nextState === "review_required") {
    updated.result = input.result == null ? null : structuredClone(input.result);
    updated.error = null;
    updated.humanReviewRequired = true;
  }
  if (nextState === "failed") {
    updated.result = null;
    updated.error = String(input.errorCode || "creative_job_failed").slice(0, 96);
  }
  if (nextState === "cancelled") {
    updated.result = null;
    updated.error = null;
  }
  return { ok: true, job: updated };
}

export function getCreativeJobPublicView(job, ownerId) {
  const owner = normalizeOwner(ownerId);
  if (!job || !owner || owner !== job.ownerId) return { ok: false, reason: "job_not_found" };
  const { payload, payloadDigest, ...safeJob } = job;
  return { ok: true, job: { ...safeJob } };
}
