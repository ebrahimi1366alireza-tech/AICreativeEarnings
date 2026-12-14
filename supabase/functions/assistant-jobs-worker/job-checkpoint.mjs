const VERSION = 1;
const MAX_CHECKPOINT_BYTES = 24_000;
const MAX_JSON_DEPTH = 16;
const MAX_JSON_NODES = 2_000;
const MAX_STRING_LENGTH = 4_000;
const MAX_ARRAY_LENGTH = 200;
const MAX_OBJECT_KEYS = 100;
const ALLOWED_STAGES = new Set([
  "opportunity_triage",
  "creative_production",
  "quality_review",
  "delivery_preparation",
  "earnings_audit",
  "task_execution_prepare",
  "task_execution_review"
]);
const FORBIDDEN_KEY = /(password|passwd|secret|token|cookie|session|otp|one.?time.?code|authorization|credential|passport|biometric|face.?data|private.?key|seed.?phrase)/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function inspectSafeJson(value, path = "resumeData", state = { nodes: 0 }, depth = 0) {
  state.nodes++;
  if (state.nodes > MAX_JSON_NODES) throw new RangeError("Checkpoint contains too many values.");
  if (depth > MAX_JSON_DEPTH) throw new RangeError("Checkpoint nesting exceeds the safe depth.");
  if (value === null || typeof value === "boolean") return;
  if (typeof value === "string") {
    if (value.length > MAX_STRING_LENGTH) throw new RangeError(`String exceeds the safe limit at ${path}`);
    return;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError(`Non-finite number at ${path}`);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_LENGTH) throw new RangeError(`Array exceeds the safe limit at ${path}`);
    value.forEach((item, index) => inspectSafeJson(item, `${path}[${index}]`, state, depth + 1));
    return;
  }
  if (!isPlainObject(value)) throw new TypeError(`Unsupported value at ${path}`);
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) throw new RangeError(`Object has too many keys at ${path}`);
  for (const [key, child] of entries) {
    if (FORBIDDEN_KEY.test(key)) throw new TypeError(`Sensitive field is not checkpoint-safe: ${path}.${key}`);
    inspectSafeJson(child, `${path}.${key}`, state, depth + 1);
  }
}

function cloneJson(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(cloneJson);
  const copy = {};
  for (const [key, child] of Object.entries(value)) {
    Object.defineProperty(copy, key, {
      value: cloneJson(child),
      enumerable: true,
      configurable: false,
      writable: false
    });
  }
  return copy;
}

function stableStringify(value) {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (isPlainObject(value)) {
    return "{" + Object.keys(value).sort().map(key =>
      JSON.stringify(key) + ":" + stableStringify(value[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createAssistantCheckpoint(input = {}) {
  const { jobId, ownerId, checkpointKey, stage, completedStages = [], resumeData = {} } = input;
  if (!UUID.test(String(jobId || "")) || !UUID.test(String(ownerId || ""))) {
    throw new TypeError("A valid jobId and ownerId are required.");
  }
  if (typeof checkpointKey !== "string" || checkpointKey.length < 16 || checkpointKey.length > 128) {
    throw new TypeError("checkpointKey must be an opaque value between 16 and 128 characters.");
  }
  if (!ALLOWED_STAGES.has(stage)) throw new TypeError("Unsupported checkpoint stage.");
  if (!Array.isArray(completedStages) || completedStages.some((item) => !ALLOWED_STAGES.has(item)) ||
      new Set(completedStages).size !== completedStages.length || completedStages.includes(stage)) {
    throw new TypeError("completedStages must contain unique, valid stages before the current stage.");
  }
  const currentStageIndex = [...ALLOWED_STAGES].indexOf(stage);
  const completedStageIndexes = completedStages.map((item) => [...ALLOWED_STAGES].indexOf(item));
  if (completedStageIndexes.some((index, position) =>
    index >= currentStageIndex || (position > 0 && index <= completedStageIndexes[position - 1])
  )) {
    throw new TypeError("completedStages must be an ordered sequence before the current stage.");
  }
  inspectSafeJson(resumeData);
  const checkpoint = {
    version: VERSION,
    jobId,
    ownerId,
    checkpointKey,
    stage,
    completedStages: [...completedStages],
    resumeData: cloneJson(resumeData)
  };
  const bytes = new TextEncoder().encode(JSON.stringify(checkpoint)).length;
  if (bytes > MAX_CHECKPOINT_BYTES) throw new RangeError("Checkpoint exceeds the 24 KB storage limit.");
  return deepFreeze(checkpoint);
}

export function validateAssistantCheckpoint(checkpoint, expected = {}) {
  try {
    if (!isPlainObject(checkpoint) || checkpoint.version !== VERSION) return { ok: false, reason: "unsupported_version" };
    if (!UUID.test(String(checkpoint.jobId || "")) || !UUID.test(String(checkpoint.ownerId || ""))) return { ok: false, reason: "invalid_identity" };
    if (expected.jobId && checkpoint.jobId !== expected.jobId) return { ok: false, reason: "job_mismatch" };
    if (expected.ownerId && checkpoint.ownerId !== expected.ownerId) return { ok: false, reason: "owner_mismatch" };
    if (expected.checkpointKey && checkpoint.checkpointKey !== expected.checkpointKey) return { ok: false, reason: "checkpoint_mismatch" };
    const rebuilt = createAssistantCheckpoint(checkpoint);
    if (stableStringify(rebuilt) !== stableStringify(checkpoint)) return { ok: false, reason: "non_canonical_checkpoint" };
    return { ok: true, checkpoint: rebuilt };
  } catch {
    return { ok: false, reason: "invalid_checkpoint" };
  }
}

export const ASSISTANT_CHECKPOINT_VERSION = VERSION;
