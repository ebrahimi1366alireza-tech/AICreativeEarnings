# Self-hosted cloud browser relay host

This deployment is for a **persistent Linux VM**, not a serverless function or an ephemeral CI runner.

## Free-host target

The currently documented zero-recurring-cost candidate is Oracle Cloud Infrastructure Always Free Ampere A1, subject to account eligibility and capacity in the account's home region:

- Allocate no more than **2 OCPUs and 12 GB RAM total** across A1 instances.
- Use an Always Free-eligible boot/block volume and keep total storage within the account's Always Free allowance.
- Do not upgrade to Pay As You Go, create paid resources, or use trial credits for this deployment.
- Oracle signup normally requires the account owner to complete mobile and card verification. A temporary card authorization may occur; this project must not initiate or approve any charge.
- If A1 capacity is unavailable in the home region, stop and wait. Do not switch to a paid shape. Oracle may reclaim Always Free compute instances that remain below its CPU, network, and (for A1) memory activity thresholds over a seven-day period. Therefore this is a zero-cost candidate, not a guaranteed SLA-backed host; keep the relay in real use and maintain backups. Do not fake utilization to evade reclamation.

The relay host should have at least 2 logical CPUs, 8 GiB RAM, and 15 GiB free disk. A1's 2 OCPU / 12 GB Always Free allocation is suitable for this container's Chromium workload.

## Why not Vercel Sandbox for the relay?

The connected Vercel team is on Hobby. Hobby Sandbox includes only 5 Active CPU hours and 420 GB-hours of provisioned memory monthly, with a 45-minute maximum session and 15 GB lifetime snapshot storage. It is a useful intermittent task runner, not a continuously reachable production relay. Vercel's documentation also says Hobby Sandbox is for personal/non-commercial projects; commercial startup workloads require Pro or Enterprise. Do not use it as the permanent host for this commercial app, and do not upgrade.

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
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/compose.yml up -d --build
bash deploy/cloud-browser/host-preflight.sh --live
```

The preflight never prints secret contents. The live probe expects HTTP 405 from the unsigned execute route; this confirms HTTPS reachability, not authenticated Worker connectivity.

## Worker connection

Only after the relay is live and the owner has explicitly approved production configuration changes, configure the Worker with the exact public relay URL, matching HMAC secret, owner allowlist, and approved host allowlist. Then run the signed health check and the real browser/session-recovery smoke test. Do not mark the provider ready based on configuration alone.

## Important boundaries

- No paid TinyFish features, Vercel Sandbox upgrades, paid VM shapes, or paid fallback.
- No automatic upgrade or billing-enabled resource creation.
- No production Worker secrets/config changes, deployment, or PR merge without separate explicit approval.
- The relay remains read-only by default and continues to require per-job browser, external-processing, and budget approvals.
