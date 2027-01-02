# Multi-node free browser Relay architecture

Status: design proposal only. No provider accounts, VPS instances, credentials, billing, DNS, or production configuration have been created.

## Goal

Allow Motor to use multiple independently approved zero-cost browser nodes. The scheduler selects a healthy node with remaining provider-authorized quota, moves new work to the next eligible node when a node's quota is exhausted, and keeps the browser session private and owner-scoped.

This is quota-aware failover, not a method to evade a provider's limits. Each node must be a separately eligible service/account used within its published terms. Do not create duplicate accounts, rotate identities, disguise traffic, or use a service for prohibited proxy/relay workloads.

## Important capacity constraint

Several small free VPS instances do not combine their RAM into one larger Chromium host. Each browser node must independently satisfy the measured runtime resource floor, or run only a separately classified lightweight control-plane service. For the current Relay image, keep the preflight floor at 2 logical CPUs, 8 GiB RAM, and 15 GiB free disk until measured tests justify a change.

Current public no-card offers such as Simafri (0.5 vCPU / 512 MiB) and KmerHosting (1 vCPU / 256 MiB) are not browser nodes. Simafri's published fair-use rules exclude traffic relays, so it must not be used as a browser Relay node. A small node may only be considered for a permitted control-plane task after its terms and security posture are reviewed. Additional candidates checked: GratisVPS advertises 2 vCPU / 2 GiB RAM for one year, which is below the current browser floor; VPSFree.io's free offer is 1 vCPU / 192 MiB for 10 days with sponsor renewal; TheUltraHost is student-verified and advertises 1 shared vCPU / 1 GiB RAM. None currently qualifies as a browser node. AlaVPS advertises 2 vCPU / 8 GiB, but its Acceptable Use Policy says the server may not be used as an application server, so it is excluded unless the provider gives explicit written permission for this Relay workload.

## Components

1. Node registry: owner-controlled list of providers, endpoint, provider/account identity, region, resource class, allowed workload, daily/monthly quota, reset timezone, and expiry. Secrets are stored separately in the platform secret store; never embed secrets in the registry JSON or repository.
2. Quota ledger: durable per-node counters with provider reset boundaries, last verified usage, reserved units, and a conservative safety margin. Unknown or stale quota state means the node is ineligible, not unlimited.
3. Health and eligibility monitor: signed HTTPS health checks, certificate validation, provider status, resource headroom, persistent-volume availability, and terms/eligibility flags.
4. Scheduler: deterministic selection among eligible nodes (least-used or round-robin with quota reservation). It must reserve quota atomically before dispatch and release unused reservation only when safe.
5. Encrypted session vault: one canonical owner/provider/account-scoped encrypted checkpoint store, separate from ephemeral browser processes. A node restores a checkpoint only after acquiring an exclusive owner/session lease.
6. Audit trail: record node ID, quota decision, job ID, lease result, and outcome. Never log cookies, session archives, encryption keys, relay secrets, page contents, or full sensitive URLs.

## Dispatch and failover rules

- Select only a node whose provider terms explicitly permit the workload, whose quota has been checked recently, and whose resource/persistence checks pass.
- If a node reports a machine-readable quota_exhausted response before accepting a job, mark it unavailable until its documented reset and select the next eligible node.
- If health checks fail before dispatch, try the next eligible node.
- Never replay a browser task after an ambiguous timeout, connection loss after POST, or partial execution. The task may already have run. Mark it outcome_unknown, reconcile by command ID/audit state, and require safe recovery before another node can execute it.
- Never run the same owner/session on two nodes concurrently. Use an atomic, expiring lease and fence stale workers.
- On a node change, close/checkpoint the old browser context, encrypt and authenticate the archive, transfer only the encrypted archive over authenticated HTTPS, and restore it on the new node. Do not attempt to migrate live Chromium memory or copy plaintext profiles.
- If checkpointing or restore fails, stop. Do not start a blank profile or silently lose the authenticated session.
- A node's quota exhaustion must not trigger account creation, paid upgrade, payment method entry, paid fallback, or an attempt to bypass provider limits.
- If all eligible nodes are exhausted or unhealthy, queue the job and report that no free capacity remains.

## Daily quota accounting

Provider limits are not interchangeable. Record each provider's actual unit (CPU seconds, request count, bandwidth, active minutes, or task count), reset time and timezone, and whether paused time/storage consumes quota. Do not assume a quota resets at UTC midnight. Keep a safety margin and stop before the provider hard limit. A manual or provider API usage reading must confirm reset before counters are rolled into a new period.

## Security requirements

- HTTPS only, pinned/validated hostnames, signed requests, replay-resistant nonces, strict owner allowlists.
- Separate relay HMAC secret and session encryption key per node; rotate without exposing either to browser clients.
- Session encryption keys are versioned and managed independently from node instances.
- Provider credentials remain in approved secret storage, not source code, app logs, or task payloads.
- Strict read-only browser policy and existing per-job explicit approval remain mandatory.
- Nodes are not trusted merely because they are free. Review provider terms, data location, retention, administrative access, and deletion procedures before storing any session data.

## Rollout gates

1. Build registry schema and validation; reject unknown providers and malformed quotas.
2. Add a deterministic scheduler with unit tests for quota exhaustion, reset boundaries, stale usage, and concurrent reservations.
3. Add explicit relay-side quota response semantics and prove that quota_exhausted is returned only before task execution begins.
4. Add session checkpoint/restore across two synthetic nodes with owner isolation and crash-recovery tests.
5. Run synthetic failover tests, including ambiguous POST timeout, lease expiry, key mismatch, quota reset, and all-nodes-exhausted cases.
6. Review a real provider's terms and verify its no-cost eligibility. Provision only after explicit approval. Never move real sessions until every acceptance test passes.

## Current decision

Proceed with the architecture and synthetic tests first. Do not configure Simafri or KmerHosting as browser nodes: their published resources are far below the current Chromium floor, and Simafri explicitly excludes traffic relays. Do not use multiple undersized VPS as if their memory were pooled. Continue searching for at least two independently eligible nodes that each meet the runtime floor, or redesign the browser execution workload and prove a lower per-node floor with benchmarks before changing preflight.