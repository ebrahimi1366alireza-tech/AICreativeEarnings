export function isDuplicateAssistantJob(existing, incoming) {
  if (!existing || !incoming) return false;
  if (!["queued", "running", "review_required", "paused_for_human"].includes(existing.status)) return false;
  const existingPayload = existing.payload || {};
  if (incoming.taskType === "opportunity" && existingPayload.taskType === "opportunity") {
    const incomingUrl = typeof incoming.sourceUrl === "string" ? incoming.sourceUrl.trim() : "";
    const existingUrl = typeof existingPayload.sourceUrl === "string" ? existingPayload.sourceUrl.trim() : "";
    if (incomingUrl && existingUrl && incomingUrl === existingUrl) return true;
  }
  const stable = (value) => {
    const { id: _ignoredId, ...rest } = value || {};
    const normalized = { ...rest, allowExternalProcessing: rest.allowExternalProcessing === true };
    return JSON.stringify(Object.fromEntries(Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b))));
  };
  return stable(existingPayload) === stable(incoming);
}
