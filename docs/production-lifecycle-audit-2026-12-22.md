# Production lifecycle audit — 2026-12-22

Read-only verification against the production Supabase project on 2026-12-22. This document supersedes older snapshots where they disagree; it does not authorize a production data mutation or external task execution.

## Verified production infrastructure

- Supabase project is active and healthy (Postgres 17).
- Applied migration history includes `20261219223205_private_assistant_task_artifacts` and `20261220234316_owner_only_assistant_job_queue`.
- Storage bucket `assistant-task-artifacts` exists, is private, has a 409,600-byte object limit, and allows only `text/markdown`.
- Storage read policy is authenticated and scoped to the signed-in owner and the matching assistant job.
- Deployed `assistant-jobs-worker` is ACTIVE at version 81. Its deployed source includes `task-artifact-storage.mjs` and the private text-artifact persistence integration.
- The worker cron remains scheduled every 15 minutes with `action=process_only`; opportunity discovery is not part of this scheduled action.
- The `push-notification` Edge Function is ACTIVE at version 8 and requires a valid user session. The production `push_devices` table currently contains 0 rows, so there is no registered device to receive remote push notifications. The FCM service-account secret value was not inspected; configuration status is therefore not asserted.

## Current queue and lifecycle counts

Read-only counts at audit time:

| Item | Count |
|---|---:|
| Assistant jobs total | 417 |
| `review_required` jobs | 413 |
| `review_required` jobs missing `completed_at` | 8 |
| `failed` jobs | 4 |
| `failed` jobs missing `completed_at` | 3 |
| `queued` / `running` jobs | 0 |
| Deliverable review rows | 0 |
| Manual delivery rows | 0 |
| Assistant earnings ledger rows | 0 |
| Registered push devices | 0 |
| Objects in private assistant artifact bucket | 2 |

The two private bucket objects were counted without exposing object paths. A separate asset-table count returned zero, so the objects must not be treated as proof of a fully reconciled, user-visible deliverable. No review decision, manual delivery, or earnings record was found.

### Incomplete historical rows: read-only classification

The 11 incomplete rows are not ordinary queued tasks and must not be retried blindly:

| Status | Payload task type | Rows | Creation window (UTC) |
|---|---|---:|---|
| `review_required` | `client_opportunity` | 5 | Dec 11, 02:34–02:48 |
| `review_required` | `platform_review` | 3 | Dec 7–11 |
| `failed` | `opportunity` | 3 | Dec 8, 07:22–15:00 |

All 3 incomplete `failed` opportunity rows share the error: “Stopped before processing: outside AI Creative Earnings scope (licensed engineering or general software/platform development).” They were deliberately stopped as out-of-scope work, not transient infrastructure failures. The 8 incomplete `review_required` rows have no stored error or checkpoint stage. This does not establish that any row is safe to resume. Inspect each row's payload and result before considering a recovery action. No rows were changed during this audit.

## Release gates still open

1. **Reconcile the 8 incomplete review-required jobs individually.** Do not bulk-reset, retry, or mutate historical rows. Determine from each job's payload and result whether it is recoverable, intentionally held, or stale. Keep the 3 explicitly out-of-scope failed rows closed.
2. **Run a controlled owner-authenticated lifecycle test** using a synthetic in-app task with the correct per-job consent. Verify creation, private artifact association, authenticated download, SHA-256 integrity, owner isolation, and the human review gate. Do not create a real paid task.
3. **Verify human review and manual delivery end to end.** A job must not be marked delivered without an explicit owner review decision and user-confirmed manual delivery. Keep the earnings ledger user-attested; never represent it as independent payment verification.
4. **Verify remote push registration on an actual Android install.** The function is deployed, but there are no registered push devices. Test token registration, permission denial, token refresh/revocation, and delivery only after a real device is registered. Do not claim remote notifications work while the device count is zero.
5. **Keep opportunity discovery and acceptance paused** until the complete task-execution, QC, delivery, and payment-recording package passes the controlled lifecycle test.

## Safety boundaries observed

- No production rows, policies, migrations, secrets, or schedules were changed during this audit.
- No historical jobs were retried or reset.
- No external opportunity was searched, accepted, or submitted.
- No browser automation, account registration, external delivery, or payment action was performed.
- No paid service, wallet top-up, subscription, or upgrade was initiated.

## Evidence scope

Evidence was obtained from the live Supabase project: project status, applied migration history, Edge Function inventory and deployed worker file list, storage bucket metadata, RLS policy definitions, read-only queue counts, incomplete-row classification, push-device count, and cron schedule. Counts are a point-in-time snapshot and may change after this audit.
