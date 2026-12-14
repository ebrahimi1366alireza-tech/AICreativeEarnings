# Infrastructure follow-up — 2026-12-14

This note records a read-only CI and pull-request audit. It does not change production, Supabase, secrets, queue data, or the deployed APK.

## Five reviewed work items

| PR | Area | Current evidence | Decision |
|---|---|---|---|
| [#258](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/258) | Task artifact integrity and opt-in Gemini image executor | Open, not mergeable. Its description keeps image generation disabled by default and requires per-job external-processing consent plus separate media and budget approval. | Do not merge while GitHub reports a merge conflict. Rebase/update against current main, then rerun checks and review storage/consent paths. |
| [#247](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/247) | Job-bound human verification handoff contract | Closed and not merged. Its head checks show App quality, Android APK build, opportunity filters, and triage tests successful; live five-assistant quality test was skipped. | Treat as historical work, not an integrated feature. Recover only if its contract is still needed and revalidate against current main. |
| [#240](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/240) | Avoid repeated Gemini calls after 429/503 preflight | Open draft, not mergeable. App quality, APK build, and triage tests passed on its head commit. | Preserve draft status until conflict resolution and a review of the rate-limit short-circuit behavior. |
| [#234](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/234) | Safe internal automation vs human approval | App quality and opportunity triage checks passed. APK build job produced and uploaded the debug APK successfully, but the separate emulator smoke job failed because the Android guest could not reach the production host. PR is not mergeable. | Do not mislabel this as an APK compilation failure. Resolve branch conflict and keep remote-render validation separate from APK build success. |
| [#237](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/237) | Android emulator smoke diagnostics | App quality and triage checks passed; APK build/upload succeeded; emulator smoke failed. The job log shows the emulator process became unreachable (Connection refused) during teardown after screenshot capture failed. | Root cause is not established. Do not relax the screenshot/content assertion or report remote WebView rendering as passed. Investigate emulator process exit/OOM evidence and preserve diagnostic artifacts. |

## Confirmed Android CI distinction

The Android workflow has two materially different outcomes:

1. **APK build/upload:** succeeded in the inspected #234 and #237 runs.
2. **Emulator remote-render smoke:** failed in both inspected runs.

A successful APK build proves that the debug package was compiled and uploaded. It does not prove that the app's remote production WebView rendered on the hosted emulator. Conversely, an emulator networking or process failure does not prove the APK compilation failed.

## Integration gates

- Do not merge any PR above solely because its unit/app-quality checks passed; resolve the reported mergeability conflicts first.
- Do not enable Gemini image generation or change Supabase secrets as part of this audit.
- Do not treat skipped live-model tests as passing provider connectivity.
- Keep account, KYC, wallet, contract, delivery, and financial actions behind their existing human checkpoints.
- Opportunity discovery and income-task execution remain paused; this audit is limited to infrastructure, security, integration, and validation.

## Next engineering order

1. Rebase one narrowly scoped infrastructure PR at a time onto current main.
2. Rerun its full CI suite and inspect the exact failed job, not only the workflow conclusion.
3. For Android, capture emulator process state, cgroup OOM counters, logcat fatal traces, activity state, and the screenshot/content assertion result before changing pass criteria.
4. Run authenticated end-to-end Supabase login and cross-device workspace-sync validation in a real browser session; repository notes still identify this as outstanding.
5. Keep image/video/audio/browser executors and external-provider spend disabled until isolated tests and the corresponding per-job approvals are verified.

## Repository reconciliation — 2026-12-14

A second comparison against the current `main` branch found that several older PR branches had been superseded by later integrations already on `main`:

- [#258](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/258) closed as superseded. The current main branch already contains the image executor, explicit `store: false`, separate per-job media/budget approval gates, private asset persistence, and corresponding tests. The old branch had diverged and was not merged.
- [#234](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/234) closed as superseded. The automation policy and tests are already integrated on main in a later implementation.
- [#240](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/240) closed as superseded. Main contains the shared provider-preflight classifier and tests, replacing the older inline 429/503 check.
- [#237](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/237) remains open for review because it contains additional emulator host/OOM/crash diagnostics not yet present in the current main workflow. It must not be merged without reconciling its older smoke script with the newer main-branch no-network skip and advisory policy.

The main-branch image executor explicitly sends `store: false`, and its unit test asserts that request field. No live image-generation request was made, and the executor remains disabled unless separately configured in Supabase.
