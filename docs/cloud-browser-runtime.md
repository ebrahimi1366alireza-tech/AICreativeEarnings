# Self-hosted cloud browser runtime

## Current state

The self-hosted HTTPS relay and encrypted browser-session runtime are implemented in the open browser work branch:

- `browser-agent/self-hosted-relay-server.mjs`: authenticated HTTPS relay with signed requests, owner allowlist, replay-resistant nonces, public-host allowlist, and read-only navigation.
- `browser-agent/session-vault-browser-runner.mjs` and `lib/cloud-browser-session-vault.mjs`: owner/provider/account-scoped encrypted browser profiles, temporary plaintext runtime, expiry, restore, and revocation.
- `supabase/functions/assistant-jobs-worker/self-hosted-browser-relay-adapter.mjs`: signed Worker-to-relay adapter.
- `deploy/cloud-browser/compose.yml` and `Dockerfile.relay`: isolated container deployment with persistent encrypted state and Docker secrets.

**This is a deployment template, not a provisioned or currently reachable cloud host.** The Worker adapter is not configured against a live endpoint. No Production secret, DNS, TLS certificate, host, or paid resource has been provisioned.

## Verification

The CI workflow is being extended to:

1. Build the isolated Chromium relay image.
2. Start it with throwaway TLS, HMAC, and AES secrets.
3. Send a signed request through the HTTPS relay to real Chromium.
4. Persist the encrypted profile to a Docker volume.
5. Restart the container and verify that the profile can be restored.

These tests establish container-level behavior on a temporary GitHub runner. They do not establish 24/7 availability, public-host TLS, automatic recovery after a physical VM restart, or production Worker connectivity.

## Hosting and cost boundary

- No approved permanent zero-cost host has been provisioned.
- Oracle Cloud is excluded by the project's compliance review. Do not attempt to provision it or route around its restrictions.
- Google Cloud eligibility and the suitability of its small free tier remain unverified. Do not create an account, attach a payment method, enable billing, or provision a resource.
- GitHub Actions runners are temporary. Codespaces quota and availability are not verified and Codespaces is not a permanent host.
- Vercel Sandbox and paid TinyFish browser products are not approved fallbacks.
- Do not enable paid compute, subscriptions, trial-credit resources, or recurring charges.

If no eligible permanent zero-cost host can be established, keep the relay unconfigured rather than describing a temporary runner as an always-on browser.

## Session and authentication boundaries

The encrypted vault is separated by owner, provider, and account. The AES key is read from a mounted secret file or server-side environment, never passed to Chromium, never written to logs, and never committed. Plaintext profiles exist only in a restricted temporary runtime directory and are removed after checkpointing.

The user's personal Android Chrome cookies, passwords, and authenticated tabs cannot be read or imported by this app. The current relay does not yet provide an interactive remote-login handoff. A future login flow must use a separately authenticated, revocable browser session and must not extract the user's local Chrome credentials.

The relay remains read-only: it cannot submit forms, upload or download files, pay, connect wallets, accept terms, complete KYC, bypass CAPTCHA/OTP, or perform other human-only actions. Per-job consent and human approval remain mandatory.

## Host acceptance criteria

Before calling the browser complete, all of the following must pass on an eligible persistent host:

- Host eligibility and zero-cost status verified without enabling billing.
- Docker starts the relay automatically after host restart.
- Public HTTPS certificate is trusted and renews automatically.
- Relay endpoint is reachable only through authenticated signed requests.
- CDP is never exposed publicly.
- Encrypted owner-scoped sessions survive container and host restart.
- Nonce replay protection and session revocation are verified.
- Worker performs a signed health check and a real read-only task.
- Health monitoring detects failure and recovery.
- No secret, cookie, or plaintext profile appears in logs or client code.

No Production Worker secrets, deployment, or PR merge should be performed before the required checks and host acceptance criteria pass.
