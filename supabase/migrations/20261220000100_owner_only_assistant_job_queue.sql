-- Restrict the assistant job queue and consent-resume path to the verified
-- CreativeOps owner. The browser/API owner check is defense in depth; this
-- database policy prevents authenticated users from bypassing it via PostgREST.
-- The service-role worker continues to process owner jobs as before.
begin;

drop policy if exists "Users enqueue own assistant jobs" on public.assistant_jobs;
create policy "Owner enqueues own assistant jobs"
on public.assistant_jobs
for insert
to authenticated
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and owner_id = (select auth.uid())
  and status = 'queued'
  and attempts = 0
);

drop policy if exists "Owners create in-app text tasks" on public.assistant_jobs;
create policy "Owner creates in-app text tasks"
on public.assistant_jobs
for insert
to authenticated
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and owner_id = (select auth.uid())
  and production_order_id is not null
  and production_order_id = id
  and status = 'review_required'
  and payload ->> 'mode' = 'in_app_text'
  and payload ->> 'taskType' = 'task_execution'
  and payload ->> 'contentType' = 'text'
  and result ->> 'taskType' = 'task_execution'
  and result -> 'execution' ->> 'outputKind' = 'text_draft'
  and exists (
    select 1
    from public.production_orders po
    where po.id = assistant_jobs.production_order_id
      and po.owner_id = assistant_jobs.owner_id
      and po.content_type = 'text'
  )
);

drop policy if exists "Users consent to model processing for own assistant jobs" on public.assistant_jobs;
create policy "Owner consents to model processing for own assistant jobs"
on public.assistant_jobs
for update
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and owner_id = (select auth.uid())
  and status = 'review_required'
  and result ->> 'ok' = 'true'
  and (
    result -> 'modelExecution' is null
    or result -> 'modelExecution' ->> 'status' = 'consent_required'
  )
  and coalesce(payload ->> 'allowExternalProcessing', 'false') <> 'true'
)
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and owner_id = (select auth.uid())
  and status = 'queued'
  and payload ->> 'allowExternalProcessing' = 'true'
  and result is null
);

commit;
