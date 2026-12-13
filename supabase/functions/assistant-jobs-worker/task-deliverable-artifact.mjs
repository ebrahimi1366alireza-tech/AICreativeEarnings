const MAX_DELIVERABLE_CHARS = 100_000;

function safeBaseName(value) {
  const normalized = String(value || "task-deliverable")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return normalized || "task-deliverable";
}

export async function buildTaskDeliverableArtifact({ title, capability, content, model } = {}) {
  if (typeof content !== "string" || !content.trim()) {
    return { ok: false, reason: "task_output_empty" };
  }
  const normalized = content.replace(/\\r\\n/g, "\\n").trim();
  if (normalized.length > MAX_DELIVERABLE_CHARS) {
    return { ok: false, reason: "task_output_exceeds_limit" };
  }
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  const generatedAt = new Date().toISOString();
  return {
    ok: true,
    content: normalized,
    metadata: {
      fileName: `${safeBaseName(title)}.md`,
      mediaType: "text/markdown; charset=utf-8",
      encoding: "utf-8",
      characterCount: normalized.length,
      byteSize: bytes.byteLength,
      sha256,
      capability: String(capability || "text"),
      model: String(model || "configured_model"),
      generatedAt,
      integrity: "sha256",
      humanReviewRequired: true,
      modelReviewIsNotHumanApproval: true,
      storedInProjectAssets: false,
      externallyDelivered: false
    }
  };
}
