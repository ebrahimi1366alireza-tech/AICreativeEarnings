# Runtime audit — 2026-12-13

This audit records read-only production checks and the GitHub Actions results for commit `fff85751ecc7be3e15543bbbdda99932c63b61b7`. It does not change production configuration, secrets, database schema, Edge Functions, or deployment state.

## Verified CI and Android delivery

- GitHub Actions `App quality checks`: **success**. Test mapping, shell/Codespaces checks, unit and assistant-pipeline tests, TypeScript, production build, and Playwright browser end-to-end tests all completed successfully.
- GitHub Actions `Opportunity triage tests`: **success**.
- GitHub Actions `Build Android APK`: **success**. The installable debug APK was uploaded as artifact `ai-creative-earnings-android-debug`.
- Android emulator smoke job: **success**. ADB reported `Success` for streamed installation; package `com.aicreativeearnings.app` launched and remained running with a process ID. A home-screen screenshot and logcat were saved as artifact `android-emulator-smoke-evidence`.
- APK size: 5,851,052 bytes. SHA-256: `2bc7d2cb6f02db0cca8565a6469487c4e7e05e7edaf5e9ffcfec0138ada0a7a9`.
- This is a **debug APK**, not a release-signed Play Store build. It is configured to load the production web app, so an internet connection is required.
- Both Android artifacts are retained by GitHub Actions for 14 days from 2026-12-13.

## Cloud browser recovery

- The main-branch `Wake persistent cloud browser` workflow completed with **success** after the PR 250 merge.
- The associated desktop smoke verification reported Chrome CDP healthy and the application HTTP 200.
- Recovery is automated through GitHub Actions; it is not a guarantee that every third-party login session or website remains authenticated indefinitely.

## Assistant worker and queue snapshot

Read-only inspection confirmed the Supabase project is `ACTIVE_HEALTHY`, and `assistant-jobs-worker` is ACTIVE at version 58.

- Queue snapshot: 409 jobs in `review_required`, 4 in `failed`, and no queued/running jobs at audit time.
- The four failed jobs were intentionally closed as outside the AI Creative Earnings scope (three general software/platform engineering jobs and one sales/outreach job), not because the worker crashed.
- All five persistent assistant consent rows were present and granted for the checked account. Persistent grants do not replace the separate per-job external-processing consent.
- The deployed worker supports `process_only`; scheduled invocations in this mode do not discover or enqueue new opportunities. This preserves the owner's pause on opportunity discovery and income-task execution.
- Historical stored model-review records include 235 `advisory_generated` stage outputs, 43 `model_error` outputs (42 HTTP 503 and 1 HTTP 429), and 2 provider timeouts. This proves prior inference attempts and successful advisory outputs, but does not establish current provider availability or make the model a verifier.
- The five stages remain deterministic workflow modules with optional LLM advisory reviews. They are not five independent autonomous agents. No registration, bidding, submission, wallet connection, payment, or external account action is performed by this audit.

## Supabase security and health findings

- Supabase Security/Performance/Health checks completed; the critical-severity security query returned **no critical findings**.
- Current warnings include leaked-password protection disabled (the project is on the Free plan), `pg_net` installed in the `public` schema, and six authenticated-executable `SECURITY DEFINER` social OAuth RPCs.
- The six OAuth RPCs were inspected read-only: all six require an authenticated user, are owner-scoped through `auth.uid()`, and grant no execution to `anon`. The OAuth readiness documentation records why authenticated execution is currently intentional for these owner-scoped RPCs. Do not revoke these grants without first changing and testing the server-side OAuth contract.
- No production schema, grants, secrets, Edge Function, or plan was changed during this audit.

## Remaining work and hard blockers

1. **Real authenticated cloud-workspace sync test remains open.** Existing Playwright tests cover local persistence and mock authenticated API responses; they do not prove a real Supabase login, cloud write/read, token refresh, or cross-device restore. A real authenticated session is required. No credentials were requested or handled during this audit.
2. **Provider OAuth onboarding remains external setup.** No provider is considered connected until its developer credentials, exact production callback, official consent, encrypted persistence, refresh, and disconnect have been tested with the owner's account.
3. **Release signing is not configured/verified.** The current artifact is an installable debug APK only.
4. **Supabase warnings need separate treatment.** Leaked-password protection is unavailable on the current Free plan; moving `pg_net` or changing OAuth RPC grants requires a reviewed migration and must not be applied directly to production without explicit approval.

## Scope preserved

- No new opportunity discovery, platform registration, income-task execution, or payout action was performed.
- No secrets, passwords, OTPs, personal identity documents, wallet keys, or provider tokens were read or exposed.
- No production deploy, Supabase mutation, Edge Function deployment, PR merge, or paid service activation was performed.
