import { validateAssistantCheckpoint } from "../supabase/functions/assistant-jobs-worker/job-checkpoint.mjs";

export function getTinyFishBrowserPreviewUrl(row, now = Date.now()) {
  if (row?.status !== "running" || row?.payload?.taskType !== "task_execution" || row?.payload?.contentType !== "browser_task" ||
      row?.payload?.browserAutomationApproved !== true || row?.payload?.meteredBrowserUsageApproved !== true || row?.payload?.budgetApproved !== true) return null;
  if (typeof row?.checkpoint_key !== "string" || row.checkpoint_key.length < 16) return null;
  const validation = validateAssistantCheckpoint(row?.checkpoint, {
    jobId: row?.id,
    ownerId: row?.owner_id,
    checkpointKey: row?.checkpoint_key
  });
  if (!validation.ok || validation.checkpoint.stage !== "task_execution_prepare") return null;
  const resume = validation.checkpoint.resumeData;
  if (typeof resume?.browserPreviewUrl !== "string" || typeof resume?.browserPreviewExpiresAt !== "string") return null;
  const expiresAt = Date.parse(resume.browserPreviewExpiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now || expiresAt > now + 120_000) return null;
  try {
    const url = new URL(resume.browserPreviewUrl);
    const host = url.hostname.toLowerCase();
    const allowedHost = host === "stream.agent.tinyfish.ai" ||
      /^tf-[a-z0-9-]+\.[a-z0-9-]+-tinyfish\.unikraft\.app$/.test(host);
    if (url.protocol !== "https:" || !allowedHost || url.username || url.password || url.port || url.href.length > 2_048) return null;
    return url.toString();
  } catch {
    return null;
  }
}
