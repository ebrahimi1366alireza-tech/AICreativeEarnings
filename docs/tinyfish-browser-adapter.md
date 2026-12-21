# TinyFish browser adapter: guarded integration

## Scope

`tinyfish-browser-adapter.mjs` implements a deliberately guarded server-side adapter for TinyAgent's documented synchronous browser automation endpoint:

- `POST https://agent.tinyfish.ai/v1/automation/run`
- Authentication: `X-API-Key`
- Runtime: `lite`
- Maximum run duration: 60 seconds
- Saved profiles and vault credentials are always disabled.

The adapter is wired into the production `browser_task` route in the assistant worker. The app exposes this task type with separate, per-job browser approvals. The browser path does not require or grant model-processing consent; Gemini/model calls remain disabled unless their own consent is separately granted.

## Required deployment configuration

All three values must be configured before the adapter reports ready:

- `TINYFISH_API_KEY`
- `TINYFISH_BROWSER_ENABLED=true`
- `TINYFISH_BROWSER_USAGE_AUTHORIZED=true`

The usage-authorization flag must be set only after the owner has verified the account's current browser pricing and explicitly authorized its use. Browser runs may be metered and can incur charges.

## Required per-job approval

Every invocation requires all of:

- `allowExternalProcessing=true`
- `browserAutomationApproved=true`
- `meteredBrowserUsageApproved=true`
- `budgetApproved=true`
- `readOnly=true`

No approval is inferred from saved assistant consent or another job.

## Safety behavior

The adapter accepts HTTPS URLs only, rejects URLs containing embedded credentials, blocks common sign-in, registration, identity, submission, publishing, messaging, payment, wallet and reward actions, and never enables TinyFish profiles or vault credentials. HTTP 402 is surfaced as a wallet-payment-required result and is never retried or topped up automatically.

This is a first-pass guard, not a substitute for human review. It is not suitable for applications, paid task submission, account creation, KYC, CAPTCHA, checkout, wallet operations or other external side effects.

## Verification

Run:

```bash
node --test tests/tinyfish-browser-adapter.test.mjs
```

Tests use mocked fetch implementations. They do not contact TinyFish or spend wallet balance. The live browser route remains blocked until the deployment-level flags and the three per-job approvals are present.
