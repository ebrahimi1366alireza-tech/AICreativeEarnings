# Persistent self-hosted browser relay

This deployment target is separate from Vercel and Supabase Edge Functions. It is a self-hosted HTTPS relay for the assistant worker, with a Playwright Chromium runtime and an encrypted owner-scoped session vault. It is a deployment template, not a provisioned or currently running host.

## Requirements

- A Linux host you control with Docker Engine and the Docker Compose plugin. The current preflight requires at least 2 CPU, 8 GiB RAM, and 15 GiB free disk.
- A DNS hostname and trusted TLS certificate for the relay.
- A stable persistent private disk for the encrypted session vault and replay nonce store.
- A 32-byte random relay HMAC secret and a separate 32-byte AES session key.
- Explicit owner UUID and exact public hostname allowlists.
- An approved hosting/account eligibility review. No provider, billing account, VPS, domain, paid service, or recurring spend is selected or authorized by this repository change.

## Prepare secrets on the host

Keep all secret material outside the repository. Create a private directory and generate separate secrets:

```sh
sudo install -d -m 0700 /etc/ai-creative-browser
openssl rand -hex 32 | sudo tee /etc/ai-creative-browser/relay-secret >/dev/null
openssl rand -base64 32 | sudo tee /etc/ai-creative-browser/session-key-v1 >/dev/null
sudo chown root:10001 /etc/ai-creative-browser/relay-secret /etc/ai-creative-browser/session-key-v1
sudo chmod 0440 /etc/ai-creative-browser/relay-secret /etc/ai-creative-browser/session-key-v1
```

Place the TLS certificate chain and matching private key in the same protected directory. Keep the parent directory mode at 0700 so host users cannot traverse it; set the mounted files to mode 0440 and group 10001 because the relay runs as UID 10001; the host preflight rejects world-readable or writable secret files. Do not paste keys into chat, commit them, or put them in container environment values. The Compose file mounts these files as Docker secrets.

Copy `deploy/cloud-browser/.env.example` to `deploy/cloud-browser/.env`, replace the placeholder owner UUID and example hostnames, and set the absolute paths to the four secret/certificate files. Keep `.env` local and untracked.

## Start and inspect

From the repository root:

```sh
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/relay.compose.yml up -d --build
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/relay.compose.yml ps
docker compose --env-file deploy/cloud-browser/.env -f deploy/cloud-browser/relay.compose.yml logs --tail=100 browser-relay
```

The service listens on HTTPS port 8443. The relay uses a signed request protocol, exact owner/host allowlists, DNS-pinned public destinations, replay-resistant nonces, and read-only GET/HEAD page traffic. It does not expose Chrome DevTools Protocol (CDP) or a remote desktop port.

The container runs as UID 10001 with a read-only root filesystem, dropped Linux capabilities, no-new-privileges, a bounded process count, a tmpfs runtime profile, and a persistent named volume for encrypted session archives and replay nonces. The relay and session encryption keys are mounted as secrets, not environment values. Chromium receives only a minimal environment allowlist. On SIGTERM/SIGINT, the relay checkpoints encrypted sessions before closing HTTPS; failed checkpoints are retried with backoff while the listener remains available. Compose grants a two-minute stop grace period.

## Worker integration status

The worker-side adapter and relay receiver are implemented and covered by automated tests. The receiver still needs to be installed on an actual host. The matching relay URL and HMAC secret on the worker are not configured. No Supabase migration, Production secret, or Production deployment was performed as part of the interactive onboarding merge.

Before connecting the worker, verify the host's TLS endpoint, restart recovery, persistent volume, DNS/SSRF protections, owner isolation, and session restore with a synthetic test account. Only then consider a separately approved Production configuration change.

## Safety and cost boundary

The relay is read-only. It does not click, submit forms, upload/download files, solve CAPTCHA/OTP, perform KYC, accept terms, pay, connect wallets, or deliver work externally. Human-only authentication and approval boundaries remain in force.

No paid host, plan upgrade, domain purchase, paid browser, or recurring expense may be activated without the owner's explicit approval. Google Cloud's Always Free `e2-micro` provides 1 GiB RAM and 0.25 sustained vCPU in supported US regions, which fails this host's 8 GiB / 2 CPU preflight; its Free Tier also requires a Cloud Billing account. GitHub Free personal accounts include 120 Codespaces core-hours and 15 GB-months storage per month, so a 2-core Codespace can run for at most 60 active hours in that monthly allowance and is not a permanent 24/7 host. See [Google Cloud Free Tier](https://docs.cloud.google.com/free/docs/free-cloud-features), [E2 machine specifications](https://docs.cloud.google.com/compute/docs/general-purpose-machines), and [Codespaces billing](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces). A GitHub Actions container test is not an always-on host and does not establish 24/7 uptime. If no eligible zero-cost host exists, keep the relay unconfigured rather than silently switching to paid infrastructure.

## Zero-cost host screening — 2027-01-02

A fresh review found no provider that can currently be accepted as the permanent Relay host under the project's no-payment rule and minimum 2 CPU / 8 GiB RAM requirement:

- [AlaVPS](https://alavps.com/vps.html) advertises 2 vCPU, 8 GiB RAM, 128 GiB NVMe, and no card. However, its own pages conflict: one calls the tier ongoing while its pricing/FAQ describes a promotional period typically lasting 1–3 months. Independent user reports describe orders remaining pending and low trust signals. Treat this as unverified and do not submit identity/address data or rely on it for production until an actual instance is provisioned and the terms are reconciled. References: [AlaVPS free VPS page](https://alavps.com/vps.html), [Trustpilot reviews](https://www.trustpilot.com/review/alavps.com), [ScamAdviser assessment](https://www.scamadviser.com/check-website/alavps.com), [Gridinsoft assessment](https://gridinsoft.com/online-virus-scanner/url/alavps-com).
- [GratisVPS](https://gratisvps.net/) advertises no-card access but only 2 vCPU / 2 GiB RAM for one year, below the Chromium host memory requirement and not permanent.
- [FreeVPS community project](https://freevps.org/) requires an established forum account and community participation; its standard allocation is 1 shared CPU core and 1 GiB RAM (up to 2 GiB by justification), with no SLA and possible reclamation. It is not suitable for the current Relay requirement.
- [Simafri Free VPS](https://www.simafri.com/en/free-vps/) is no-card and has no fixed expiry while its attribution remains, but offers only 0.5 vCPU and 512 MiB RAM, so it cannot run this Chromium Relay.
- The existing Vercel team is on Hobby. The only named sandbox currently listed under the app project is stopped and configured for 1 vCPU / 2 GiB RAM; it is not a viable Relay host. It was inspected read-only and was not resumed.

Do not lower the Relay's resource preflight just to fit an undersized free tier. Keep the Relay unconfigured until a host passes the resource, persistence, network, security, eligibility, and zero-cost checks. A marketing claim is not proof of an available instance or a durable free entitlement.


## Freestyle Free VM evaluation — 2027-01-02

Freestyle is a newly identified candidate for bounded browser compute, but it is **not accepted as the permanent Relay host** under the current requirements:

- The official documentation lists the Free plan at $0, with hard monthly allowances of 200 vCPU-hours, 400 GiB-memory-hours, 60,000 GiB-storage-hours, and 50 GB transfer. Exceeding a Free allowance pauses the VM rather than billing overage. See https://www.freestyle.sh/docs/vms/pricing-and-limits.
- At the Relay's current 4 vCPU / 8 GiB default VM size, the CPU and memory allowances each permit at most 50 hours of running time per month. This is useful for occasional testing or scheduled tasks, not continuous 24/7 availability.
- Freestyle's detailed documentation currently says Free supports persistent VMs, but its public pricing page says persistent VMs and persistent snapshots are unavailable on Free. Treat this contradiction as unresolved until the provider confirms the Free account's actual entitlement. See https://www.freestyle.sh/pricing and https://www.freestyle.sh/docs/vms/pricing-and-limits.
- The detailed lifecycle documentation says paused VMs preserve memory and files, inbound traffic resumes an idle-paused VM, and persistent stopped VMs can be started again. Its VM docs also describe free `style.dev` HTTPS domains and TLS routing. This suggests an on-demand Relay design: leave the VM paused between jobs, wake it on authenticated traffic, and stop it again after idle. It is not 24/7 active compute, and wake latency and TLS routing behavior still need a live acceptance test. See https://www.freestyle.sh/docs/vms/lifecycle and https://www.freestyle.sh/docs/vms.
- Free-plan limits allow up to 4 vCPU, 8 GiB RAM, and 32 GB disk per VM, which matches the current Relay preflight. At 4 vCPU / 8 GiB, the monthly CPU and RAM allowances each cap active runtime at about 50 hours. Paused time does not reserve compute, but saved disk still consumes the plan's saved-resource budget.
- The official docs state that adding a payment card triggers a $1 verification charge followed by a refund. No card should be added. Do not create an account, provision a VM, or connect billing without separate user authorization.

Decision: retain Freestyle as a **conditional on-demand Relay candidate**, not an always-on host. The architecture could offer an HTTPS endpoint that wakes a paused VM for browser tasks, subject to confirmation that Free accounts really receive persistent VMs, that account creation works without a payment card, and that the domain/TLS wake path works reliably. Do not create an account, provision a VM, or connect credentials until separately authorized. Do not add a card, upgrade, or allow paid overage. If persistence is unavailable on Free, reject this provider for session-vault hosting.


### Freestyle runtime safety cap

If Freestyle is ever separately approved and the Free persistence entitlement is confirmed, configure an explicit provider-side runtime ceiling as a second line of defence. At 4 vCPU / 8 GiB, the Free allowance is mathematically limited to 50 running hours per month by both the CPU and memory pools. Do not consume the entire allowance: target at most 45 hours (162,000 seconds) per monthly allowance period, leaving a 10% margin for measurement, retries, and operational uncertainty. The remaining 5 hours are not a usable reserve for routine work.

Freestyle exposes `idleTimeoutSeconds`, `maxRunSeconds`, and `maxRunTotalSeconds`. The lifecycle documentation says `maxRunSeconds` pauses a VM after the configured duration of one run, while `maxRunTotalSeconds` pauses it after the configured cumulative running time across all runs. Use a short per-run cap and a cumulative cap, for example:

```js
await vm.update({
  idleTimeoutSeconds: 600,
  maxRunSeconds: 60 * 60,
  maxRunTotalSeconds: 45 * 60 * 60,
});
```

The cumulative field does not automatically reset each month. Keep a durable usage ledger and only extend its cumulative ceiling after the provider's monthly allowance has reset and the account usage has been checked. For example, the cumulative ceiling may advance from 45 hours to 90 hours after the first full reset, never by blindly resetting the counter. If usage data is unavailable, ambiguous, or close to the hard limit, leave the VM paused. Do not configure any paid overage, auto-upgrade, or payment method. This is a documented configuration proposal only; no Freestyle account, VM, SDK credential, or production configuration has been created.

### On-demand Relay acceptance plan

1. Verify the Free account can be created without a card; stop immediately if card entry is required.
2. Confirm the dashboard/API explicitly shows persistent VM entitlement on Free before provisioning anything.
3. Create only a disposable synthetic-test VM after approval; do not place real user sessions in it initially.
4. Verify the free HTTPS domain, edge wake-on-request, pause/resume, and persistent disk after a cold stop/start.
5. Measure boot/wake latency and count actual CPU, RAM, storage, and transfer usage. Set a hard stop policy before the free monthly compute allowance is reached.
6. Only after all synthetic acceptance checks pass, consider a separately approved migration of the encrypted Relay vault. Never upload plaintext browser profiles or reuse the test encryption key.
