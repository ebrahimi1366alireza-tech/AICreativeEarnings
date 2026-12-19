# Supabase production migration reconciliation — 2026-12-17

## Scope and safety

This is a read-only reconciliation record for project `hkbyijbvkymwnsgyoqmm`. It is not an instruction to apply migrations.

- No production migration, schema write, Storage write, Edge Function deployment, or Vercel deployment was performed.
- Do not run `db reset`, `migration repair`, blanket `db push`, or mark migrations applied merely to make the version lists match.
- Preserve all existing production rows, policies, buckets, and scheduled jobs.
- Keep opportunity discovery disabled and do not enqueue or execute real earning tasks.

## Snapshot

The production migration API reported 43 applied versions, with latest version `20261216203713` (`in_app_text_task_lifecycle`). The repository `main` tree at commit `4293b042d125c689fa3960510dca1fc82ed6fbfa` contains 26 migration files.

The version/name inventories are not a one-to-one match. Several repository migrations appear to consolidate or rename older production changes, while production includes versions that do not exist as files in the current repository tree. Therefore, timestamp ordering alone cannot establish whether a source migration's SQL is already represented in production.

## Production migration history (read-only API result)

```text
20261123103328 create_ai_creative_earnings_core
20261123103335 tighten_function_permissions_and_index_foreign_key
20261123125232 add_user_workspace_sync
20261125090327 verification_handoffs
20261125183432 optimize_verification_handoffs_policies_and_indexes
20261125183857 private_portfolio_storage
20261125224103 creative_daily_usage_20261126
20261125224125 harden_creative_usage_rpcs
20261125224157 deny_client_usage_table_access
20261128124449 assistant_durable_background_queue
20261128124532 schedule_assistant_queue_worker
20261128124721 limit_assistant_job_payload_size
20261129004708 allow_existing_assistant_job_model_consent
20261129004749 allow_legacy_assistant_jobs_model_consent
20261129010801 allow_legacy_successful_jobs_consent
20261129112952 assistant_consents
20261204011211 social_oauth_storage
20261204012304 social_oauth_owner_scoped_rpcs
20261204012739 social_oauth_disconnect
20261204013005 social_oauth_policy_annotations
20261204192928 social_connections_safe_metadata_rpc
20261204193355 social_connections_metadata_invoker
20261206005641 social_oauth_connection_stack
20261206041549 create_social_analytics_daily
20261207064333 assistant_worker_hourly_armenian_daytime
20261208053629 human_verification_handoffs
20261208064151 add_phone_verification_handoff_type
20261208142410 prioritize_opted_in_assistant_jobs
20261208192139 assistant_worker_quarter_hour_cadence
20261209032550 push_notification_devices
20261210003243 assistant_jobs_scheduled_discovery_dedupe
20261210003703 social_analytics_rls_explicit_deny_and_initplan
20261213012013 assistant_worker_24h_cadence
20261213221317 job_bound_human_checkpoint_resume
20261213221319 assistant_deliverable_human_reviews
20261213221321 assistant_manual_delivery_earnings
20261213221322 enforce_owner_bound_deliverable_ledger
20261213225614 allow_text_asset_uploads
20261214040027 harden_human_handoff_owner_and_status
20261214040037 assistant_job_lease_checkpoint_cas
20261214040041 revoke_user_triggered_job_resume
20261214040046 bind_active_handoff_to_current_checkpoint
20261216203713 in_app_text_task_lifecycle
```

## Repository migration files on main

```text
202611260001_creative_daily_usage.sql
202611260002_harden_creative_usage_rpcs.sql
20261129004708_allow_existing_assistant_job_model_consent.sql
20261129004749_allow_legacy_assistant_jobs_model_consent.sql
20261129190000_assistant_consents.sql
20261206210000_social_oauth_connection_stack.sql
20261207064333_assistant_worker_hourly_armenian_daytime.sql
202612080001_human_verification_handoffs.sql
20261208064151_add_phone_verification_handoff_type.sql
20261208142500_prioritize_opted_in_assistant_jobs.sql
20261208192139_assistant_worker_quarter_hour_cadence.sql
202612100001_assistant_jobs_scheduled_discovery_dedupe.sql
202612100002_social_analytics_rls_explicit_deny_and_initplan.sql
20261210130000_private_client_deliverables.sql
20261213000000_assistant_worker_24h_cadence.sql
202612130001_job_bound_human_checkpoint_resume.sql
202612130002_assistant_deliverable_human_reviews.sql
202612130003_assistant_manual_delivery_earnings.sql
202612130004_enforce_owner_bound_deliverable_ledger.sql
202612140001_allow_text_asset_uploads.sql
202612140002_harden_human_handoff_owner_and_status.sql
202612140003_assistant_job_lease_checkpoint_cas.sql
202612140004_revoke_user_triggered_job_resume.sql
202612140005_bind_active_handoff_to_current_checkpoint.sql
20261217000100_serialize_assistant_review_delivery_gates.sql
20261217000200_private_assistant_task_artifacts.sql
```

## Read-only schema observations

The production policy snapshot showed:

- `assistant_deliverable_reviews` has owner-scoped SELECT, INSERT, and UPDATE policies.
- `assistant_manual_deliveries` has an INSERT policy that requires an owner-matching job and a matching review with `decision = 'approved_for_manual_delivery'`.
- The current `Users consent to model processing for own assistant jobs` UPDATE policy checks owner, `review_required`, successful result, consent-required model state, and the external-processing flag. Its visible predicate does not include an approved-review or manual-delivery existence guard. Do not assume the newer source-side serialization guard is live in production.
- A prior read-only bucket check found no `assistant-task-artifacts` bucket or corresponding read policy.
- The deployed `assistant-jobs-worker` was previously observed at version 68 and did not contain the new private artifact persistence helper.

These observations are point-in-time evidence, not a guarantee that no other production objects exist.

## Source migrations not yet confirmed in production

The following source migrations are absent from the production version list and must remain unapplied until the history and schema are reconciled:

- `20261217000100_serialize_assistant_review_delivery_gates.sql`
- `20261217000200_private_assistant_task_artifacts.sql`

The exact historical SQL source for production version `20261216203713` (`in_app_text_task_lifecycle`) has been restored to `supabase/migrations/20261216203713_in_app_text_task_lifecycle.sql` from repository commit `52f772ba86d6d041c68079a701a31d3e444b9d6e`. The exact historical source for production version `20261208192139` (`assistant_worker_quarter_hour_cadence`) has likewise been restored under its production version filename; the later renamed `20261208200000` file was removed to avoid a duplicate migration on fresh environments. Source recovery resolves the missing-file problem, but does not by itself prove that the live production schema has no drift or authorize applying any migration.

## Safe reconciliation procedure

1. Export and retain a fresh production migration-version list and read-only schema snapshot.
2. Recover the SQL for every production version that has no exact repository filename. Do not reconstruct SQL from migration names.
3. Compare each production migration's SQL effects against the current repository migration files and actual schema objects. Record exact equivalences, partial equivalences, and unresolved differences separately.
4. For each repository migration absent from production history, inspect its SQL and check whether its effects already exist. A missing history row does not prove the schema change is absent.
5. Produce a reviewed mapping with one status per migration: exact match, equivalent under a different version, partially present, absent, or unresolved.
6. Only after the mapping is complete, prepare a narrowly scoped, non-destructive execution plan. Any production write, migration-history repair, or deployment requires a separate explicit approval.
7. Before deploying the worker, confirm the private bucket and owner-scoped read policy exist, verify the active-lease guard, and run an owner-isolated test with no external delivery.
8. Keep real opportunity discovery and paid-task execution paused until the entire task lifecycle passes controlled end-to-end verification.

## Current release decision

**Production activation is blocked.** Source-side changes and CI success do not establish production readiness. The migration history is not reconciled, the private artifact bucket is not confirmed present, and the worker deployment is not updated. No real opportunity or paid task may be started.


## Follow-up verification (2026-12-17)

A second read-only production query checked the exact database objects introduced by the two pending source migrations:

| Object | Production result |
|---|---|
| `public.guard_assistant_deliverable_review_delivery_race()` | absent |
| `public.guard_assistant_manual_delivery_review()` | absent |
| `assistant_review_delivery_race_guard` trigger | absent |
| `assistant_manual_delivery_review_guard` trigger | absent |
| `assistant-task-artifacts` Storage bucket | absent |
| `Owners read own assistant task artifacts` Storage policy | absent |

This confirms that neither pending migration's key objects are currently installed. It does not resolve the older migration-history mismatch or prove that the SQL is safe to apply without a full mapping. In particular, the serialization migration changes review/delivery concurrency enforcement and must be reviewed as a separate production safety change.

The live assistant queue snapshot at this check contained 410 `review_required` jobs and 4 `failed` jobs. The scheduled worker remained configured for every 15 minutes with `process_only`; no queue rows were modified.


## Fresh migration-version inventory — 2026-12-19

A fresh read-only Supabase migration listing returned **43 applied production versions**, latest 20261216203713. The older prose count of 45 was a counting error: the 43 unique version IDs listed in that same document exactly match the fresh live migration list.

The current repository source inventory contains 27 active migration SQL files and 17 non-executable recovery SQL archives. Exact version-prefix comparison finds 23 production versions with an exact filename match and 20 production versions without one. The following are name-based source candidates only; they are **not verified as semantically equivalent**:

| Production version | Current source candidate | Status |
|---|---|---|
| 20261125224125 harden_creative_usage_rpcs | 202611260002_harden_creative_usage_rpcs.sql | Exact original versioned SQL not recovered |
| 20261129112952 assistant_consents | 20261129190000_assistant_consents.sql | Version mismatch |
| 20261204012304 social_oauth_owner_scoped_rpcs | 20261206210000_social_oauth_connection_stack.sql | Possible consolidation; review statements |
| 20261204012739 social_oauth_disconnect | 20261206210000_social_oauth_connection_stack.sql | Possible consolidation; review statements |
| 20261204013005 social_oauth_policy_annotations | 20261206210000_social_oauth_connection_stack.sql | Possible consolidation; review statements |
| 20261206005641 social_oauth_connection_stack | 20261206210000_social_oauth_connection_stack.sql | Version mismatch |
| 20261208053629 human_verification_handoffs | 202612080001_human_verification_handoffs.sql | Version mismatch |
| 20261208142410 prioritize_opted_in_assistant_jobs | 20261208142500_prioritize_opted_in_assistant_jobs.sql | Version mismatch |
| 20261210003243 assistant_jobs_scheduled_discovery_dedupe | 202612100001_assistant_jobs_scheduled_discovery_dedupe.sql | Version mismatch |
| 20261210003703 social_analytics_rls_explicit_deny_and_initplan | 202612100002_social_analytics_rls_explicit_deny_and_initplan.sql | Version mismatch |
| 20261213012013 assistant_worker_24h_cadence | 20261213000000_assistant_worker_24h_cadence.sql | Version mismatch |
| 20261213221317 job_bound_human_checkpoint_resume | 202612130001_job_bound_human_checkpoint_resume.sql | Version mismatch |
| 20261213221319 assistant_deliverable_human_reviews | 202612130002_assistant_deliverable_human_reviews.sql | Version mismatch |
| 20261213221321 assistant_manual_delivery_earnings | 202612130003_assistant_manual_delivery_earnings.sql | Version mismatch |
| 20261213221322 enforce_owner_bound_deliverable_ledger | 202612130004_enforce_owner_bound_deliverable_ledger.sql | Version mismatch |
| 20261213225614 allow_text_asset_uploads | 202612140001_allow_text_asset_uploads.sql | Version mismatch |
| 20261214040027 harden_human_handoff_owner_and_status | 202612140002_harden_human_handoff_owner_and_status.sql | Version mismatch |
| 20261214040037 assistant_job_lease_checkpoint_cas | 202612140003_assistant_job_lease_checkpoint_cas.sql | Version mismatch |
| 20261214040041 revoke_user_triggered_job_resume | 202612140004_revoke_user_triggered_job_resume.sql | Version mismatch |
| 20261214040046 bind_active_handoff_to_current_checkpoint | 202612140005_bind_active_handoff_to_current_checkpoint.sql | Version mismatch |

Two additional active source migrations, 20261217000100 and 20261217000200, are newer than production history and remain unapplied. The 17 archived SQL files are preserved for source review only; the redacted worker-schedule copy must never be applied.

The source-to-source report records 161 statements across the 17 archives: 34 exact matches, 11 same-target candidates, and 116 with no active-source match. This is not a production schema comparison. The 20 version-name mismatches above and the missing exact source for 20261125224125 remain release blockers. The earlier 45-versus-43 prose count discrepancy is resolved as a documentation counting error.
