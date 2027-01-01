# Self-hosted cloud browser relay host

This deployment is for a **persistent Linux VM**, not a serverless function or an ephemeral CI runner.

## Host selection and zero-cost boundary

**No permanent host has been approved or provisioned.** A GitHub Actions container run is temporary CI, not an always-on service. Codespaces availability and remaining quota are not verified, and Codespaces is not a permanent 24/7 host.

- Oracle Cloud Always Free is excluded by the project's compliance review. Do not create or use an Oracle account for this deployment, and do not attempt to route around provider restrictions.
- Google Cloud's small free-tier VM is only an unverified technical candidate. Eligibility, billing-account requirements, regional availability, and the Chromium memory budget have not been cleared. Do not sign up, attach a payment method, enable billing, or provision it.
- Vercel Sandbox and paid TinyFish browser products are not approved fallbacks.
- Do not enable paid infrastructure, paid plans, trial-credit resources, or recurring charges.

If an eligible permanent zero-cost host cannot be established, keep the relay unconfigured. Do not label a temporary runner or a sleeping free sandbox as a permanent browser.

## Host prerequisites

- Ubuntu 24.04 LTS (ARM64/Ampere A1) or another supported Linux distribution.
- Docker Engine and Docker Compose plugin.
- Either a public DNS hostname pointing to the VM, or the VM's public IPv4 address.
- A publicly trusted TLS certificate whose SAN covers the hostname/IP. The Worker uses normal TLS validation; self-signed certificates are not acceptable.
- For a DNS hostname, a normal Let's Encrypt certificate can be used. A DNS name is not strictly required: Let's Encrypt now issues IP-address certificates, but they are short-lived (160 hours) and require Certbot 5.4+ with the `shortlived` profile and automated renewal. Do not use an IP certificate unless renewal is automated and monitored.
- Inbound TCP 8443 for the relay. Restrict SSH separately. If using HTTP-01 certificate issuance, temporarily allow TCP 80 during issuance/renewal.
- The owner UUID allowlist and target-site hostname allowlist.

## Configure secrets

Copy this directory's `.env.example` to `.env`. Create the four referenced files **on the VM**, outside the repository:

- Relay HMAC secret: at least 32 random bytes.
- Session encryption key: exactly 32 random bytes, base64-encoded.
- TLS certificate chain.
- TLS private key.

The relay runs as container UID/GID `10001:10001`. Make secret files readable by that identity but not by other users (recommended: owner `root`, group `10001`, mode `0440`; alternatively owner UID `10001`, mode `0400`). Keep their parent directory private. Never put their contents in Git, CI logs, the app, or chat.

Set `BROWSER_RELAY_PUBLIC_URL` to the HTTPS origin, including `:8443` if the relay is exposed directly on that port. Set the certificate to cover the URL hostname.

## Preflight and start

From the repository root on the VM:

```bash
bash deploy/cloud-browser/host-preflight.sh
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/relay.compose.yml up -d --build
bash deploy/cloud-browser/host-preflight.sh --live
```

The preflight never prints secret contents. The live probe expects HTTP 405 from the unsigned execute route; this confirms HTTPS reachability, not authenticated Worker connectivity.

## Interactive session onboarding

The authenticated app creates a one-use owner-bound grant and keeps its bearer token in an HttpOnly, same-site cookie. Opening `/browser/continue` consumes the grant and starts a temporary headless Chromium session scoped to the Instagram account.

The phone-friendly page shows a live browser screenshot. The owner manually taps, types, scrolls, and navigates only among exact HTTPS hostnames in `SELF_HOSTED_BROWSER_ALLOWED_HOSTS`. The relay accepts no arbitrary script execution, browser evaluation, file downloads, or unapproved destinations. User-entered text is forwarded transiently to the browser and is not written to logs or returned to the page.

After login, the owner should select **Save secure session**. The Relay closes Chromium and encrypts the complete profile into the persistent `relay_state` volume using the versioned session key. The plaintext runtime profile is then removed. A graceful SIGTERM/SIGINT checkpoints both active onboarding profiles and any pending Worker profile whose previous encryption attempt failed before process exit; the HTTPS listener remains available while either checkpoint is retried. The next session or approved Worker browser task restores that encrypted profile. If a Worker checkpoint fails, the Relay keeps the only remaining profile copy in its private runtime tmpfs and retries encryption before the next request for that same owner/provider/account; it never deletes the profile after a failed encryption attempt. This in-process retry cannot survive a forced host loss before encryption succeeds. If the ten-minute onboarding window expires before the owner selects Save secure session, the Relay now closes Chromium and checkpoints the profile into the encrypted vault automatically. If encryption fails, it retains the private runtime profile and retries the checkpoint rather than deleting the only copy. The next approved session restores the encrypted profile. A forced host or power loss during an active session is still not guaranteed until the live-host recovery test passes.

Signed Relay endpoints:

- `POST /v1/session/onboarding/grants`: create a short-lived one-use grant.
- `POST /v1/session/onboarding/start`: consume the grant and start the owner/provider/account-bound interactive session.
- `POST /v1/session/onboarding/screenshot`: capture the current browser image.
- `POST /v1/session/onboarding/input`: accept bounded human click, type, key, scroll, or allowlisted navigation actions.
- `POST /v1/session/onboarding/finish`: close Chromium and persist the encrypted session.
- `POST /v1/session/onboarding/revoke`: revoke an unused grant.

Session tickets are returned only to the authenticated app backend and stored in HttpOnly cookies; they are never put in a URL or exposed to client JavaScript. Session cookies and grant cookies are scoped separately. The Relay logs no request bodies or screenshot data.

This code path is not live until an eligible permanent host is approved, provisioned, and configured with the required TLS and encryption secrets. The repository still contains no production Relay secrets or host credentials.

## Worker connection

Only after the relay is live and the owner has explicitly approved production configuration changes, configure the Worker with the exact public relay URL, matching HMAC secret, owner allowlist, and approved host allowlist. Then run the signed health check and the real browser/session-recovery smoke test. Do not mark the provider ready based on configuration alone.

## Important boundaries

- No paid TinyFish features, Vercel Sandbox upgrades, paid VM shapes, or paid fallback.
- No automatic upgrade or billing-enabled resource creation.
- No production Worker secrets/config changes, deployment, or PR merge without separate explicit approval.
- The relay remains read-only by default and continues to require per-job browser, external-processing, and budget approvals.
