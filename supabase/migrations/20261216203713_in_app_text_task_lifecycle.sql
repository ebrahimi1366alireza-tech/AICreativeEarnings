-- Connect a persisted text production order to one owner-scoped in-app text task.
-- Text is a first-class production order type for the in-app text lifecycle.
alter table public.production_orders
  drop constraint if exists production_orders_content_type_check;
alter table public.production_orders
  add constraint production_orders_content_type_check
  check (content_type = any (array['image'::text, 'video'::text, 'image_video'::text, 'text'::text, 'other'::text]));

-- Link the production order to its assistant job.
alter table public.assistant_jobs
  add column if not exists production_order_id uuid;

alter table public.assistant_jobs
  drop constraint if exists assistant_jobs_production_order_fk;
alter table public.assistant_jobs
  add constraint assistant_jobs_production_order_fk
  foreign key (production_order_id)
  references public.production_orders(id)
  on delete cascade;

alter table public.assistant_jobs
  drop constraint if exists assistant_jobs_in_app_text_order_id_check;
alter table public.assistant_jobs
  add constraint assistant_jobs_in_app_text_order_id_check
  check (production_order_id is null or production_order_id = id);

create unique index if not exists assistant_jobs_owner_production_order_uq
  on public.assistant_jobs(owner_id, production_order_id)
  where production_order_id is not null;

drop policy if exists "Owners create in-app text tasks" on public.assistant_jobs;
create policy "Owners create in-app text tasks"
  on public.assistant_jobs for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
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

alter table public.assistant_deliverable_reviews
  add column if not exists quality_review jsonb;
alter table public.assistant_deliverable_reviews
  drop constraint if exists assistant_deliverable_reviews_quality_review_check;
alter table public.assistant_deliverable_reviews
  add constraint assistant_deliverable_reviews_quality_review_check
  check (quality_review is null or jsonb_typeof(quality_review) = 'object');
