const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function persistPrivateTaskArtifact({ admin, ownerId, jobId, leaseToken, content, metadata } = {}) {
  if (!admin || !UUID.test(String(ownerId || "")) || !UUID.test(String(jobId || "")) || !UUID.test(String(leaseToken || "")) ||
      typeof content !== "string" || !content.trim() || content.length > 100_000 ||
      metadata?.mediaType !== "text/markdown; charset=utf-8" ||
      typeof metadata?.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(metadata.sha256)) {
    return { ok: false, reason: "task_artifact_payload_invalid" };
  }

  const { data: job, error: jobError } = await admin.from("assistant_jobs")
    .select("id,owner_id,status,lease_token").eq("id", jobId).eq("owner_id", ownerId).eq("lease_token", leaseToken).maybeSingle();
  if (jobError || !job?.id || job.owner_id !== ownerId || job.status !== "running" || job.lease_token !== leaseToken) {
    return { ok: false, reason: "task_artifact_owner_check_failed" };
  }

  const bytes = new TextEncoder().encode(content);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const actualHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (actualHash !== metadata.sha256 || bytes.byteLength > 400_000) {
    return { ok: false, reason: "task_artifact_integrity_check_failed" };
  }

  const bucket = "assistant-task-artifacts";
  const path = ownerId + "/" + jobId + "/" + leaseToken + "/" + actualHash + ".md";
  const { error: uploadError } = await admin.storage.from(bucket).upload(path, bytes, {
    contentType: "text/markdown",
    upsert: true,
    cacheControl: "0"
  });
  if (uploadError) return { ok: false, reason: "task_artifact_storage_failed" };

  // Storage upload is not atomic with the database lease. Re-check the exact
  // owner/job/lease after the write and remove the object if this worker went stale.
  const { data: latestJob, error: latestJobError } = await admin.from("assistant_jobs")
    .select("id,owner_id,status,lease_token").eq("id", jobId).eq("owner_id", ownerId).eq("lease_token", leaseToken).maybeSingle();
  if (latestJobError || !latestJob?.id || latestJob.owner_id !== ownerId ||
      latestJob.status !== "running" || latestJob.lease_token !== leaseToken) {
    const { error: cleanupError } = await admin.storage.from(bucket).remove([path]);
    return {
      ok: false,
      reason: cleanupError ? "task_artifact_stale_upload_cleanup_failed" : "task_artifact_owner_check_failed"
    };
  }

  return { ok: true, bucket, path, sha256: actualHash };
}
