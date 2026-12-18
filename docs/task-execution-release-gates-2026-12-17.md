# Task execution release gates — 2026-12-17

## Source changes merged

- PR #297: historical text task runs expose an authenticated Markdown download endpoint; the endpoint checks the artifact SHA-256 before returning it.
- PR #298: generated text drafts are persisted to a dedicated private Supabase Storage bucket. The worker checks job ownership and artifact integrity; the download route reads through the authenticated Storage endpoint and verifies the stored bytes again.
- PR #300: storage persistence is isolated in a testable helper. Regression tests cover owner mismatch, hash mismatch, malformed/oversized input, and upload failure.
- PR #301: artifact writes are bound to the active assistant job lease. The helper checks the exact owner/job/lease before upload, then re-checks the same lease after upload and removes the private object if the worker became stale during the write. A failed cleanup remains fail-closed and is surfaced for recovery.

All required GitHub checks for these changes passed, including TypeScript, unit/API tests, browser E2E, and Android debug APK build. The APK workflow is a CI artifact, not a signed production release.

## Production state (read-only verification)

- Supabase project: `hkbyijbvkymwnsgyoqmm`.
- Latest recorded production migration: `20261216203713` (`in_app_text_task_lifecycle`).
- The source migration `20261217000200_private_assistant_task_artifacts.sql` is not applied.
- A read-only query found no `assistant-task-artifacts` bucket and no corresponding Storage read policy.
- The deployed `assistant-jobs-worker` is version 68. Its deployed source does not include `task-artifact-storage.mjs` or the persistence callback.
- Opportunity discovery remains hard-disabled in the deployed worker (`OPPORTUNITY_DISCOVERY_ENABLED = false`).
- Exact SQL for production migrations `20261216203713`, `20261207064333`, and `20261208192139` was recovered read-only from `supabase_migrations.schema_migrations.statements` and restored under the matching source filenames on PR #308. The mislabeled quarter-hour duplicate was removed. The 17 other unmatched production statements are preserved in a non-executable `supabase/migration-recovery/` archive for review. These were GitHub source changes only; no production migration or history row was changed.\n- The remaining repository/production version differences still need per-version equivalence mapping. Do not apply migrations by timestamp alone or attempt an automatic reset/reconciliation.

## Activation sequence

1. Continue the per-version repository/production migration mapping. The missing source for `20261216203713` has been restored from its exact recorded SQL; preserve existing production data and policies, with no reset or destructive repair.
2. Review the resulting migration plan and obtain explicit approval before applying the private bucket migration.
3. After the bucket and RLS policy are confirmed in production, obtain explicit approval before deploying the updated worker.
4. Run a controlled owner-scoped test job with no external delivery. Verify the stored object path, pre-write and post-write lease checks, stale-upload cleanup, owner isolation, SHA-256, authenticated download, and rejection of cross-owner access.
5. Verify human review and manual delivery gates still block delivery until the owner approves.
6. Only after those checks pass may the task execution package be considered ready for a first real opportunity. Opportunity discovery and real task acceptance stay paused until then.

## Non-claims

- No production migration was applied.
- No Edge Function or Vercel deployment was made.
- No paid model call, external delivery, publication, withdrawal, or payment was performed.
- Source readiness and CI success do not prove that the production runtime has the new artifact-storage capability.


## Live scheduler and queue snapshot — 2026-12-19

- The production `assistant-jobs-worker` cron job is active on a 15-minute schedule.
- The last seven days show **609 successful cron invocations**; the latest observed run completed on 2026-12-18 at 21:30 UTC. This verifies scheduler ticks, not successful task execution.
- The live `assistant_jobs` queue contains 410 `review_required` rows (284 `opportunity`, 92 `platform_review`, 5 `client_opportunity`, 28 unknown-kind, and 1 `project_ops`) plus 4 failed opportunity rows. There are no queued or running jobs.
- No `task_execution` job rows were found. The existing review queue is not evidence that the five-stage in-app execution pipeline has run.
- Therefore the worker scheduler is healthy, but production text-task execution, private artifact round-trip, five-role review, human approval, delivery, and earnings logging remain **NOT VERIFIED**.
