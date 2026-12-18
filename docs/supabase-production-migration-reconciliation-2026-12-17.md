# Supabase production migration reconciliation — 2026-12-17

## Scope and safety

This is a read-only reconciliation record for project `hkbyijbvkymwnsgyoqmm`. It is not an instruction to apply migrations.

- No production migration, schema write, Storage write, Edge Function deployment, or Vercel deployment was performed.
- Do not run `db reset`, `migration repair`, blanket `db push`, or mark migrations applied merely to make the version lists match.
- Preserve all existing production rows, policies, buckets, and scheduled jobs.
- Keep opportunity discovery disabled and do not enqueue or execute real earning tasks.

## Snapshot

The production migration API reported 45 applied versions, with latest version `20261216203713` (`in_app_text_task_lifecycle`). The repository `main` tree at commit `4293b042d125c689fa3960510dca1fc82ed6fbfa` contains 26 migration files.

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

The exact SQL statement for production version `20261216203713` (`in_app_text_task_lifecycle`) was recovered read-only from `supabase_migrations.schema_migrations.statements` and restored as `supabase/migrations/20261216203713_in_app_text_task_lifecycle.sql` on the PR #308 source branch. The recovered record contained one SQL statement and no rollback array. This restores the historical source file only; it does not change the production database or migration history. The remaining version/name mismatches still require per-version comparison to identify exact matches, equivalent consolidated migrations, and unresolved differences.

## Safe reconciliation procedure

1. Export and retain a fresh production migration-version list and read-only schema snapshot.
2. Recover the SQL for every production version that has no exact repository filename. The latest `20261216203713` source has been recovered exactly from the production migration record and restored in PR #308; continue with the remaining historical versions. Do not reconstruct SQL from migration names.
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


## Follow-up verification (2026-12-18)

A fresh read-only migration-list query returned **43 applied production versions**. Source recovery and exact-statement comparison on the PR #308 branch established these matches:

| Production migration | Repository source | Result |
|---|---|---|
| `20261216203713 in_app_text_task_lifecycle` | `20261216203713_in_app_text_task_lifecycle.sql` | Exact SQL recovered from the production `statements` record and restored |
| `20261207064333 assistant_worker_hourly_armenian_daytime` | `20261207064333_assistant_worker_hourly_armenian_daytime.sql` | Original hourly schedule restored from production SQL |
| `20261208192139 assistant_worker_quarter_hour_cadence` | `20261208192139_assistant_worker_quarter_hour_cadence.sql` | Exact quarter-hour schedule restored under its production version |
| `20261125224125 harden_creative_usage_rpcs` | `202611260002_harden_creative_usage_rpcs.sql` | Exact statement match under a different version |
| `20261129004708 allow_existing_assistant_job_model_consent` | `20261129004708_allow_existing_assistant_job_model_consent.sql` | Exact version and statement match |
| `20261129004749 allow_legacy_assistant_jobs_model_consent` | `20261129004749_allow_legacy_assistant_jobs_model_consent.sql` | Exact version and statement match |
| `20261129112952 assistant_consents` | `20261129190000_assistant_consents.sql` | Exact statement match under a different version |
| `20261204012304`, `20261204012739`, `20261204013005`, `20261206005641` | `20261206210000_social_oauth_connection_stack.sql` | Production statements are contained in the consolidated source migration |
| `20261208142410 prioritize_opted_in_assistant_jobs` | `20261208142500_prioritize_opted_in_assistant_jobs.sql` | Exact statement match under a different version |
| `20261210003243 assistant_jobs_scheduled_discovery_dedupe` | `202612100001_assistant_jobs_scheduled_discovery_dedupe.sql` | Exact statement match under a different version |
| `20261210003703 social_analytics_rls_explicit_deny_and_initplan` | `202612100002_social_analytics_rls_explicit_deny_and_initplan.sql` | Exact statement match under a different version |

The source file previously named `20261207064333_assistant_worker_hourly_armenian_daytime.sql` contained the later quarter-hour SQL, not the hourly SQL recorded under that production version. The source has been corrected, the quarter-hour SQL now has its exact production version, and the duplicate un-applied `20261208200000` file was removed. A focused regression test now checks both schedules and their request headers.

This is a partial mapping, not a complete reconciliation. Remaining production versions still need exact/equivalent/partial/unresolved classification. No migration was applied, no migration history row was repaired, and no production data or cron job was changed.


### Additional exact/equivalent statement matches

| Production migration | Repository source | Result |
|---|---|---|
| `20261208053629 human_verification_handoffs` | `202612080001_human_verification_handoffs.sql` | Exact statement match under a different version |
| `20261208064151 add_phone_verification_handoff_type` | `20261208064151_add_phone_verification_handoff_type.sql` | Same SQL semantics; formatting differs |
| `20261208142410 prioritize_opted_in_assistant_jobs` | `20261208142500_prioritize_opted_in_assistant_jobs.sql` | Exact statement match under a different version |
| `20261210003243 assistant_jobs_scheduled_discovery_dedupe` | `202612100001_assistant_jobs_scheduled_discovery_dedupe.sql` | Exact statement match under a different version |
| `20261210003703 social_analytics_rls_explicit_deny_and_initplan` | `202612100002_social_analytics_rls_explicit_deny_and_initplan.sql` | Exact statement match under a different version |
| `20261213012013 assistant_worker_24h_cadence` | `20261213000000_assistant_worker_24h_cadence.sql` | Exact statement match under a different version |
| `20261213221317 job_bound_human_checkpoint_resume` | `202612130001_job_bound_human_checkpoint_resume.sql` | Exact statement match under a different version |
| `20261213221319 assistant_deliverable_human_reviews` | `202612130002_assistant_deliverable_human_reviews.sql` | Exact statement match under a different version |
| `20261213221321 assistant_manual_delivery_earnings` | `202612130003_assistant_manual_delivery_earnings.sql` | Exact statement match under a different version |
| `20261213221322 enforce_owner_bound_deliverable_ledger` | `202612130004_enforce_owner_bound_deliverable_ledger.sql` | Exact statement match under a different version |
| `20261213225614 allow_text_asset_uploads` | `202612140001_allow_text_asset_uploads.sql` | Exact statement match under a different version |
| `20261214040027 harden_human_handoff_owner_and_status` | `202612140002_harden_human_handoff_owner_and_status.sql` | Exact statement match under a different version |
| `20261214040037 assistant_job_lease_checkpoint_cas` | `202612140003_assistant_job_lease_checkpoint_cas.sql` | Exact statement match under a different version |
| `20261214040041 revoke_user_triggered_job_resume` | `202612140004_revoke_user_triggered_job_resume.sql` | Exact statement match under a different version |
| `20261214040046 bind_active_handoff_to_current_checkpoint` | `202612140005_bind_active_handoff_to_current_checkpoint.sql` | Exact statement match under a different version |

### Still-unmatched production versions

The following 17 applied production versions still have no exact match in the active `supabase/migrations/` directory. Their SQL statements have now been recovered from production and preserved under `supabase/migration-recovery/` for review. Some may be partially represented by consolidated files, but that equivalence has not been proven:

- `20261123103328` create_ai_creative_earnings_core
- `20261123103335` tighten_function_permissions_and_index_foreign_key
- `20261123125232` add_user_workspace_sync
- `20261125090327` verification_handoffs
- `20261125183432` optimize_verification_handoffs_policies_and_indexes
- `20261125183857` private_portfolio_storage
- `20261125224103` creative_daily_usage_20261126
- `20261125224157` deny_client_usage_table_access
- `20261128124449` assistant_durable_background_queue
- `20261128124532` schedule_assistant_queue_worker
- `20261128124721` limit_assistant_job_payload_size
- `20261129010801` allow_legacy_successful_jobs_consent
- `20261204011211` social_oauth_storage
- `20261204192928` social_connections_safe_metadata_rpc
- `20261204193355` social_connections_metadata_invoker
- `20261206041549` create_social_analytics_daily
- `20261209032550` push_notification_devices

Two repository migration files are also not represented by an exact production version:
- `202611260001_creative_daily_usage.sql`: related to production version `20261125224103`, but not an exact SQL match; needs a statement-by-statement comparison.
- `20261210130000_private_client_deliverables.sql`: no matching production migration version. The production `client-deliverables` bucket is nevertheless present, private, has a 25 MiB file limit, and has owner-scoped read/upload/delete policies tied to `production_orders`. Production version `20261213225614` only checks that the bucket exists and extends its allowed MIME types. This indicates an out-of-band or otherwise unrecorded bucket-creation step; do not apply the source file automatically.

The recovery archive is intentionally outside `supabase/migrations/` and must not be applied. The `20261128124532` archive copy redacts the publishable-key literal; its exact statement remains in production migration history. The two pending repository migrations `20261217000100` and `20261217000200` are also absent from production migration history and remain unapplied. The migration inventory is therefore still not reconciled: keep the release gate closed until the 17 unmatched versions, the two source-only migrations, and the pending migrations are classified and reviewed.


### Recovery archive (2026-12-18)

The SQL statements for all 17 unmatched production versions have now been copied into `supabase/migration-recovery/` from the read-only production migration records. This is an archival comparison set, not an executable migration directory. One public publishable-key literal in the worker scheduling migration archive is redacted; the exact statement remains available in production migration history. A regression test checks that all 17 archive files are present and clearly non-executable.

This improves recoverability but does not resolve migration version drift. Do not move the archive files into `supabase/migrations/` or run `db push` until each archived statement is classified against the active repository source and production schema.


## Final source-text reconciliation — 2026-12-18 (supersedes earlier partial unmatched list)

A fresh read-only query returned 43 production migration rows. The active source files and recovery archive were compared against the recorded SQL statements. **All 43 production rows now have a located source/archive representation or a specific, documented exception.** This closes the historical SQL source-identification gap; it does not authorize history repair or migration execution.

### Production-to-source mapping summary

- 37 production statements have matching normalized SQL content fingerprints in the active migration directory or recovery archive.
- Six additional production rows are accounted for as follows:
  - `20261128124532_schedule_assistant_queue_worker`: recovery archive copy exists, but the publishable-key literal is intentionally redacted. The original statement remains in the production history record.
  - `20261129004749_allow_legacy_assistant_jobs_model_consent`: the recorded SQL statement is contained in the active source file, after its header comment.
  - `20261204012304_social_oauth_owner_scoped_rpcs`, `20261204012739_social_oauth_disconnect`, and `20261204013005_social_oauth_policy_annotations`: the recorded statements are contained in consolidated active source `20261206210000_social_oauth_connection_stack.sql`.
  - `20261208064151_add_phone_verification_handoff_type`: source and production SQL have the same constraint semantics; only line formatting differs.
- The recovered exact SQL for `20261216203713_in_app_text_task_lifecycle` is in the active migration directory.
- The 17-file recovery archive remains non-executable and outside `supabase/migrations/`. Do not move it into the active directory.

### Two source-only migrations

1. **`202611260001_creative_daily_usage.sql`**
   - It is not a production history version and is not the exact source for applied version `20261125224103`; the exact original production statement is preserved in `migration-recovery/20261125224103_creative_daily_usage_20261126.sql`.
   - Applied production version `20261125224125` is exactly represented by active `202611260002_harden_creative_usage_rpcs.sql`.
   - The original production statement declares the user foreign key and defines the RPCs as `SECURITY DEFINER`; the later applied hardening migration changes the RPCs to `SECURITY INVOKER`.
   - Fresh live catalog checks confirm the FK to `auth.users(id) ON DELETE CASCADE` exists and all three RPCs are currently `SECURITY INVOKER`.
   - Do not use the source-only `202611260001` file to reconstruct either applied version or replay it.

2. **`20261210130000_private_client_deliverables.sql`**
   - It has no production migration-history row.
   - Live production already has a private `client-deliverables` bucket (25 MiB) and owner/order-scoped INSERT, SELECT, and DELETE policies.
   - The live MIME allowlist additionally contains `application/csv`, `application/json`, `text/csv`, `text/json`, `text/markdown`, and `text/plain`. The source file's upsert would replace the allowlist with a narrower set and remove these six types.
   - Do not replay this source-only migration or treat the bucket as absent.

### Pending assistant migrations and live runtime

- `20261217000100_serialize_assistant_review_delivery_gates.sql` and `20261217000200_private_assistant_task_artifacts.sql` remain absent from production migration history.
- Fresh read-only catalog checks find no `assistant-task-artifacts` bucket or associated read policy.
- The deployed `assistant-jobs-worker` remains ACTIVE at version 68; its deployed bundle does not contain `task-artifact-storage.mjs` or `persistTaskArtifact`.
- No production migration, migration-history row, bucket, policy, worker, queue, or deployment was changed during this reconciliation.

### Release decision

The missing historical SQL source has been recovered or specifically classified. The remaining blocker is now the **reviewed activation plan**, not missing source identification: source-only migrations must remain excluded, live client-bucket MIME drift must be preserved, and only the two pending assistant migrations plus the updated worker may be considered for a separately approved, controlled activation. Do not run blanket `db push`, `db reset`, or `migration repair`. Production remains unchanged; opportunity discovery and paid task acceptance remain paused until the private artifact round-trip, owner isolation, human review, manual delivery, and earnings gates pass end to end.
