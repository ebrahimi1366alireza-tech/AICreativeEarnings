begin;

drop policy if exists "Users update own verification handoffs"
  on public.human_verification_handoffs;

drop table if exists public.didit_webhook_events;
drop index if exists public.human_verification_handoffs_didit_session_uq;
drop index if exists public.human_verification_handoffs_didit_vendor_ref_idx;

alter table public.human_verification_handoffs
  drop constraint if exists human_verification_handoffs_didit_session_provider_check,
  drop constraint if exists human_verification_handoffs_didit_environment_check,
  drop constraint if exists human_verification_handoffs_provider_check,
  drop column if exists provider_event_timestamp,
  drop column if exists last_provider_event_id,
  drop column if exists provider_status,
  drop column if exists didit_environment,
  drop column if exists didit_vendor_reference,
  drop column if exists didit_session_id,
  drop column if exists provider;

create policy "Users update own verification handoffs"
  on public.human_verification_handoffs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and status in ('opened', 'notified', 'user_marked_complete')
  );

revoke insert, update on public.human_verification_handoffs from public, anon, authenticated;
grant insert (owner_id, assistant_job_id, action_type, title, description, provider_url, platform, opportunity_id, status, expires_at)
  on public.human_verification_handoffs to authenticated;
grant update (status, updated_at, user_completed_at)
  on public.human_verification_handoffs to authenticated;

commit;
