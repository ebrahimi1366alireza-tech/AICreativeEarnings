# Task execution release gates — updated 2026-12-20

## Source and CI status

The repository contains the task-execution pipeline and private artifact storage implementation from PRs #297, #298, #300, and #301. The five assistant roles are exercised by synthetic tests. The current follow-up PR stack is:

- **PR #320** — owner-only assistant pipeline access, owner-bound queue/review/delivery/ledger policies, authenticated artifact download, and E2E coverage.
- **PR #322** — global/multilingual TinyFish research, with up to five country regions, deduplicated sources, and up to five fetched evidence pages. Uses free Hobby Search/Fetch only.
- **PR #323** — synchronize the deployed worker's strict model-cost/consent gate into GitHub source and retain exact-decimal earnings regression coverage.
- **PR #324** — fail-closed pause for opportunity discovery and opportunity-task routing at the public API, task API, UI, and background worker.

Latest code-changing PR #324 CI (commit `7b9fc45a7391cb623a85c0ead0095fed3a81a040`; the subsequent change only refreshed this document) passed:
- 611/611 Node unit and assistant-pipeline tests.
- 27/27 Playwright browser E2E tests.
- TypeScript, production build, opportunity-triage tests, opportunity-filter validation, and live five-assistant synthetic review.
- Android debug APK build and artifact upload (about 5.29 MB). This is a debug APK, not a signed production release.

These are branch/CI results, not proof that the current production Vercel app has received the pending PR changes.

## Current production state (read-only verification, 2026-12-20)

- Supabase project: `hkbyijbvkymwnsgyoqmm`.
- Production migration history now includes `20261219223205_private_assistant_task_artifacts`. The older statement that this migration was unapplied is obsolete.
- Storage bucket `assistant-task-artifacts` exists, is private, and has owner/job-scoped read access.
- A controlled synthetic worker job successfully persisted one Markdown artifact in that bucket. The object path and SHA-256 were verified.
- The synthetic job remains `review_required`. Its artifact metadata requires human review. No human approval, external delivery, or payment verification has been recorded; deliverable-review, manual-delivery, and earnings-ledger rows for that test remain zero.
- Supabase `assistant-jobs-worker` is ACTIVE at version 74. The quarter-hour worker cron is scheduled and recent executions succeeded.
- Current queue query shows no `queued`, `running`, or `paused_for_human` jobs. Historical `review_required` rows remain untouched.
- Opportunity discovery remains hard-disabled in the deployed worker. The app's opportunity section is also paused.
- The live worker has the stricter model-cost/unique-consent gate, while GitHub source is being reconciled in PR #323. The repository already contains exact-decimal earnings aggregation; the deployed worker still needs a separately approved deployment to receive that version.
- Vercel production has the owner allowlist variable for the private owner-only pages. The new `OPPORTUNITY_WORKFLOW_ENABLED` and `OPPORTUNITY_DISCOVERY_ENABLED` variables are not configured in Vercel, so the proposed API gates default closed.
- TinyFish Hobby Search/Fetch are free. Browser/Agent remain metered; no Browser/Agent execution, top-up, or auto-reload was used.

## Remaining release gates

1. Review and merge the dependent code stack: #320 → #322 → #324, plus #323 source/runtime reconciliation. Resolve shared `test-map.json` and worker-file conflicts before merging.
2. Apply the owner-only assistant queue/review/delivery/ledger migration from PR #320 only after explicit approval. The latest production migration history does not yet include `20261220000100_owner_only_assistant_job_queue`.
3. Deploy the reconciled worker source and app only after explicit approval. Do not deploy #320 or #322 by themselves; include the opportunity pause from #324.
4. Verify owner-only assistant panel/API access, artifact download, and cross-owner denial against the deployed routes.
5. Run a controlled synthetic owner-scoped task. Verify artifact path, SHA-256, authenticated download, review approval, and that manual delivery/earnings recording remain blocked until the owner takes the corresponding human action.
6. Keep external delivery and payment verification disabled until their separate authorization and verification paths are confirmed.
7. Only after the complete execution package is verified may the first real opportunity be selected. Until then, opportunity discovery, acceptance, registration, external delivery, and payment actions remain paused.

## Non-claims and safety boundaries

- No PR in the stack has been merged as part of this work.
- No Vercel deployment or Supabase Edge Function deployment was performed.
- No new production migration, queue mutation, cleanup, or historical-job reset was performed.
- The existing synthetic artifact is not a human-approved deliverable.
- No external delivery, publication, withdrawal, or payment was performed.
- No paid model tier, new paid TinyFish Browser/Agent usage, wallet top-up, or auto-reload was approved or initiated during this work.

Source readiness and CI success do not replace the remaining production release gates.

## Task-output semantics verified (2026-12-20)

- Text, translation, research, questionnaire design, data-labeling drafts, document text, and code drafts are returned as text artifacts. The capability catalog labels these as drafts; it does not claim a finished DOCX/PDF, executable code change, or structured dataset export.
- Survey work currently means designing a questionnaire and its analysis criteria. It does not complete or submit paid third-party survey responses, and assistants must not invent survey answers.
- Video and audio work currently produces a preproduction plan only. It does not generate a finished video or audio file.
- Actual transcription, graphic-design file generation, software QA execution, and browser/form execution remain disconnected and must stay unavailable rather than being presented as completed capabilities.
- A generated draft is still not an approved deliverable. Owner review, manual delivery confirmation, and user-attested earnings logging remain separate steps.
