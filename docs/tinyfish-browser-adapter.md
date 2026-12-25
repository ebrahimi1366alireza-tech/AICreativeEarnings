# TinyFish browser adapter: guarded integration

## Scope

`tinyfish-browser-adapter.mjs` implements a deliberately guarded server-side adapter for TinyAgent's documented SSE browser automation endpoint:

- `POST https://agent.tinyfish.ai/v1/automation/run-sse`
- Authentication: `X-API-Key`
- Browser profile: `lite`
- `agent_config` is omitted entirely because TinyFish documents it as beta-gated; non-beta accounts can receive HTTP 403 when it is supplied.
- The application enforces a 75-second client deadline. If the SSE stream ends or times out after a run ID is received but before `COMPLETE`, the adapter makes a best-effort call to TinyFish's run-cancel endpoint.
- Saved TinyFish profiles can be used only when the server-side profile-reuse flag is enabled and the owner separately approves profile use for that job. Vault credentials remain disabled.

The adapter is wired into the `browser_task` route in the assistant worker source on this branch; the currently deployed Supabase Edge Function remains on its previous version until this change is approved and deployed. The app exposes this task type with separate, per-job browser approvals. The browser path does not require or grant model-processing consent; Gemini/model calls remain disabled unless their own consent is separately granted.

## Required deployment configuration

Set `TINYFISH_API_KEY`, `TINYFISH_ENABLED=true`, and `TINYFISH_HOBBY_FREE_TIER_CONFIRMED=true` as server-side Supabase Edge Function secrets for `assistant-jobs-worker`; do not place the API key in client-side or public Vercel variables. Saved-session reuse is optional: set `TINYFISH_PROFILE_REUSE_ENABLED=true` only after confirming the API key belongs to the TinyFish account that owns the intended TinyProfile. Optionally set `TINYFISH_PROFILE_ID` to a valid `prof_...` ID; when omitted, TinyFish uses that API key owner's default profile. Never copy a profile ID from a different TinyFish account or organization key. The final flag confirms the intended Hobby-tier setup, not free TinyAgent usage. TinyFish Browser/Agent is metered on Hobby. The app therefore requires a separate `TINYFISH_BROWSER_PAID_USAGE_APPROVED=true` server flag before the browser adapter can run; leave it unset under the user's free-only policy. Per-job browser, metered-usage, and budget approvals remain additional gates. The browser adapter otherwise stays blocked with `free_tier_unavailable`, while the separate TinySearch/TinyFetch research adapter remains usable within its free quota. Provider readiness does not authorize a run. Every job separately requires the owner to approve read-only browser use, metered TinyFish usage, and its budget in the app. TinyAgent runs are billed to the wallet from the first request even on the Hobby plan; the Hobby daily free allowance applies to TinySearch and TinyFetch, not TinyAgent. Every browser job therefore requires separate browser-use, metered-usage, and budget approval.
The integration does not send a provider-side per-run dollar cap. The app's budget approval is an explicit consent gate, not a hard billing limit. The 75-second client deadline and best-effort cancellation reduce runaway risk but cannot guarantee a maximum charge; the provider wallet balance is the effective ceiling unless the provider adds a hard per-run budget control. The app does not inspect or change TinyFish auto-reload settings; verify that auto-reload is disabled before a live run.

To configure the secrets after the code change is approved:

1. Open the Supabase project dashboard for `hkbyijbvkymwnsgyoqmm`.
2. Go to **Project Settings → Edge Functions → Secrets**.
3. Add `TINYFISH_API_KEY` with the personal TinyFish API key, `TINYFISH_ENABLED` with `true`, and `TINYFISH_HOBBY_FREE_TIER_CONFIRMED` with `true`.
4. Redeploy `assistant-jobs-worker` from the approved source. Do not add the API key to a `NEXT_PUBLIC_*` variable or expose it in Vercel client settings.
5. Run TinySearch/TinyFetch diagnostics first, using the Hobby free daily allowance when it is still available. A live TinyAgent browser test requires a separate explicit approval because it is wallet-billed.

## Required per-job approval

Every invocation requires all of:

- `allowExternalProcessing=true`
- `browserAutomationApproved=true`
- `meteredBrowserUsageApproved=true`
- `budgetApproved=true`
- `readOnly=true`

Saved-session reuse has a separate opt-in: the user must also set `browserProfileUseApproved=true` for that job, and the server must have `TINYFISH_PROFILE_REUSE_ENABLED=true`. Without both, the request explicitly uses a fresh anonymous browser context. A saved profile can expose authenticated/private page content to TinyFish, so the checkbox defaults off. Vault credentials are never enabled.

No approval is inferred from saved assistant consent or another job.

## Live preview and security

The SSE stream can emit a `STREAMING_URL` event. The adapter requires a preceding `STARTED` event. Both `STREAMING_URL` and `COMPLETE` must carry that exact `run_id`; a missing or mismatched ID is rejected. Other events with a supplied run ID are also rejected if it differs from the active run. The worker stores that URL only in the active job's private checkpoint, with a short expiry. Before release, the owner API validates the complete checkpoint envelope against the database-stored checkpoint key, job ID, and owner ID. The authenticated owner-only job-history endpoint returns it only while the same job is running and the original browser, metered-usage, and budget approvals are present.

The app embeds the live preview in the active job card as a **view-only iframe**; pointer and keyboard interaction are disabled until safe same-run pause/resume is implemented. If the owner separately approves a saved TinyProfile for a job, the run may inspect authenticated pages accessible through that profile, but only in read-only mode. The preview URL is excluded from browser local storage and is not included in the final job result. The adapter accepts only HTTPS preview hosts documented by TinyFish (`stream.agent.tinyfish.ai` or TinyFish's regional `tf-*.{region}-tinyfish.unikraft.app` host family), without custom ports. The URL is a bearer secret: TinyFish explicitly warns that anyone holding it can control the browser session, so it must not be logged, copied into issue text, or exposed to other users.

The preview expires when the run ends. This provides a live view during an active TinyAgent run; it does **not** establish a formal pause/resume protocol. Same-run handoff where the agent stops, waits for the user, and resumes after the user action remains unverified and must not be advertised as complete.

Official provider references:
- [SSE browser automation](https://docs.tinyfish.ai/api-reference/automation/run-browser-automation-with-sse-streaming)
- [Live Browser Preview](https://docs.tinyfish.ai/live-preview)
- [TinyProfiles: persistent browser sessions](https://docs.tinyfish.ai/key-concepts/tinyprofile)

## Safety behavior

The adapter accepts HTTPS target URLs only, rejects embedded credentials and credential-like query parameters, redacts common email, phone, wallet-address and secret patterns from browser goals, blocks common sign-in, registration, identity, submission, publishing, messaging, payment, wallet and reward actions, and never enables TinyFish profiles unless the owner explicitly approves saved-profile use for that job and the server-side profile-reuse flag is enabled; Vault credentials are always disabled. HTTP 402 is surfaced as a wallet-payment-required result and is never retried or topped up automatically.

This is a first-pass guard, not a substitute for human review. It is not suitable for applications, paid task submission, account creation, KYC, CAPTCHA, checkout, wallet operations or other external side effects.

## Verification

Run:

```bash
node --test tests/tinyfish-browser-adapter.test.mjs
node --test tests/task-execution-integration.test.mjs
```

Tests use mocked fetch implementations. They do not contact TinyFish or spend wallet balance. The live browser route remains blocked until the deployment-level flags and the three per-job approvals are present.
