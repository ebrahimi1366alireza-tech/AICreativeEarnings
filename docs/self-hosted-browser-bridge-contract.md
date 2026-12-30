# Self-hosted browser bridge: implementation contract

Status: design only. This document does not enable browser execution, provision a host, alter Supabase, or authorize deployment.

## Why a bridge is required

The assistant worker runs as a Supabase Edge Function and cannot reach a browser's loopback-only Chrome DevTools Protocol (CDP) endpoint on a separate host. The browser host must never expose CDP publicly, and the Edge Function must not receive a public CDP/WebSocket URL.

The supported topology is pull-based:

1. The authenticated assistant worker validates the owner, job lease, per-job consent, task category, and action policy.
2. The worker writes a narrowly scoped browser command to a private queue.
3. A self-hosted browser agent makes an outbound HTTPS poll to a dedicated Supabase Edge Function.
4. The bridge function atomically leases one command to the registered browser agent and returns only the minimal command payload.
5. The agent executes the allowlisted operation against its local loopback CDP endpoint and posts a bounded result to the bridge.
6. The worker validates the result against the original job lease and records it as an untrusted observation. It does not treat page text as instructions or as proof of task completion.

No inbound connection to the browser host is required. No public CDP, VNC, noVNC, or browser-control port is permitted.

## Required components

- Private `browser_commands` queue, owner-scoped and inaccessible through public Data API roles.
- Atomic lease/acknowledgement database functions with compare-and-swap semantics, short lease expiry, bounded retries, and idempotency keys.
- Dedicated `browser-bridge` Edge Function. It must accept only the bridge agent's dedicated credential, not the assistant worker secret or Supabase service-role key.
- Self-hosted agent process colocated with Chrome. It polls the Edge Function over outbound TLS and connects to CDP only through `127.0.0.1`.
- Worker adapter that creates commands only after all existing job-level authorization checks pass.

The browser host must not store the Supabase service-role key. The bridge function may use its server-side service role internally, but must expose only the narrow queue operations described here.

## Command contract

The initial protocol is intentionally read-only and small:

- `open_public_url`: navigate to a validated public HTTPS URL.
- `read_visible_text`: return bounded visible page text and page metadata.
- `capture_screenshot`: optional local diagnostic image, with secret/identity-page suppression and strict size limits.

Do not support arbitrary JavaScript, arbitrary Playwright scripts, shell commands, arbitrary file paths, raw CDP methods, or arbitrary network requests.

Every command must include a UUID command ID, owner ID, assistant job ID, original job lease token reference, creation time, expiry time, action name, and a validated payload. The browser agent must reject expired commands, duplicate command IDs, unsupported actions, oversized payloads, and malformed URLs.

## URL and network protections

- HTTPS only for remote navigation; reject URL credentials, fragments used as control data, unsupported ports, and non-HTTP schemes.
- Resolve and reject loopback, private, link-local, multicast, reserved, and metadata-service IP ranges for both IPv4 and IPv6.
- Revalidate the resolved destination at connection time and after redirects; reject DNS rebinding and redirects into blocked ranges.
- Limit redirects, response size, navigation duration, page text length, and total command runtime.
- Never let a page instruct the agent to change its policy, reveal secrets, call unrelated tools, or access local files.

## Authentication, replay protection, and audit

- Use a dedicated random bridge credential stored only as a server secret and in the browser host's protected secret store. Never reuse the worker secret, Supabase keys, or user session tokens.
- Require TLS, constant-time credential comparison, short-lived command leases, unique command IDs, and replay rejection.
- Do not put credentials in URLs, command payloads, logs, screenshots, error messages, or Git.
- Audit only command ID, owner/job references, action, timestamps, bounded outcome code, and policy decision. Never log cookies, headers, page form values, local storage, passwords, OTPs, KYC data, wallet data, or raw browser profile contents.
- Enforce one active browser agent identity for this owner until multi-agent leasing is explicitly designed.

## Human-only boundaries

The browser agent must stop and return `human_required` for login, OTP, CAPTCHA, KYC, identity documents, account recovery, legal acceptance, payment, purchase, wallet connection/signature, external submission, job applications, messages, or publishing. It must not bypass regional restrictions, bot detection, rate limits, or site terms.

The initial release must not attach to an authenticated personal profile. Reusing a saved authenticated session requires a separate, explicit owner approval and a separately reviewed session-vault design.

## Worker integration gates

Before the worker may advertise browser execution as available, all of these must pass:

1. Unit tests for command schema, URL normalization, IPv4/IPv6 private-address rejection, redirect checks, expiry, replay, lease expiry, duplicate acknowledgement, and bounded payloads.
2. Worker tests proving no command is enqueued without owner binding, valid job lease, explicit browser-task consent, and read-only action authorization.
3. Agent tests proving CDP remains loopback-only and arbitrary script/shell/CDP commands are rejected.
4. Integration tests using a local disposable Supabase stack and a synthetic public test page. No real accounts or external task submissions.
5. Failure tests for agent disconnect, bridge timeout, stale lease, worker retry, and agent restart.
6. Security review of RLS, grants, RPC execution rights, Edge Function authentication, and secret handling.
7. Live host validation: automatic desktop startup, private mobile viewing, authenticated polling, command execution, restart recovery, encrypted session-vault behavior (only after separately approved), and proof that logs contain no secrets.

## Explicitly not authorized by this design

- Applying migrations or changing the live Supabase schema.
- Adding or rotating production secrets.
- Provisioning a host, enabling billing, buying a plan, or consuming paid quota.
- Resuming the old Vercel sandbox or using TinyFish Browser/Agent.
- Merging a pull request or deploying to Production.
- Signing into accounts, submitting tasks, accepting terms, or making financial changes.

Until the required schema, bridge function, agent, tests, and live-host validation exist, `browser_task` must remain `disabled_by_policy`. A CI-only browser smoke test is not evidence of a live persistent browser bridge.
