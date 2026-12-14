# Job-bound human verification and checkpoint contract

Status: source implementation is merged and its four hardening/checkpoint migrations are present in the linked production Supabase migration history. Read-only verification on 2026-12-14 confirmed the checkpoint constraint and owner/job foreign key are validated, and the worker-only checkpoint RPCs are executable only by `service_role`. This does not establish a live pause-to-verified-resume test.

## Durable checkpoint

- Each checkpoint is versioned and bound to one job UUID, owner UUID, and opaque checkpoint key.
- Checkpoint stages are allowlisted and ordered. Recursive validation rejects secret-like field names and bounds JSON depth, node count, arrays, object keys, string lengths, and serialized size (24 KB).
- The worker claims jobs with a unique lease token. Checkpoint writes, pause, quarantine, and completion use lease-token compare-and-set RPCs so stale workers cannot overwrite a newer lease.
- Five assistant model reviews persist a pending marker before a provider request and a bounded result after it. Completed reviews are restored without another provider call.
- If a provider request is left in an uncertain pending state, the job is paused for human review rather than replayed automatically.
- Task execution restores saved assistant reviews and does not repeat completed provider calls.

## Human handoff

- A handoff is bound to the same owner, job, and exact checkpoint key. A database composite foreign key and trigger enforce owner/job/checkpoint consistency.
- A handoff from an older checkpoint is expired before a new active handoff is created.
- Authenticated clients can create their own pending handoffs and update only user-operated states. They cannot set provider verification states or server-owned timestamps.
- `user_marked_complete` is only a user assertion. The app API does not call the legacy resume RPC, and authenticated execution of that RPC is revoked.
- The worker-only handoff creation RPC and checkpoint/lease RPCs are restricted to `service_role`.

## Production verification (read-only, 2026-12-14)

- Supabase migration history contains the four corresponding migrations: `harden_human_handoff_owner_and_status`, `assistant_job_lease_checkpoint_cas`, `revoke_user_triggered_job_resume`, and `bind_active_handoff_to_current_checkpoint`.
- `assistant_jobs_checkpoint_envelope_check` and `human_verification_handoffs_owner_job_fkey` both exist and are validated.
- `claim_assistant_jobs_with_lease`, `save_assistant_job_checkpoint`, and `pause_assistant_job_for_human` are `SECURITY DEFINER` functions whose observed ACL grants execution to `postgres` and `service_role`, not authenticated clients.
- The live queue currently contains 410 `review_required` jobs and 4 `failed` jobs; no `paused_for_human` or active job-bound handoff was present in the status snapshot. These counts are point-in-time operational data, not proof of a successful handoff.
- Supabase security advisors still report six authenticated-executable SECURITY DEFINER social-OAuth RPCs, `pg_net` installed in the public schema, and leaked-password protection disabled. These are separate findings and have not been changed here.

## Explicitly not implemented / not verified

1. Trusted provider callback signature validation and provider-side evidence verification.
2. Atomic one-time verified handoff consumption and resume after trusted verification.
3. Human reauthorization for interrupted provider requests with unknown outcomes.
4. Live PostgreSQL integration/race tests with two separate owner identities.
5. A live end-to-end job pause -> trusted provider verification -> same-job resume test.

Until those gates exist, a user assertion must not resume a paused job. No CAPTCHA, KYC, login, payment, wallet signature, or external submission is automated. Do not infer a verified provider outcome from a handoff being opened or marked complete.

## Scope

The migration history and schema checks above were inspected read-only. No production row, schema, Edge Function, worker schedule, secret, or deployment was changed during this verification.
