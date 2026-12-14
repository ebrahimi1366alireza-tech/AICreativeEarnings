# Job-bound human verification and checkpoint contract

Status: implemented in source on `reconcile/job-bound-checkpoint-main`; production database and Edge Function remain unchanged.

## Durable checkpoint

- Each checkpoint is versioned and bound to one job UUID, owner UUID, and opaque checkpoint key.
- Checkpoint stages are allowlisted and ordered. Recursive validation rejects secret-like field names and bounds JSON depth, node count, arrays, object keys, string lengths, and serialized size (12 KB).
- The worker claims jobs with a unique lease token. Checkpoint writes, pause, quarantine, and completion use lease-token compare-and-set RPCs so stale workers cannot overwrite a newer lease.
- Five assistant model reviews persist a pending marker before a provider request and a bounded result after it. Completed reviews are restored without another provider call.
- If a provider request is left in an uncertain pending state, the job is paused for human review rather than replayed automatically.
- Task execution restores saved assistant reviews and does not repeat completed provider calls.

## Human handoff

- A handoff is bound to the same owner, job, and exact checkpoint key. A database composite foreign key and trigger enforce owner/job/checkpoint consistency.
- A handoff from an older checkpoint is expired before a new active handoff is created.
- Authenticated clients can create their own pending handoffs and update only user-operated states. They cannot set provider verification states or server-owned timestamps.
- `user_marked_complete` is only a user assertion. The app API no longer calls the legacy resume RPC, and migration `202612140004` revokes authenticated execution of that RPC.
- The worker-only handoff creation RPC is restricted to `service_role`.

## Explicitly not implemented

1. Trusted provider callback signature validation and provider-side evidence verification.
2. Atomic one-time verified handoff consumption and resume after trusted verification.
3. Human reauthorization for interrupted provider requests with unknown outcomes.
4. Live PostgreSQL integration/race tests with two separate owner identities.

Until those gates exist, a user assertion must not resume a paused job. No CAPTCHA, KYC, login, payment, wallet signature, or external submission is automated.

## Source migrations

- `202612140002_harden_human_handoff_owner_and_status.sql`
- `202612140003_assistant_job_lease_checkpoint_cas.sql`
- `202612140004_revoke_user_triggered_job_resume.sql`
- `202612140005_bind_active_handoff_to_current_checkpoint.sql`

These files are source-only. They have not been applied to the production database. No Edge Function deploy, production worker invocation, secret change, schedule change, or paid provider request was performed as part of this work.
