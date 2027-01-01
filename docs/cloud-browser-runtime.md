# Self-hosted cloud browser runtime

## Current implementation

The interactive browser onboarding is implemented and merged in [PR #508](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/508) (merge commit `d13e753f20507c5946ec89db46c3d7c5fdfd7197`):

- `browser-agent/self-hosted-relay-server.mjs`: authenticated HTTPS Relay, HMAC request verification, owner allowlist, durable nonce replay protection, and onboarding routes.
- `browser-agent/interactive-browser-session-manager.mjs`: isolated Playwright Chromium session, one active session per owner/provider/account, short-lived ticket authentication, bounded human input, and allowlisted HTTPS navigation.
- `browser-agent/session-onboarding-grants.mjs`: short-lived, single-use grants; only token digests and claim markers are persisted.
- `lib/cloud-browser-session-vault.mjs`: AES-256-GCM encrypted owner/provider/account browser profiles with strict archive validation and versioned keys.
- `app/browser/continue`: mobile-friendly Continue page. The user enters credentials, OTPs, and CAPTCHA manually on the official website. Personal Android Chrome cookies are never imported.
- `app/api/browser/session/*`: Supabase-authenticated same-origin APIs. Session ID and ticket are held in HttpOnly, SameSite=Strict cookies; responses are no-store.
- `supabase/functions/assistant-jobs-worker/self-hosted-browser-relay-adapter.mjs`: separate signed Worker adapter for read-only task execution.
- `deploy/cloud-browser/relay.compose.yml` and `Dockerfile.relay`: non-root, hardened container template with private persistent state and mounted secrets.

The interactive login surface is human-operated. The separate Worker task path remains read-only and cannot submit forms, upload/download files, pay, connect wallets, accept terms, complete KYC, or bypass CAPTCHA/OTP.

## Verification boundary

The merged implementation includes route, UI, manager, Relay client/server, Motor Test Engine, Android, and container tests. The container recovery workflow exercises real Chromium in an isolated CI container with synthetic sessions and disposable secrets. It verifies encrypted profile persistence and recovery across a container restart, but does not prove a real Instagram login or recovery after a permanent host/power restart.

The Android emulator smoke test passed for the merged production commit. The App quality workflow's Playwright browser E2E stage must complete before that workflow can be called fully green. A CI runner is temporary and is not a permanent Relay host.

The Relay has a graceful SIGTERM/SIGINT shutdown path that closes active browser contexts and encrypts their profiles before process exit. Abrupt power loss cannot be treated as proven recovery until the live host acceptance test passes.

## Hosting and cost boundary

- No permanent zero-cost host has been approved or provisioned.
- Oracle Cloud is excluded by the project's compliance review. Do not provision it or route around restrictions.
- Google Cloud eligibility and the suitability of its small free tier remain unverified. Do not create an account, attach a payment method, enable billing, or provision resources.
- GitHub Actions runners are temporary. Codespaces quota and availability are not verified; Codespaces is not a permanent 24/7 host.
- Vercel Sandbox and paid TinyFish browser products are not approved fallbacks.
- Do not enable paid compute, subscriptions, trial-credit resources, or recurring charges.

If no eligible permanent zero-cost host can be established, keep the Relay unconfigured rather than describing a temporary runner or sleeping sandbox as an always-on browser.

## Host acceptance criteria

Before production use:

- Verify host eligibility and zero-cost status without enabling billing.
- Install Docker on a persistent Linux VM and enable automatic restart.
- Configure trusted TLS with monitored renewal.
- Store HMAC, AES session key, and TLS private key only in mounted secret files on the host.
- Configure the exact owner UUID and target hostname allowlists.
- Verify signed health check and Worker connectivity.
- Verify no public CDP port, no plaintext profile or secret in logs/client code.
- Complete manual login and confirm encrypted session restore after container and host restart.
- Verify owner isolation, nonce replay rejection, session expiry, and revocation.

The merge of PR #508 did not provision an external host or change production Worker secrets/configuration. Production connection remains a separate, owner-approved step.
