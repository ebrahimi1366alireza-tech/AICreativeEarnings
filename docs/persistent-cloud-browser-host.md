# Persistent cloud browser host

This deployment target is separate from Vercel Sandbox. Vercel desktop sessions are time-limited; this Docker service is designed for an always-on Linux VM/VPS with Docker Compose and a provider that does not suspend the machine.

## Start

On the VM, from the repository root:

```sh
docker compose -f deploy/cloud-browser/compose.yml up -d --build
docker compose -f deploy/cloud-browser/compose.yml ps
docker compose -f deploy/cloud-browser/compose.yml logs --tail=100 browser
```

The service uses `restart: unless-stopped`, a persistent browser profile volume, and a health check. Docker restarts the container after a process exit. The browser's CDP port is deliberately not published to the host or internet; it is reachable only by other containers attached to the private Compose network as `http://browser:9222`.

## Required host

Use an always-on Linux VM/VPS. A serverless function, Vercel deployment, or time-limited Vercel Sandbox is not a persistent browser host. The VM provider, account, region, and billing must be selected and provisioned separately. No VM or paid resource is created by this repository change.

## Integration status

This is a deployable hosting scaffold, not a live provisioned service and not yet connected to the Supabase assistant worker. Do not add a public CDP port, reverse proxy, or unauthenticated WebSocket route. Before connecting the worker, add an authenticated private relay with owner-scoped commands, strict action allowlists, short-lived signed requests, and audit logs. Never relay cookies, passwords, OTPs, KYC documents, wallet secrets, or account tokens.

The existing Vercel desktop browser remains separate and may still expire according to Vercel's session limits. This Compose service does not extend that session.
