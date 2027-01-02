# Self-hosted cloud browser runtime

## Current implementation

The interactive browser onboarding, automatic encrypted checkpoint on onboarding expiry, retry-safe Worker checkpointing, shutdown flush, and deployment-documentation sync are implemented and merged. [PR #521](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/521) synchronizes the deployment and runtime documentation. [PR #519](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/519) preserves private Worker profiles when an encrypted checkpoint temporarily fails. [PR #520](https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings/pull/520) flushes pending encrypted Worker sessions before the Relay closes its HTTPS listener:

- `browser-agent/self-hosted-relay-server.mjs`: authenticated HTTPS Relay, HMAC request verification, owner allowlist, durable nonce replay protection, and onboarding routes.
- `browser-agent/interactive-browser-session-manager.mjs`: isolated Playwright Chromium session, one active session per owner/provider/account, short-lived ticket authentication, bounded human input, allowlisted HTTPS navigation, and encrypted checkpoint on onboarding TTL expiry. If a checkpoint fails after Chromium closes, a later resume retries the save before attempting to use the closed context.
- `browser-agent/session-onboarding-grants.mjs`: short-lived, single-use grants; only token digests and claim markers are persisted.
- `lib/cloud-browser-session-vault.mjs`: AES-256-GCM encrypted owner/provider/account browser profiles with strict archive validation and versioned keys.
- `app/browser/continue`: mobile-friendly Continue page. The user enters credentials, OTPs, and CAPTCHA manually on the official website. Personal Android Chrome cookies are never imported.
- `app/api/browser/session/*`: Supabase-authenticated same-origin APIs. Session ID and ticket are held in HttpOnly, SameSite=Strict cookies; responses are no-store.
- `app/api/browser/session/disconnect`: owner-authenticated, same-origin revocation for one provider/account. The Relay closes any active browser context, removes the encrypted vault entry and private runtime profile, and blocks revocation while a Worker checkpoint is pending so a late checkpoint cannot recreate a revoked session.
- `supabase/functions/assistant-jobs-worker/self-hosted-browser-relay-adapter.mjs`: separate signed Worker adapter for read-only task execution.
- `deploy/cloud-browser/relay.compose.yml` and `Dockerfile.relay`: non-root, hardened container template with private persistent state and mounted secrets.

The interactive login surface is human-operated. The separate Worker task path remains read-only and cannot submit forms, upload/download files, pay, connect wallets, accept terms, complete KYC, or bypass CAPTCHA/OTP.

## Verification boundary

The merged implementation includes route, UI, manager, Relay client/server, Motor Test Engine, Android, and container tests. For PR #520 head `4326459cd5ee82ed17872717f7a63551dfc09e11`, all eight associated workflows passed: App quality, Motor Test Engine, APK build, opportunity triage, Relay container validation, container recovery, Android emulator smoke, and PR validation. The container workflow exercised real Chromium, encrypted session persistence, and recovery after a Relay container restart using synthetic sessions and disposable secrets. The isolated Relay workflow exercised real Chromium, encrypted session persistence, and recovery after a container restart using synthetic sessions and disposable secrets. It does not prove a real Instagram login or recovery after a permanent host/power restart.

The production `/browser/continue` route returns HTTP 200. Until a permanent Relay host and its approved secrets are configured, the page remains in its preparation state and cannot start a real login session.

On onboarding TTL expiry, the Relay now attempts an encrypted checkpoint automatically, even when the owner has not selected Save secure session. If that encryption attempt fails, the closed profile is retained privately and a retry timer is scheduled; a new start request retries the checkpoint before resuming. On SIGTERM/SIGINT, the Relay also attempts encrypted checkpoints before closing the HTTPS listener. If a checkpoint fails, it keeps the listener available for authenticated retries, backs off between retries, and uses a two-minute Docker stop grace period. This protects a failed checkpoint from immediate cleanup, but a forced host shutdown or power loss is not considered proven recovery until the live host acceptance test passes.

## Hosting and cost boundary

- No permanent zero-cost host has been approved or provisioned.
- Oracle Cloud is excluded by the project's compliance review. Do not provision it or route around restrictions.
- Google Cloud's published Always Free Compute Engine offer is an `e2-micro` with 1 GiB RAM and 0.25 sustained vCPU, limited to three US regions, plus 30 GB-months disk and 1 GB/month outbound transfer. It is far below this Relay's 8 GiB / 2 CPU preflight and requires a Cloud Billing account; usage above limits can be billed. It is therefore not an eligible host under the current no-billing rule. See [Google Cloud Free Tier limits](https://docs.cloud.google.com/free/docs/free-cloud-features) and [E2 machine specifications](https://docs.cloud.google.com/compute/docs/general-purpose-machines).
- GitHub Free personal accounts include 120 Codespaces core-hours and 15 GB-months storage per month. A 2-core Codespace consumes two core-hours per active hour, so that quota covers at most 60 active hours/month; Codespaces also stop after the idle timeout. This is useful for development/testing, not a permanent 24/7 Relay host. See [Codespaces billing](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) and [included-usage guidance](https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage).
- GitHub Actions runners are temporary. A Codespace is not a permanent 24/7 host.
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

Merges of PR #508, PR #511, PR #517, PR #519, PR #520, and PR #521 did not provision an external host or change production Worker secrets/configuration. Production connection remains a separate, owner-approved step.

## Temporary GitHub Actions browser execution

The public repository can use GitHub-hosted standard Ubuntu runners at no charge. The `Ephemeral public browser task` workflow uses that capacity for bounded, manual, read-only Chromium research:

- It automatically runs a public `https://example.org/` Chromium smoke test when the runner code changes. For a manual research run, trigger it from Actions → Ephemeral public browser task → Run workflow.
- Supply one public HTTPS URL and a comma-separated list of exact hostnames needed by the page.
- The workflow runs on a fresh GitHub-hosted VM, installs Chromium, and calls `scripts/github-actions-public-browser-task.mjs`.
- The runner permits only allowlisted HTTPS navigation and GET/HEAD requests, pins public DNS destinations, blocks private/local addresses, rejects credentials/query strings/fragments, and closes Chromium after the task.
- It never imports or saves user cookies, never uses the encrypted session vault, and never accepts private account sessions. Results appear in the workflow run summary, so only submit information that is already public.
- GitHub-hosted jobs are temporary and have a six-hour maximum job duration. This workflow has a ten-minute timeout. It is not an HTTPS Relay host, does not provide an always-on endpoint, and is not connected to the production Worker. No GitHub token or production secret is added.

This is an immediately usable zero-cost execution path for public read-only pages and browser smoke tasks. Private Instagram login, persistent sessions, and production Worker integration remain blocked until a permanent eligible host is available and separately approved.
