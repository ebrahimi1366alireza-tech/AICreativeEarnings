# Production migration recovery archive

These SQL files are read-only archival copies of migration statements retrieved from the production `supabase_migrations.schema_migrations.statements` records on 2026-12-18.

They are intentionally stored outside `supabase/migrations/`. They are **not executable migration files** and must not be moved into the active migration directory or applied automatically. Their purpose is statement-by-statement comparison against the repository's renamed/consolidated migration sources before any migration-history reconciliation.

The `20261128124532_schedule_assistant_queue_worker.sql` archive copy redacts the public publishable-key literal from its `apikey` and `Authorization` headers. The exact statement remains in the production migration-history record; this archive copy is not byte-for-byte exact for that one literal.

No production SQL was executed to create this archive. No production migration version, schema object, policy, bucket, cron job, or Edge Function was changed.
