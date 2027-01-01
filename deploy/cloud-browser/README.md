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

## Session onboarding grant API

The relay exposes three signed, owner-bound API operations using the existing HMAC bridge protocol:

- `POST /v1/session/onboarding/grants`: create a short-lived one-use grant and return its bearer token to the authenticated backend caller.
- `POST /v1/session/onboarding/claim`: atomically claim a token for the same owner and return only its provider/account scope.
- `POST /v1/session/onboarding/revoke`: revoke a grant only for its bound owner.

Grant digests and claim markers are stored under the persistent `relay_state` volume at `/var/lib/ai-creative-browser/grants`. The raw token is returned only by the create operation and must not be logged, persisted in analytics, or exposed in URLs/referrers. The API is a backend primitive, not a user-facing Continue page; it does not start an interactive browser or import cookies.

## Worker connection

Only after the relay is live and the owner has explicitly approved production configuration changes, configure the Worker with the exact public relay URL, matching HMAC secret, owner allowlist, and approved host allowlist. Then run the signed health check and the real browser/session-recovery smoke test. Do not mark the provider ready based on configuration alone.

## Important boundaries

- No paid TinyFish features, Vercel Sandbox upgrades, paid VM shapes, or paid fallback.
- No automatic upgrade or billing-enabled resource creation.
- No production Worker secrets/config changes, deployment, or PR merge without separate explicit approval.
- The relay remains read-only by default and continues to require per-job browser, external-processing, and budget approvals.
