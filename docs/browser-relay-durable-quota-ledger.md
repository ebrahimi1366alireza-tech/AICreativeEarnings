# Browser Relay durable quota ledger

This is the database foundation for the multi-node free Relay scheduler. It does not provision a node, enable a provider, or dispatch browser work.

## Safety model

- Node snapshots are server-managed and contain only provider permission, health, resource, quota, endpoint, and policy metadata. Do not store HMAC keys, API tokens, cookies, browser profiles, or session archives here.
- The quota tables live in `public` only so the Worker can reach them through Supabase PostgREST. RLS is enabled, all privileges are revoked from `PUBLIC`, `anon`, and `authenticated`, and only `service_role` receives table grants. Implementation functions live in the unexposed `private` schema. Narrow PostgREST wrappers in `public` are `SECURITY INVOKER` and executable only by `service_role`.
- Reservation is serialized by both a per-node row lock and an idempotency-key advisory lock. A stable key can never reserve twice or be reused for different work.
- A node is rejected unless free-tier status, explicit provider permission, HTTPS endpoint, health freshness, minimum resources, persistent encrypted restore, and current quota snapshot are all verified.
- Quota safety margin is deducted before a reservation. Provider-reported usage is never reset locally.
- `reserved` and `ambiguous` reservations count against quota. `consumed` reservations continue to count until a newer provider quota snapshot is recorded. Ambiguous execution must never be replayed automatically.
- No paid route, account rotation, or quota-circumvention path exists.

## Current implementation boundary

This migration adds the durable atomic ledger RPC, but the Worker does not yet populate authoritative node snapshots or call the RPC before Relay dispatch. The existing in-memory scheduler remains a planner. Do not claim multi-node dispatch is active until the Worker integration, provider snapshot ingestion, preview-database tests, and synthetic two-node end-to-end test are complete.

## Verification required before production

1. Generate and review the migration with the pinned Supabase CLI.
2. Apply it only to an isolated Supabase preview branch first, never directly to production.
3. Run SQL tests for concurrent same-key reservation, concurrent different-key reservations on one node, quota exhaustion, stale snapshots, reset confirmation, idempotent retries, and ambiguous task outcomes.
4. Run Supabase security and performance issues/advisors; confirm the private schema is not exposed, the quota tables have no client grants, and no execute grants exist for `anon` or `authenticated`.
5. Wire Worker snapshot ingestion and reservation/finalization. Browser task dispatch must occur only after a durable reservation succeeds.
6. Keep production deployment and live browser-node provisioning separately gated.

The migration is intentionally not applied to the connected production project by this change.
