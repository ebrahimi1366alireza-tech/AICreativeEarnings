-- Extend the explicit-consent path to legacy successful runs created before modelExecution metadata was stored.
-- Only the owning signed-in user can requeue their own review_required result, after the UI obtains fresh per-job consent.
drop policy if exists "Users consent to model processing for own assistant jobs" on public.assistant_jobs;
create policy "Users consent to model processing for own assistant jobs"
on public.assistant_jobs
for update
to authenticated
using (
  (select auth.uid()) = owner_id
  and status = 'review_required'
  and result ->> 'ok' = 'true'
  and (
    result -> 'modelExecution' is null
    or result -> 'modelExecution' ->> 'status' = 'consent_required'
  )
  and coalesce(payload ->> 'allowExternalProcessing', 'false') <> 'true'
)
with check (
  (select auth.uid()) = owner_id
  and status = 'queued'
  and payload ->> 'allowExternalProcessing' = 'true'
  and result is null
);