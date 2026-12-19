# Production migration version reconciliation — 2026-12-19

This note records a direct comparison against the read-only production migration history for project `hkbyijbvkymwnsgyoqmm`.

## Confirmed exact source mapping

- Production version: `20261125224125`
- Production name: `harden_creative_usage_rpcs`
- Production statement count: `1`
- Repository source candidate: `supabase/migrations/202611260002_harden_creative_usage_rpcs.sql`
- Result: the complete statement stored in `supabase_migrations.schema_migrations.statements` was retrieved read-only and compared with the candidate file. The SQL text matched exactly, including the SECURITY INVOKER changes, conditional foreign-key creation, privilege revocations, and service-role grants.

The version prefix differs, so this is not an exact filename/version match. It is, however, an exact SQL-source match. Do not apply the candidate as a new migration or modify production migration history; production already records the statement under version `20261125224125`.

## Scope and remaining work

This resolves one of the previously reported production-version source gaps by exact statement comparison. It does not resolve the other unmatched production versions, prove equivalence for same-target candidates, or authorize any production migration, deployment, storage mutation, queue mutation, or model call.

The recovery SQL archive remains archival-only and must stay outside `supabase/migrations/`.
