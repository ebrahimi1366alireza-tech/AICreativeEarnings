# OmniRoute local model gateway

Status: **deployment recipe added; not yet running or connected to a provider.**

OmniRoute is an MIT-licensed, self-hostable OpenAI-compatible gateway. It can route requests across provider connections and fall back when a connected provider is rate-limited. The gateway itself does not grant free inference: provider accounts, API keys, regional eligibility, quotas, and terms remain separate.

Upstream: https://github.com/cheaper-inference/OmniRoute  
Pinned image: `cheaperinference/omniroute:3.8.56`  
License: MIT (verify upstream release/license again before upgrading).

## Start locally

Requirements: Docker Engine with the Compose plugin, and a machine that can remain online while the gateway is needed.

```bash
docker compose -f docker-compose.omniroute.yml pull
docker compose -f docker-compose.omniroute.yml up -d
docker compose -f docker-compose.omniroute.yml ps
```

The service binds only to `127.0.0.1:20128`, not the public network. Persistent state is stored in the Docker volume `omniroute-data`.

Open the local dashboard at `http://127.0.0.1:20128`. Create a gateway API key in the dashboard and connect only provider accounts whose current API terms, free quota, country availability, and privacy terms have been checked. Never commit the gateway key or provider keys.

## Zero-cost guardrails

- Do not add a payment method, paid provider, trial credit, or auto-top-up.
- Do not use a provider unless its current API allowance is verified as free for this account and region.
- Configure a strict free-only/subscription-only route (for example, OmniRoute's `auto/subscription` mode where supported); do not use `auto/thrifty`, which may route to billed models.
- If no verified free route is available, pause the maintenance task. Do not silently fall back to paid inference.
- Do not route identity/KYC records, wallet secrets, credentials, production database contents, or other private user data through this gateway.

## Connect a compatible client

After creating a gateway API key and connecting an eligible provider, use:

- Base URL: `http://127.0.0.1:20128/v1`
- API key: the locally generated OmniRoute key
- Model: a verified free-only combo/model configured in the OmniRoute dashboard

Do not put these settings into Vercel production until the gateway is hosted on a trusted, persistent server with HTTPS, authentication, access controls, monitoring, and an explicit privacy review. A localhost service on a developer machine is not reachable by Vercel serverless functions or GitHub-hosted runners.

## Stop / remove

```bash
docker compose -f docker-compose.omniroute.yml down
```

To also delete the persistent gateway database and connections (irreversible):

```bash
docker compose -f docker-compose.omniroute.yml down -v
```

## What is and is not complete

- [x] Repository deployment recipe with a pinned image tag and localhost-only binding.
- [x] Documentation of free-only routing and privacy boundaries.
- [ ] Docker image pull/start and health test on a persistent host.
- [ ] Provider account setup and quota verification.
- [ ] Connect the maintenance agent to the gateway.
- [ ] Verify a real request uses only a confirmed free route.

The unchecked items require a running host and provider access. No provider accounts, credentials, billing, or production configuration were changed by this repository change.
