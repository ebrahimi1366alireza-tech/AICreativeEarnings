-- Restrict the assistant job queue and consent-resume path to the verified
-- CreativeOps owner. The browser/API owner check is defense in depth; this
-- database policy prevents authenticated users from bypassing it via PostgREST.
-- The service-role worker continues to process owner jobs as before.
begin;

-- Direct PostgREST reads must be owner-only too; hiding the app route is not enough.
drop policy if exists "Users read own assistant jobs" on public.assistant_jobs;
create policy "Owner reads own assistant jobs"
on public.assistant_jobs
for select
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and owner_id = (select auth.uid())
);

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


-- Keep the human-review, manual-delivery and earnings records private to the
-- same owner. Authenticated users must not bypass the owner-only API through
-- direct PostgREST writes or reads.
drop policy if exists "Owners create own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners create own deliverable reviews"
on public.assistant_deliverable_reviews
for insert
to authenticated
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and exists (
    select 1 from public.assistant_jobs j
    where j.id = assistant_deliverable_reviews.job_id
      and j.owner_id = assistant_deliverable_reviews.owner_id
  )
);

drop policy if exists "Owners read own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners read own deliverable reviews"
on public.assistant_deliverable_reviews
for select
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
);

drop policy if exists "Owners update own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners update own deliverable reviews"
on public.assistant_deliverable_reviews
for update
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and exists (
    select 1 from public.assistant_jobs j
    where j.id = assistant_deliverable_reviews.job_id
      and j.owner_id = assistant_deliverable_reviews.owner_id
  )
)
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and exists (
    select 1 from public.assistant_jobs j
    where j.id = assistant_deliverable_reviews.job_id
      and j.owner_id = assistant_deliverable_reviews.owner_id
  )
);

drop policy if exists "Owners confirm only approved artifacts" on public.assistant_manual_deliveries;
create policy "Owners confirm only approved artifacts"
on public.assistant_manual_deliveries
for insert
to authenticated
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and exists (
    select 1 from public.assistant_jobs j
    where j.id = assistant_manual_deliveries.job_id
      and j.owner_id = assistant_manual_deliveries.owner_id
  )
  and exists (
    select 1 from public.assistant_deliverable_reviews r
    where r.owner_id = assistant_manual_deliveries.owner_id
      and r.job_id = assistant_manual_deliveries.job_id
      and r.artifact_sha256 = assistant_manual_deliveries.artifact_sha256
      and r.decision = 'approved_for_manual_delivery'
  )
);

drop policy if exists "Owners read own manual deliveries" on public.assistant_manual_deliveries;
create policy "Owners read own manual deliveries"
on public.assistant_manual_deliveries
for select
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
);

drop policy if exists "Owners add earnings for own deliveries" on public.assistant_earnings_ledger;
create policy "Owners add earnings for own deliveries"
on public.assistant_earnings_ledger
for insert
to authenticated
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and verification_status = 'user_attested_only'
  and exists (
    select 1
    from public.assistant_manual_deliveries d
    join public.assistant_jobs j on j.id = d.job_id
    where d.id = assistant_earnings_ledger.delivery_id
      and d.owner_id = assistant_earnings_ledger.owner_id
      and j.owner_id = assistant_earnings_ledger.owner_id
  )
);

drop policy if exists "Owners read own earnings ledger" on public.assistant_earnings_ledger;
create policy "Owners read own earnings ledger"
on public.assistant_earnings_ledger
for select
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
);

drop policy if exists "Owners update own earnings ledger" on public.assistant_earnings_ledger;
create policy "Owners update own earnings ledger"
on public.assistant_earnings_ledger
for update
to authenticated
using (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and exists (
    select 1
    from public.assistant_manual_deliveries d
    join public.assistant_jobs j on j.id = d.job_id
    where d.id = assistant_earnings_ledger.delivery_id
      and d.owner_id = assistant_earnings_ledger.owner_id
      and j.owner_id = assistant_earnings_ledger.owner_id
  )
)
with check (
  (select auth.uid()) = '39ff2a4a-5852-4a95-8313-984014098dd6'::uuid
  and (select auth.uid()) = owner_id
  and verification_status = 'user_attested_only'
  and exists (
    select 1
    from public.assistant_manual_deliveries d
    join public.assistant_jobs j on j.id = d.job_id
    where d.id = assistant_earnings_ledger.delivery_id
      and d.owner_id = assistant_earnings_ledger.owner_id
      and j.owner_id = assistant_earnings_ledger.owner_id
  )
);

commit;
