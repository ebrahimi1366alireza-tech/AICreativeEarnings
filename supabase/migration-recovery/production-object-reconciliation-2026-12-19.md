# Production object reconciliation (read-only, 2026-12-19)

Repository: `ebrahimi1366alireza-tech/AICreativeEarnings`
Production Supabase project: `hkbyijbvkymwnsgyoqmm`
PR branch: `feat/design-task-image-executor-2026-12-18`

This document records catalog-only inspection. No production DDL, DML, secret retrieval, queue mutation, Edge Function deployment, model invocation, or external delivery was performed.

## Storage

- `portfolio-assets` exists, private, 1,572,864-byte limit, image-only MIME allowlist.
- `client-deliverables` exists, private, 26,214,400-byte limit, with the existing media/document MIME allowlist.
- `assistant-task-artifacts` does not exist.
- Storage RLS policies for `portfolio-assets` scope upload/read/delete to the authenticated user's first path segment.
- Storage RLS policies for `client-deliverables` scope upload/read/delete to the authenticated user's path and an owned `production_orders` row.
- No authenticated write policy exists in the proposed `assistant-task-artifacts` migration; worker service role is intended to be the only writer.

## Assistant review, manual delivery, and earnings

- `assistant_deliverable_reviews`, `assistant_manual_deliveries`, and `assistant_earnings_ledger` exist.
- Owner-scoped policies exist for review, delivery, and ledger records. The production ledger insert/update policies require `verification_status = 'user_attested_only'` and validate delivery/job ownership.
- Unique indexes exist for one review per owner/job, one manual delivery per owner/job/artifact hash, and one earnings row per owner/delivery.
- Review/delivery serialization triggers are absent. The proposed migration `20261217000100_serialize_assistant_review_delivery_gates.sql` is therefore still outstanding.
- The earnings API verifies that the exact current artifact hash was human-approved and manually delivered before writing the ledger. The ledger explicitly does not claim independent payment verification.

## Creative usage

- `creative_daily_usage` exists with composite primary key `(user_id, usage_date)` and an explicit deny-all direct client policy for `anon` and `authenticated`.
- `reserve_creative_credits`, `release_creative_credits`, and `get_creative_usage` were inspected using `pg_get_functiondef`. Their production bodies match the recovered source definitions; all three are SECURITY INVOKER with empty `search_path`.
- EXECUTE is denied to `anon` and `authenticated`, and granted to `service_role` only.
- Do not replay the archived deny policy or the already-reflected RPC hardening migration.

## Assistant queue and worker RPCs

- Production has the 16,000-byte `assistant_jobs.payload` constraint and the in-app text lifecycle FK/checks.
- `claim_assistant_jobs_with_lease` and `finish_assistant_job_with_lease` exist as SECURITY DEFINER functions with fixed `search_path=pg_catalog, public`; EXECUTE is service-role-only.
- `get_assistant_worker_secret` is SECURITY DEFINER with empty `search_path`; EXECUTE is service-role-only. No Vault secret value was read.
- The active cron job `assistant-jobs-worker` is configured to use the Vault secret and a 120,000 ms HTTP timeout.
- The current schedule is `*/15 * * * *`; this differs from the checked-in cadence migration `20261208192139_assistant_worker_quarter_hour_cadence.sql`, which specifies `*/15 4-15 * * *`. This discrepancy is documented only; the live schedule was not changed.

## Worker rollout gap

- Production Edge Function `assistant-jobs-worker` is ACTIVE at version 68.
- Its deployed file inventory does not include the branch-added modules `research-source-discovery.mjs`, `task-artifact-storage.mjs`, `generated-media-validation.mjs`, and `media-order-resolver.mjs`.
- The branch worker imports those modules and adds private text artifact persistence, public research-source discovery, generated-image signature validation, and hardened media-order resolution.
- Production therefore remains on a partially capable worker and cannot yet be considered fully activated for the PR's text/research artifact lifecycle.

## Release blockers

1. Apply the reviewed database release migrations in a controlled sequence: `20261217000100_serialize_assistant_review_delivery_gates.sql` and `20261217000200_private_assistant_task_artifacts.sql`. These have not been applied.
2. Deploy the reviewed branch worker only after its required schema/storage prerequisites are verified.
3. Verify the worker's required environment configuration without exposing secret values or enabling paid model calls by default.
4. Run provider-backed five-assistant, artifact upload/download, human-review, manual-delivery, and earnings-ledger end-to-end tests only after explicit authorization for any external model usage/cost.
5. Keep opportunity discovery disabled until the in-app earning execution package is complete and explicitly resumed by the owner.

The PR remains draft. No production change or live provider-backed test is authorized by this reconciliation.
