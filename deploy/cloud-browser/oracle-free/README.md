# Oracle Cloud Always Free host bootstrap

This is an optional, zero-recurring-cost deployment path for the self-hosted relay. It does not use Vercel Sandbox, TinyFish Browser/Agent, Codespaces, or any paid fallback.

## Important limits

- Target: Oracle Cloud Infrastructure Always Free Ampere A1, Ubuntu 24.04 ARM64.
- Keep the VM within the Always Free allowance (maximum 2 OCPUs and 12 GB RAM for the A1 allocation, subject to current account eligibility and regional capacity).
- Do not upgrade the account, select a paid shape, enable paid support, or create resources outside Always Free.
- Oracle requires the account owner to create the VM and complete signup verification. This repository cannot create a VM inside someone else's cloud account.
- Oracle may reclaim idle Always Free compute. This is free capacity, not a guaranteed always-on SLA. Do not fake traffic or utilization to evade reclamation.
- The relay needs inbound TCP 80 for ACME HTTP-01 and TCP 8443 for HTTPS. Restrict SSH to your own IP in the OCI network security rules.
- The setup script requests a six-day IP-address certificate from Let's Encrypt. It configures automatic renewal and a deploy hook that recreates the container after certificate rotation. A successful dry-run is required before the setup reports ready.

## 1. Create only the free VM

In the Oracle account owner's home region, create an Ubuntu 24.04 ARM64 Ampere A1 VM using only Always Free-eligible resources. Use at most 2 OCPUs, 12 GB RAM, and an Always Free boot volume. Do not choose a paid shape or upgrade the account. If capacity is unavailable, stop rather than selecting a paid alternative.

Paste `cloud-init.yaml` from this directory into the VM's cloud-init/user-data field. In the OCI network security list or NSG, allow TCP 80 and 8443 from the internet; restrict TCP 22 to the owner's IP. The VM must have a public IPv4 address.

## 2. Run the setup script

After cloud-init completes, SSH to the VM and reconnect once so the Docker group membership is refreshed. Then:

```bash
git clone --branch feat/oracle-always-free-browser-host https://github.com/ebrahimi1366alireza-tech/AICreativeEarnings.git
cd AICreativeEarnings
bash deploy/cloud-browser/oracle-free/setup.sh
```

The script asks for:
- The exact Supabase Auth owner UUID (not an email or GitHub ID).
- Exact allowed target hostnames, comma-separated.
- An email address for Let's Encrypt certificate notices.

It generates relay and session-encryption secrets locally on the VM, stores them outside the repository with restrictive permissions, requests the IP certificate, starts the relay, checks public HTTPS, enables automatic renewal, and runs a renewal dry-run. Secret values are never printed.

## 3. What this does not do

- It does not alter Worker production secrets/configuration or deploy the Worker.
- It does not merge a pull request or deploy the app.
- It does not log into third-party accounts or reuse any account session.
- It does not activate paid services or create billing-enabled resources.

After the host passes its live preflight, the Worker still needs the matching relay URL, HMAC secret, owner allowlist, and target-host allowlist configured through a separately approved production-secret change. Until then, the host is running but the app is not connected to it.

## Troubleshooting

- If Certbot cannot bind port 80, check OCI ingress rules and ensure no other service uses port 80.
- If the certificate request fails, do not disable TLS verification or use a self-signed certificate.
- If the host preflight reports insufficient RAM/CPU/disk, do not bypass it; stop and reassess the free VM shape.
- Renewal should be checked regularly. IP certificates are short-lived, so a broken renewal timer will quickly make the relay unavailable.
