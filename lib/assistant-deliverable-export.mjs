export function extractGeneratedTextDeliverable(result) {
  if (!result || result.ok !== true || result.taskType !== "task_execution") return null;
  const execution = result.execution;
  if (!execution || execution.performed !== true || execution.outputKind !== "text_draft") return null;
  const producer = Array.isArray(result.stages)
    ? result.stages.find((stage) => stage?.id === "creative_production")
    : null;
  const output = producer?.output;
  if (!output || output.kind !== "text_draft" || typeof output.content !== "string" || !output.content.trim()) return null;
  return {
    content: output.content.trim(),
    model: typeof output.model === "string" ? output.model.slice(0, 100) : null,
    generatedAt: typeof output.generatedAt === "string" ? output.generatedAt : null,
    qualityReviewed: Array.isArray(result.stages) &&
      result.stages.some((stage) => stage?.id === "quality_review" && stage?.status === "task_quality_reviewed"),
    externallyDelivered: output.externallyDelivered === true,
    fileCreated: output.fileCreated === true
  };
}

export function safeDeliverableFileName(value) {
  const normalized = String(value || "task-deliverable")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return (normalized || "task-deliverable") + ".md";
}
