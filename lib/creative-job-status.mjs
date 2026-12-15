const TERMINAL_CREATIVE_JOB_STATUSES = new Set([
  "review_required",
  "failed",
  "paused_for_human"
]);

/** Terminal states must stop client polling even if private asset lookup fails. */
export function isTerminalCreativeJobStatus(status) {
  return typeof status === "string" && TERMINAL_CREATIVE_JOB_STATUSES.has(status);
}
