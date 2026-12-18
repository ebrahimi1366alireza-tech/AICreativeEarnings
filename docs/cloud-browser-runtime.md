# Supervised cloud Chrome runtime

## Highest-priority infrastructure objective: keep the cloud browser running

**Priority: P0.** Keeping a usable cloud browser continuously available is a top infrastructure priority for the project. Treat it as an ongoing reliability objective, not as a one-time smoke test. Prefer a durable, always-on Linux host with automatic process supervision and restart, persistent encrypted browser-profile storage, health monitoring, and alerting. The browser must remain reachable only through an authenticated private control path; never expose CDP publicly.

Implementation order:
1. Compare viable always-on hosting options, including existing free-tier capacity and low-cost VPS/container hosts. Record real limits, idle/sleep policies, persistence, region, security, and total recurring cost.
2. Prepare a reproducible deployment and recovery path (container or system service), restart policy, persistent profile volume, health checks, and operational runbook.
3. Validate uptime/recovery with controlled restart and health-check tests, while confirming that profile data survives restart and secrets are not written to logs or Git.
4. Connect assistant workflows only through a private, authenticated broker with explicit per-action permissions and audit logs. Keep the five assistants' consent checks and human-approval boundaries intact.
5. Keep the browser service alive independently of the app's web deployment and request lifecycle. A successful CDP smoke test or health endpoint alone is not proof of continuous availability.

Acceptance criteria before calling this complete: a selected host is actually provisioned; the browser starts automatically after host restart; the same persistent profile is available after restart; health monitoring detects failure and recovery; private access is verified; and a sustained uptime/recovery test passes. No paid host, plan upgrade, domain, or other recurring expense may be activated without the owner's explicit budget approval. If no zero-cost host meets the reliability requirements, report that constraint rather than pretending a sleeping/free sandbox is permanent.

## Current architecture

A real Chrome process runs inside the private Vercel desktop sandbox. Automation connects over Chrome DevTools Protocol (CDP) on loopback only:

- Chrome's debugging endpoint must bind to `127.0.0.1`, never a public interface.
- The browser profile remains private to the sandbox and is never copied into Git, the app, or assistant checkpoints.
- The smoke test uses a synthetic `data:` page and verifies page load, typing, and clicking without signing into a service.
- This is a supervised runtime, not a background worker. It does not imply that the five assistants can independently control the browser yet.

## Non-disruptive health check

Run `npm run browser:health` to verify the private CDP version and page-list endpoints. It checks that the WebSocket address is loopback-only and reports the number of open page targets. It does not open or close tabs, attach to page sessions, or keep the desktop alive; the Vercel desktop session still has a provider-managed lifetime.

## Latest live verification (2026-12-13)

- A headless Chrome 159 process was started in the existing Vercel desktop sandbox using a separate, fresh profile directory because the former GUI profile was locked and the sandbox display was unavailable.
- CDP responded on `127.0.0.1:9222`; the advertised browser WebSocket URL was loopback-only.
- The repository smoke script passed against that live browser: isolated page load, typing, and click interaction all passed. A second CDP version request succeeded after the smoke test, confirming the browser process remained available.
- This verifies the current supervised session only. It does not prove host-level restart recovery, persistent-volume recovery, 24/7 uptime, or assistant-worker integration. The Vercel desktop session remains provider-managed and may expire.

## Host selection and eligibility gate (reviewed 2026-12-13)

A host must pass both technical continuity and the owner's legal/account eligibility. A free VM is not a valid option if its provider explicitly excludes the owner's nationality.

- **Oracle Cloud Always Free: excluded for this owner.** Oracle's Global Trade Compliance policy explicitly prohibits providing Oracle products and services, including cloud access, to any company or national of Iran, regardless of where that person is located. Do not create an Oracle account or attempt to route around this restriction. Source: https://www.oracle.com/corporate/security-practices/corporate/governance/global-trade-compliance/
- **Google Cloud Compute Engine e2-micro: technical candidate, eligibility unverified.** Google's published Free Tier includes one non-preemptible e2-micro VM for a full month in selected US regions, 30 GB-months standard persistent disk, and 1 GB/month outbound transfer from North America. A billing account is required; usage above Free Tier limits is billed. The published terms require compliance with export-control laws but the reviewed official material does not conclusively establish eligibility for this owner's nationality and circumstances. Do not sign up, accept terms, attach a payment method, or provision resources until eligibility is confirmed and the owner explicitly approves. Sources: https://docs.cloud.google.com/free/docs/free-cloud-features and https://cloud.google.com/terms/
- **Google Cloud sizing risk.** The e2-micro allowance is small for a Chromium workload and its 1 GB outbound allowance is restrictive. It is suitable only for a low-traffic headless-browser proof of concept if it passes a real memory/restart test; it is not yet approved as the production choice.

The host decision remains open. Do not treat promotional credits as permanent free hosting, and do not enable paid resources or billing upgrades. Before any provisioning, document the provider's nationality/residence rules, account/KYC requirements, exact free quota, regional limits, disk persistence, outbound transfer allowance, idle-reclamation policy, and maximum possible charge exposure. A budget alert is not a hard spending cap.

## Durable container deployment

A restartable container definition is maintained in `deploy/cloud-browser/always-on.compose.yml`. It uses a named Docker volume for the browser profile and `restart: unless-stopped` so Docker can restart the browser after a process or host restart. The container intentionally publishes no ports; CDP binds to `127.0.0.1` inside the container. A future authenticated broker must share the browser container's network namespace or use an equivalently private local channel. Do not add a public port mapping or bind CDP to `0.0.0.0`.

Start it on a provisioned host with `docker compose -f deploy/cloud-browser/always-on.compose.yml up -d --build`. The deployment is a reproducible configuration, not a provisioned host. It becomes operational only after a persistent Linux host with Docker is actually selected and provisioned. Named-volume persistence survives container replacement on that host, but not loss of the host's disk unless a separately secured backup is configured. Verify restart recovery and volume persistence before calling the service reliable. No hosting plan or recurring spend is authorized by this repository change.

## Smoke test

With Chrome running and project dependencies installed:

```bash
npm run browser:smoke
```

The test opens and closes a temporary tab in the existing Chrome context. It does not visit external websites or access existing tabs.

## Safety boundary

Allowed without additional approval: opening public pages, reading public task/game instructions, inspecting visible progress, and local screenshots without secrets.

Stop for owner action: sign-in, OTP, CAPTCHA, KYC, identity documents, account recovery, accepting contracts, applying, messaging, publishing, submitting tasks, redeeming rewards, wallet connection, payments, or financial changes.

Never automate games or engagement when the platform prohibits automation. Never bypass geo/IP restrictions, sanctions, identity checks, rate limits, anti-bot controls, or platform terms. Do not persist passwords, cookies, browser profiles, tokens, or wallet secrets in source control.

This cloud Chrome session is separate from the user's personal Android Chrome profile. It cannot inherit phone cookies or authenticated tabs.


## Automatic recovery for the existing Vercel desktop

The repository now contains an external GitHub Actions recovery runner:

- `.github/workflows/wake-cloud-browser.yml` runs every 15 minutes and can also be started manually.
- `scripts/wake-cloud-browser.mjs` retrieves the existing named sandbox in the **sandbox-desktops** Vercel project. It does not create a replacement desktop.
- A stopped persistent sandbox is resumed by the SDK's first command. Its `onResume` hook restores headless Chrome using the same `/home/ubuntu/.chrome-cloud-headless` profile directory. If Chrome is already healthy, the runner leaves it alone.
- The runner verifies the loopback CDP endpoint after recovery. It does not print or store browser cookies, passwords, or the Vercel token.

### One-time credential setup

GitHub Actions needs a Vercel access token because the existing desktop belongs to a different Vercel project from the app. Add a repository Actions secret named `VERCEL_TOKEN` in GitHub Settings → Secrets and variables → Actions. Never paste the token into chat, source files, or workflow logs. The team ID, project ID, and sandbox name are non-secret identifiers already set in the workflow.

The scheduled workflow runs on the repository's default branch only. Its workflow file is present on `main`; a successful recovery was recorded on 2026-12-13, but the latest inspection found no wake-workflow run records among the 300 most recent GitHub Actions runs. Do not assume the 15-minute schedule is currently firing. Verify Actions workflow enablement and schedule execution before calling this recovery path operational. A stopped session is restored only after a successful run; this is recovery automation, not a 24/7 uptime guarantee.

The current sandbox profile is preserved across Vercel snapshots, but this is not the user's Android Chrome profile and it cannot restore credentials that were never saved in this cloud profile. The workflow does not perform sign-in, OTP, CAPTCHA, KYC, or other account actions.

### Operational limits

- The workflow requires a Vercel token with permission to access the existing sandbox in the `sandbox-desktops` project.
- The workflow file is on the default branch and one successful recovery is documented for 2026-12-13; however, no recent scheduled run records were found, so ongoing schedule execution remains unverified.
- The current direct Vercel account request returned HTTP 402 `payment_required`: the Hobby Sandbox usage limit is exceeded and Vercel reports reset at `2027-01-01T00:00:00.000Z`. Do not repeatedly retry identical resume requests or create another sandbox.
- GitHub-hosted runner availability and Vercel Sandbox availability remain external dependencies.
- This mechanism does not provision a paid VM or change the existing Vercel project billing plan.


## Current availability status (2026-12-18)

- The existing persistent named sandbox `mcp-desktop-414127e62fcd3614-s10` is stopped. The project has no running named sandboxes.
- Current snapshot: `snap_259258fa7e63f2366fca3414ba8b`. It was created on 2026-12-16 at 23:31:27 UTC and expires on **2026-12-25 at 14:03:41 UTC**.
- A read-only status lookup succeeded. A single resume attempt returned HTTP 402 because the Vercel Hobby Sandbox usage cap has been exceeded; the reported reset is 2027-01-01. No sandbox was resumed or created.
- The snapshot may expire before the plan usage limit resets. If the existing browser profile must be preserved, the owner needs to resolve the usage cap or approve a no-cost alternative before 2026-12-25 14:03:41 UTC.
- The GitHub Actions Browser Use public audit is a separate ephemeral Chromium instance on a hosted runner. It can verify public page reachability but cannot restore the persistent Vercel desktop or its browser profile.
- No plan upgrade, paid usage, new sandbox, secret change, or billing action was made.
