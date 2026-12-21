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


## Follow-up CI, Android, and production verification

Verified against commit `629634aa9fbe71fe88e84e7ab1171a85d164ec2e`:

- App quality workflow completed successfully. Its Node test output reports 634 passing tests and 0 failures; TypeScript, production build, Playwright Chromium installation, and browser end-to-end tests all completed successfully.
- Opportunity triage workflow completed successfully. This is test coverage only; the production discovery pause remains in place.
- The APK workflow completed successfully and produced `ai-creative-earnings-android-debug`. The merged APK was checked with Android `aapt`: package `com.aicreativeearnings.app` and `android.permission.INTERNET` are present.
- The APK artifact was downloaded and extracted for inspection. APK size: 5,851,052 bytes. SHA-256: `6b25591f2c19fb4cb3f9c418f05b7069f5eadab81e7dabbf12615cfa757eee5b`.
- The separate Android emulator workflow completed successfully. It installed and launched the APK on an Android 36 emulator, verified the production site response, confirmed the remote WebView page title, and captured rendered UI evidence. The smoke log explicitly reports: install, launch, and rendered remote WebView UI test passed.
- Vercel production deployment for this commit is `READY`. A direct fetch of the deployment homepage returned HTTP 200 and the Persian RTL application shell.
- The production homepage still explicitly shows opportunity discovery paused, zero recorded opportunities/orders/deliveries/income, production and quality infrastructure in progress, and remote push notification delivery not yet active when the app is fully closed. A successful page response is not proof of the authenticated task lifecycle.

## Remaining blockers after this verification

- The synthetic review → manual-delivery → earnings route integration tests are included in the passing app-quality test run. They use mocked Supabase responses and synthetic identities; they do not create production reviews, deliveries, or ledger entries.
- Production tables for reviews, manual deliveries, and earnings ledger exist, and the relevant migrations are applied. Their production row counts remain zero.
- The browser-task and software-QA capabilities still have no connected in-app browser executor. The worker's TinyFish adapter is Search/Fetch research only; it is not a browser-control adapter. Do not label browser tasks or website QA as executable until a separately authorized and tested executor is connected.
- The scheduled cloud-browser wake workflow completed, but its log says `snapshot-expires-before-free-quota-reset` and `currentSnapshotPreservedUntilReset=false`; it deferred resuming Chrome. Browser/CDP availability is therefore not verified by that scheduled run. No paid resume or quota upgrade was attempted.
- Supabase security advisors currently report: the `pg_net` extension is in the `public` schema; six social-OAuth `SECURITY DEFINER` RPCs are executable by authenticated users; and leaked-password protection is disabled. These are follow-up review items, not proof of an exploit. No security settings or RPC permissions were changed in this verification.

No production review, delivery, payment, opportunity discovery, paid provider generation, wallet transaction, or paid quota upgrade was performed.


## Live TinyFish browser smoke check

- A single read-only TinyFish Lite browser run opened the public production home page at `https://ai-creative-earnings.vercel.app/`.
- Run completed in 47 seconds across 5 agent steps.
- It confirmed the public Persian RTL home page loaded without a sign-in wall, blank page, visible loading state, or runtime error. It reported the page title, hero, and primary navigation.
- No account sign-in, form submission, registration, or data mutation was performed.
- Wallet balance was observed at USD 3.248 before the run and USD 3.17 after it. Auto-reload remains unconfigured. No top-up or subscription was made.
- This is a public-homepage browser smoke check only. It does not prove that browser automation is wired into the in-app task router, nor that authenticated task execution, external delivery, or payment is enabled.


## Superseding production browser-executor correction — 2026-12-21

This section supersedes the earlier statement above that the app had no connected browser executor. That statement was accurate for the earlier verification point but became stale after the guarded TinyFish browser adapter was deployed.

- Production `assistant-jobs-worker` is ACTIVE at version 81. Its deployed source imports and invokes `tinyfish-browser-adapter.mjs`; the repository main branch contains the same adapter and router integration.
- A production `browser_task` smoke job completed a six-step, read-only public-page inspection. It saved a 1,948-byte Markdown report to the private `assistant-task-artifacts` bucket. The stored artifact includes SHA-256 integrity metadata and remains human-review-only.
- That browser-only job had browser consent enabled, model-processing consent disabled, and zero external model calls. It did not sign in, submit forms, pay, upload, or deliver anything externally.
- The browser capability is therefore connected for guarded public-page inspection. It does **not** provide interactive user takeover/resume, CAPTCHA handling, or unrestricted browser automation. Issue #316 remains blocked on a provider-supported secure same-session handoff. The separate `software_qa` capability remains unavailable.
- Current read-only production queue snapshot: 417 jobs total; 413 `review_required`, 4 `failed`, and no queued/running jobs. Three jobs are `task_execution`: one five-assistant text draft, one consent-blocked task, and one completed browser-inspection report. All three remain `review_required`.
- Current production row counts remain zero for `assistant_deliverable_reviews`, `assistant_manual_deliveries`, `assistant_earnings_ledger`, `production_orders`, `earnings`, and `assets`. Thus the authenticated human-review → manual-delivery → earnings lifecycle is still not proven end to end.
- The active worker cron remains `*/15 * * * *`. Opportunity discovery remains paused. No opportunity, paid task, human review, delivery, ledger entry, payment, or wallet top-up was initiated during this verification.

## Post-merge navigation, CI, and Android verification — 2026-12-21

Verified after merge of PR #375, commit `c4ed9366d2020fce26452c48046aad0ca8d4cc57`:

- PR #375 (`Fix Smart Assistants navigation target`) is merged into `main`. The assistant navigation now targets the actual owner-only assistant section with id `assistants`, and scrolls after React commits the selected tab. Desktop and mobile selection share this state-driven behavior.
- GitHub Actions app-quality checks passed, including unit and assistant-pipeline tests, TypeScript, production build, Playwright Chromium installation, and browser E2E. The uploaded JUnit report contains 29 tests, 0 failures, 0 skipped, and 0 errors. The assistant navigation, batch consent, owner-only visibility, stored artifact history, and mobile navigation tests all passed.
- Opportunity-triage tests passed. This does not resume discovery; the opportunity workflow remains paused.
- Android debug APK build passed. The merged APK permission/package verification and artifact upload steps both passed. Artifact ZIP: `ai-creative-earnings-android-debug`, 5,288,979 bytes, available until 2027-01-04. It contains `app-debug.apk` (5,851,052 bytes; SHA-256 `933e557348304cff776bb043327b8da75126f562afa7cda23cfc05b4c3721174`). This is an installable debug APK, not a signed production release.
- Vercel production deployment for this exact commit is `READY` at `dpl_J9SHzSbuEYVyAVXH2HaSYT8RUVe6`. A live fetch of the public production URL returned the Persian RTL application shell. Production runtime error-log query for the deployment returned no error/fatal records in the inspected 45-minute window.
- Latest read-only production queue snapshot remains 417 jobs: 413 `review_required`, 4 `failed`, no queued/running jobs, and 3 `task_execution` jobs. Exactly one task-execution record reports `five_assistants_completed`; it is the synthetic text-draft run described above. Reviews, manual deliveries, and earnings-ledger tables each remain at 0 rows.
- The APK and Playwright artifacts were produced by CI only. No production job was created, no external model generation or paid media generation was initiated, and no delivery, payout, or wallet top-up occurred.

The navigation fix is therefore deployed and tested. The full authenticated execution → human QC → manual delivery → earnings reconciliation lifecycle remains unproven in production and must not be represented as complete.
