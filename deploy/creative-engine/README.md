# Self-hosted Creative Engine deployment

These examples prepare a Linux host for the existing single-owner worker. They do not provision a server, install models, create secrets, or change the live app. Keep the worker and inference runtimes on the same host; the worker API remains loopback-only.

## Host layout

- Application checkout: `/opt/ai-creative-earnings`
- Worker environment: `/etc/creative-engine/worker.env` (root-owned, mode `0600`)
- Persistent queue: `/var/lib/creative-engine/queue`
- Encrypted private assets: `/var/lib/creative-engine/assets`
- Worker API: `127.0.0.1:8787`
- HTTPS reverse proxy: Caddy on the same host, forwarding to the loopback API

Create a dedicated account and private data directories:

```sh
sudo useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin creative-engine
sudo install -d -o creative-engine -g creative-engine -m 0700 /var/lib/creative-engine/queue
sudo install -d -o creative-engine -g creative-engine -m 0700 /var/lib/creative-engine/assets
sudo install -d -o root -g root -m 0700 /etc/creative-engine
sudo install -o root -g root -m 0600 /opt/ai-creative-earnings/deploy/creative-engine/worker.env.example /etc/creative-engine/worker.env
```

Edit the environment file on the host. Set the Supabase owner UUID, and generate three independent 32-byte secrets with a secure random generator, for example:

```sh
openssl rand -hex 32
```

Use separate outputs for `CREATIVE_QUEUE_ENCRYPTION_KEY`, `CREATIVE_ASSET_ENCRYPTION_KEY`, and `CREATIVE_WORKER_API_SECRET`. The queue and asset keys protect different data stores; the API secret is shared only with the authenticated app server. Never reuse keys, commit them, print them, or put them in command-line arguments. Back up the queue and asset keys through a separately secured operator process. Losing an encryption key makes its encrypted records unrecoverable.

## Install the worker service

Copy `creative-engine-worker.service.example` to `/etc/systemd/system/creative-engine-worker.service`. Confirm the checkout path, Node.js path, account, and environment file match the host. Then:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now creative-engine-worker
sudo systemctl status creative-engine-worker
```

The unit uses a dedicated unprivileged account, restrictive filesystem permissions, a private temporary directory, no privilege escalation, and writable access only to the queue and asset directories. It also limits process count and open file descriptors, hides most of `/proc`, and blocks changes to host/kernel settings. It does not enable a network listener on a public interface. Do not add `PrivateNetwork=true`: the worker must reach loopback Ollama/ComfyUI processes and the app server's HTTPS relay.

Before enabling production jobs, run `npm run creative:preflight` as the worker account with the same local runtime environment. Install compatible models and workflows manually only after hardware and commercial-license review. The engine will not download them.

## Enable HTTPS relay

Install Caddy on the same host and copy `Caddyfile.example` into its configuration. Replace `creative-worker.example.com` with a hostname whose DNS points to this host, then validate and reload Caddy. Caddy obtains and renews a publicly trusted TLS certificate; keep ports 80/443 reachable for its certificate flow.

The worker still listens only on `127.0.0.1:8787`. Caddy forwards HTTPS traffic to that loopback listener. Never expose port 8787 directly, and do not configure the worker to bind to `0.0.0.0`. The API requires HMAC signatures, timestamp validation, and replay protection in addition to TLS.

Only after the HTTPS hostname is live and verified should the app server receive `CREATIVE_WORKER_API_URL=https://creative-worker.example.com` and the matching `CREATIVE_WORKER_API_SECRET`. Do not put the app-server secret in the worker's public config, and do not set production secrets or deploy the app as part of this example.

## Operational boundaries

- One configured Supabase owner per worker process; multi-owner and multi-host coordination are not implemented.
- The queue and asset directories must be on persistent local storage with private permissions.
- Keep host time synchronized; signed API requests outside the allowed clock-skew window are rejected.
- Configure log retention through journald. The worker logs lifecycle counters and sanitized error codes, not prompts, asset bytes, or key material.
- Back up encrypted assets with the built-in backup CLI and transfer bundles over a separately protected channel.
- Key rotation, automatic retries, destructive retention, GPU sizing, and live model/workflow validation remain separate operator tasks.
- No paid API, cloud GPU, paid fallback, automatic model download, or cloud storage is enabled.
