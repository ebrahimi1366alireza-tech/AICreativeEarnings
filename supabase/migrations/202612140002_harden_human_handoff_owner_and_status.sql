-- Bind a handoff to a job owned by the same user and prevent client-side
-- promotion to provider-verified states. This migration is intentionally not
-- applied to production by this change.
begin;

-- The original handoff table predates assistant-job binding.
alter table public.human_verification_handoffs
  add column if not exists assistant_job_id uuid;

-- The composite FK below prevents a handoff from pointing at another owner's job.
create unique index if not exists assistant_jobs_owner_id_id_uq
  on public.assistant_jobs (owner_id, id);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.human_verification_handoffs'::regclass
      and conname = 'human_verification_handoffs_owner_job_fkey'
  ) then
    alter table public.human_verification_handoffs
      add constraint human_verification_handoffs_owner_job_fkey
      foreign key (owner_id, assistant_job_id)
      references public.assistant_jobs(owner_id, id)
      on delete set null (assistant_job_id)
      not valid;
  end if;
end $$;

alter table public.human_verification_handoffs
  validate constraint human_verification_handoffs_owner_job_fkey;

drop policy if exists "Users create own verification handoffs"
  on public.human_verification_handoffs;

create policy "Users create own verification handoffs"
  on public.human_verification_handoffs
  for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and status = 'pending_user'
  );

drop policy if exists "Users update own verification handoffs"
  on public.human_verification_handoffs;

create policy "Users update own verification handoffs"
  on public.human_verification_handoffs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and status in ('opened', 'notified', 'user_marked_complete')
  );

-- A provider's verified/rejected/expired state is not a user assertion.
-- Keep client writes limited to the fields used by the authenticated PATCH route.
revoke insert, update on public.human_verification_handoffs from public, anon, authenticated;
grant insert (owner_id, assistant_job_id, action_type, title, description, provider_url, platform, opportunity_id, status, expires_at)
  on public.human_verification_handoffs to authenticated;
grant update (status, updated_at, user_completed_at)
  on public.human_verification_handoffs to authenticated;

commit;
