# Live assistant pipeline verification — 2026-12-21

This note records a read-only production snapshot. It supersedes older queue, migration, and worker-version counts in earlier dated sections of `PROJECT_STATUS.md`; those entries remain historical.

## Production infrastructure

- Supabase project status: `ACTIVE_HEALTHY`, PostgreSQL 17.
- Applied migration history reaches `20261220234316_owner_only_assistant_job_queue`.
- Edge Function `assistant-jobs-worker`: `ACTIVE`, deployed version `76`.
- Active `pg_cron` schedule: `*/15 * * * *` (every 15 minutes).
- In the queried 24-hour log window, the worker had 102 HTTP 200 invocations; average execution time was approximately 4.7 seconds, maximum approximately 9.3 seconds. These are invocation-health signals, not proof that a task was claimed or completed.
- Opportunity discovery remains disabled in both the app (`OPPORTUNITY_WORKFLOW_PAUSED = true`) and worker (`OPPORTUNITY_DISCOVERY_ENABLED = false`).

## Live queue snapshot

Read-only aggregate query:

- 416 assistant jobs total.
- 0 queued, 0 running, 0 `paused_for_human`.
- 2 jobs have `taskType = task_execution`; both were created in the preceding 24 hours.
- One synthetic task-execution job reached `review_required` with `modelExecution.status = five_assistants_completed`. Its five stage statuses were:
  - `opportunity_triage: intake_validated`
  - `creative_production: draft_generated`
  - `quality_review: task_quality_reviewed`
  - `delivery_preparation: private_text_artifact_saved_not_delivered`
  - `earnings_audit: advisory_generated`
- That run records `execution.performed = true` and `externalActionsPerformed = false`. It proves a synthetic text-task draft traversed all five assistant stages and was stored privately; it does not prove human approval, customer delivery, or payment.
- The second synthetic task-execution job stopped at `consent_required`; its downstream stages did not run. Missing per-job external-processing consent correctly failed closed.
- The five persistent assistant consents are present. They do not replace separate per-job consent for external model processing.

## Private artifact and delivery boundaries

- Private Storage bucket `assistant-task-artifacts` exists, is not public, and allows Markdown only.
- One private artifact object exists (3,210 bytes).
- `assistant_deliverable_reviews`: 0 rows.
- `assistant_manual_deliveries`: 0 rows.
- `assistant_earnings_ledger`: 0 rows.
- No verified customer delivery or received income is recorded.

## Capability boundaries

- The worker's TinyFish research adapter is configured and ready. A read-only worker diagnostic returned HTTP 200 and confirmed `tinyFishResearchStatus = ready`, `tinyFishResearchConfigured = true`, and a live Search/Fetch connectivity test completed with 5 sources. The adapter requires `TINYFISH_API_KEY`, `TINYFISH_ENABLED=true`, and `TINYFISH_HOBBY_FREE_TIER_CONFIRMED=true`; only boolean readiness was inspected, never secret values.
- The text-model adapter is configured and authorized under the confirmed free-tier policy: `providerReady = true`, `modelUsageAuthorized = true`, `modelFreeTierConfirmed = true`, and `modelPaidUsageApproved = false`. A read-only model-catalog connectivity probe returned HTTP 200. It submitted no prompt and consumed no generation tokens.
- Image generation remains disabled (`AI_IMAGE_GENERATION_ENABLED = false`); Ergo remains disabled.
- Text, translation, research, survey, data-labeling, document, and coding tasks can produce text/Markdown drafts only when their provider, consent, rights, and private-storage gates pass.
- Video/audio tasks currently support text-only preproduction plans, not rendered media files.
- Image generation is a separate executor with separate per-job approval and usage authorization.
- Browser automation and software QA do not have connected task executors and must remain blocked rather than being represented as completed work.
- Human review, manual delivery, and earnings reconciliation remain separate. No automated external submission or payment verification is enabled.

## Verification scope

All database queries and browser inspection for this snapshot were read-only. No opportunity discovery, paid task, registration, external submission, delivery, payout, secret change, or production configuration change was initiated. A TinyFish Search/Fetch connectivity probe ran under the confirmed free-tier authorization. No paid model generation or media generation was initiated.
