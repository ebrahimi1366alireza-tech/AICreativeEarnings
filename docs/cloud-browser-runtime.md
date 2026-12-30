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

## Durable authenticated relay deployment

The old raw-CDP container configuration has been retired. The current container in `deploy/cloud-browser/` runs the self-hosted HTTPS relay, not a public or network-accessible Chrome DevTools endpoint. The relay uses the existing AES-256-GCM session vault and stores only encrypted profiles on its persistent volume.

On an eligible host you control, follow [the persistent relay runbook](./persistent-cloud-browser-host.md). The Compose template mounts the HMAC secret, session encryption key, TLS certificate, and TLS private key as Docker secrets. It runs as an unprivileged UID, uses a read-only root filesystem, drops Linux capabilities, keeps temporary Chrome profiles on tmpfs, and persists encrypted session archives and replay nonces separately.

Start it from the repository root with:

```sh
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/compose.yml up -d --build
```

The template is not a provisioned host. No provider or billing plan has been selected, no Production secrets have been configured, and the worker has not been pointed at a live relay. The GitHub Actions container workflow uses throwaway TLS and encryption keys to test container health and synthetic encrypted-session restore after restart; this is not an always-on deployment.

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

The scheduled workflow runs on the repository's default branch only. Until this pull request is merged, it can be tested only with `workflow_dispatch` on the feature branch. After merge and after the secret is configured, it checks every 15 minutes. A stopped session should therefore be restored on the next successful run; this is recovery automation, not a 24/7 uptime guarantee. GitHub's scheduled runner can be delayed, and the desktop may be unavailable for part of the 15-minute interval.

When an active Vercel snapshot exists, its browser profile is preserved, but this is not the user's Android Chrome profile and it cannot restore credentials that were never saved in this cloud profile. The workflow does not perform sign-in, OTP, CAPTCHA, KYC, or other account actions.

### Operational limits

- The workflow requires a Vercel token with permission to access the existing sandbox in the `sandbox-desktops` project.
- The workflow has not been activated on the default branch and cannot be called operational until the secret is configured and a successful run is observed.
- GitHub-hosted runner availability and Vercel Sandbox availability remain external dependencies.
- This mechanism does not provision a paid VM or change the existing Vercel project billing plan.


## Current snapshot expiry and free-quota constraint (verified 2026-12-18)

- Current desktop snapshot: `snap_259258fa7e63f2366fca3414ba8b`, approximately 4.91 GB. Its verified expiry is **2026-12-25 at 16:25:16 UTC**.
- The current Vercel Hobby Sandbox usage cap returned HTTP 402 on resume and reports a reset at 2027-01-01. The browser sandbox remains stopped.
- The 2026-12-18 retention-policy update successfully set **future** snapshots to no-expiration, but a fresh snapshot lookup showed that it did **not** change the current snapshot's existing `expiresAt`. The current browser profile is therefore at risk of expiring before the free quota resets; do not claim it has been preserved.
- No free, supported operation was found that extends an already-created snapshot without restoring the sandbox. Restoring it is currently blocked by HTTP 402. No paid plan, new sandbox, or paid compute was used.
- The recovery workflow checks the actual current snapshot metadata before attempting a resume. If the snapshot expires or disappears before the quota reset, it reports that state and does not create a replacement or imply that the old browser profile can be recovered.

## Mobile-first access for the owner's phone

The passwordless noVNC launcher is intentionally supported only inside GitHub Codespaces, where port 6080 is explicitly configured as **private** and access is gated by GitHub authentication. The launcher exits before starting services in any other environment; it does not assume Google Cloud Shell or another preview proxy provides equivalent protection.

The Codespaces desktop is configured to open port 6080 in the browser automatically and keep it **private**. This removes the separate VNC password prompt: the browser desktop is reachable only after GitHub/Codespaces authenticates the owner to the private forwarded port. The VNC server binds to loopback and accepts connections only from the local websockify bridge; do not change the forwarded port visibility to Public.

Phone workflow after the Codespace has been created and the desktop has started:

1. Open the Codespace's **Ports** panel and open the forwarded port **6080** in the browser. GitHub may ask for sign-in once; complete that sign-in in the normal mobile browser.
2. noVNC opens the desktop. Use its side toolbar's scaling option to fit the screen and its virtual keyboard control when the Android keyboard is needed. Rotate the phone to landscape for forms with many fields.
3. Chrome is already open. Navigate to the target website and sign in directly there. Do not enter passport, KYC, banking, wallet recovery, or payment secrets into this temporary browser.
4. When finished, run `bash scripts/stop-cloud-desktop.sh` for a final encrypted checkpoint. Automatic encrypted checkpoints also run every 60 seconds when the Codespaces secret is configured. Without that secret, the profile is ephemeral and logins will not survive a Codespace stop.

Security rationale: the VNC protocol itself is passwordless only because the entire 6080 route is gated by GitHub's private Codespaces authentication and is not publicly exposed. If private-port enforcement cannot be confirmed, do not run this passwordless mode. The browser is a human-operated desktop at this stage; it is not yet a mobile-native remote-control API for the Opportunity Triage assistant.

This improves the login experience on a phone, but it does not remove the one-time GitHub/Codespaces sign-in or create a running Codespace. No paid compute, billing upgrade, or paid browser service is enabled.


## Encrypted Codespaces browser-session persistence

The Android Codespaces desktop now has an opt-in encrypted profile vault:

- Before Chrome starts, `scripts/cloud-browser-session.mjs restore` decrypts the owner/provider/account-scoped archive into the runtime-only profile directory.
- Every 60 seconds, the autosave helper briefly pauses Chrome, writes an authenticated AES-256-GCM checkpoint with mode `0600`, then resumes Chrome without deleting the active profile. During normal shutdown, the stop script creates one final encrypted archive after Chrome closes and removes the plaintext runtime profile.
- Vault files live outside the repository by default at `/workspaces/.cloud-browser-sessions`; the provider/account scope is isolated in the path and authenticated as AES-GCM additional data.
- The legacy version-1 encryption key is supplied only through the Codespaces secret `CLOUD_BROWSER_SESSION_KEY` (base64-encoded 32-byte key). Never put key material in devcontainer JSON, repository secrets, source control, terminal output, or chat.
- New writes use `CLOUD_BROWSER_SESSION_KEY_VERSION` (default `1`). Version 1 reads `CLOUD_BROWSER_SESSION_KEY_V1` or the legacy `CLOUD_BROWSER_SESSION_KEY`; later versions read `CLOUD_BROWSER_SESSION_KEY_V2`, `CLOUD_BROWSER_SESSION_KEY_V3`, and so on. Every key must be a base64-encoded 32-byte value.
- Session-key variables are captured into shell-local state and unset before desktop services start; only short-lived restore/checkpoint/save subprocesses receive them. Chrome, Xvfb, XFCE, VNC, and websockify do not inherit the vault keys.
- The default scope is derived from the stable `CODESPACE_NAME` and uses `chrome / primary`; optional `CLOUD_BROWSER_OWNER_ID`, `CLOUD_BROWSER_PROVIDER`, and `CLOUD_BROWSER_ACCOUNT_ID` values override it. The vault rejects a restore under a different owner/provider/account scope. The checkpoint interval defaults to 60 seconds and can be set between 15 and 900 seconds with `CLOUD_BROWSER_SESSION_CHECKPOINT_SECONDS`.
- Generate a key locally in a trusted terminal with `openssl rand -base64 32`, then store it directly as a Codespaces secret. Do not send the generated key to ChatGPT or commit it.
- If the key or stable Codespace scope is absent, the desktop deliberately falls back to an ephemeral profile and prints a non-secret notice. It does not claim that sessions persist.
- If encryption fails during stop, the script removes the plaintext runtime profile and exits with an error rather than leaving an unencrypted archive behind.
- The stop helper waits for the autosave process and the complete Chrome process group to exit before creating the final archive. If either remains alive after bounded TERM/KILL waits, shutdown fails closed and no final snapshot is taken, avoiding a race against a live profile.

The vault format records a key version in its authenticated header. Rotation is supported without invalidating old archives: add the new versioned key (for example, `CLOUD_BROWSER_SESSION_KEY_V2`), set `CLOUD_BROWSER_SESSION_KEY_VERSION=2`, and keep the version-1 key available while existing archives are being restored. Each subsequent checkpoint or clean shutdown re-encrypts the profile with version 2. Verify every scoped vault has been rewritten with the new version before retiring the old key. Never replace or delete the old key before this migration is complete. The vault protects stored archives, not the live in-memory browser process. While Chrome is running, the runtime profile is plaintext and must remain in a private Codespaces environment.

Automated tests cover synthetic profile save/restore, ciphertext opacity, owner/provider isolation, missing-key rejection, and tamper rejection. This does not provision a persistent host or configure Codespaces secrets. Codespaces workspace storage survives ordinary stop/start, but deletion/rebuild and provider retention policies must be separately verified before promising indefinite recovery.


## Codespaces encrypted-session checkpointing

The mobile desktop now runs Chrome in its own process group and periodically checkpoints the profile every 60 seconds while Chrome is briefly paused. This avoids relying on a stop hook that Codespaces does not guarantee. The checkpoint archive is AES-256-GCM encrypted before it is written beneath `/workspaces/.cloud-browser-sessions`, outside the checked-out repository, with owner-only permissions. A matching `.gitignore` rule also protects the same directory if an operator overrides the path to place it inside the repository. Chrome's transient singleton lock and DevTools marker files are excluded from the archive.

For this Codespace, the stable default scope is `CODESPACE_NAME / chrome / primary`. Optional `CLOUD_BROWSER_OWNER_ID`, `CLOUD_BROWSER_PROVIDER`, and `CLOUD_BROWSER_ACCOUNT_ID` variables can override that scope. A Codespaces development-environment secret named `CLOUD_BROWSER_SESSION_KEY` is still required. Generate a 32-byte key in a trusted terminal with `openssl rand -base64 32` and add it directly in GitHub Settings → Codespaces → Secrets, granting access only to this repository. Never put the value in source control, a repository Actions secret, devcontainer JSON, chat, logs, or screenshots. Codespaces exposes development-environment secrets to lifecycle scripts after the Codespace is running; they are not available during image build. See [GitHub's Codespaces secrets guidance](https://docs.github.com/en/codespaces/managing-your-codespaces/managing-your-account-specific-secrets-for-github-codespaces).

The 60-second checkpoint means a sudden stop can lose at most the changes since the last successful checkpoint, rather than the entire login session. The ordinary stop script also performs a final save after stopping Chrome cleanly. If the key is absent, the runtime stays explicitly ephemeral and does not claim persistence. Codespaces keeps files under `/workspaces` across ordinary stop/start and container rebuilds, while `/tmp` is cleared on stop; see [GitHub's persistence documentation](https://docs.github.com/en/codespaces/developing-in-a-codespace/persisting-environment-variables-and-temporary-files).

This is not yet a live Codespaces runtime proof: no Codespace has been started or restarted by these repository changes. The browser session is not considered complete until the encrypted checkpoint is observed, the Codespace is stopped and restarted, and a synthetic authenticated local page remains signed in after restore. This change does not create a Codespace, configure a secret, change billing, or deploy anything.


## PID reuse protection for desktop process control

Desktop process state now stores each tracked process as a pair: its numeric PID and Linux `/proc/<pid>/stat` start-time field 22. Before sending TERM, KILL, STOP, or CONT, the launcher, shutdown helper, and checkpoint loop compare the current process start time with the recorded value. This prevents a stale PID file from authorizing a signal to an unrelated process after Linux reuses that PID.

Legacy PID-only records are deliberately not trusted. If a legacy autosave PID is still alive, shutdown refuses to create a final snapshot. If the Chrome leader identity no longer matches while its process group still exists, shutdown refuses to signal a potentially reused process-group ID and does not snapshot. During failed startup, an uncertain live owner causes the profile directory to remain private rather than being modified or deleted underneath a running process.

The process-identity parser and record validation have dedicated automated tests. This hardening does not replace the pending live Codespaces restart/recovery smoke test.
