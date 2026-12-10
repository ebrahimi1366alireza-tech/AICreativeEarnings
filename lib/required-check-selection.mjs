export function selectEffectiveCheckRun(checkRuns = []) {
  const ordered = [...checkRuns].sort((a, b) =>
    Date.parse(b.started_at || b.created_at || 0) - Date.parse(a.started_at || a.created_at || 0)
  );
  // GitHub concurrency can cancel a duplicate run after an equivalent run has
  // already passed. A cancelled/skipped duplicate is not a newer test failure.
  // Real failures and in-progress reruns still take precedence over older success.
  const actionable = ordered.filter((check) =>
    !(check.status === "completed" && ["cancelled", "skipped"].includes(check.conclusion))
  );
  return actionable[0] || ordered[0] || null;
}
