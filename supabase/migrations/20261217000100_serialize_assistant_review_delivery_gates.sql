-- Serialize human review changes and manual delivery confirmations per job.
-- This closes the race where a review could be changed after a delivery insert
-- (or concurrently with one) while preserving the explicit owner-driven workflow.

create or replace function public.guard_assistant_deliverable_review_delivery_race()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and (new.owner_id <> old.owner_id or new.job_id <> old.job_id) then
    raise exception using
      errcode = '23514',
      message = 'Review ownership and job binding are immutable.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(new.owner_id::text || ':' || new.job_id::text, 0)
  );

  if new.decision = 'approved_for_manual_delivery' and exists (
    select 1
    from public.assistant_jobs j
    where j.id = new.job_id
      and j.owner_id = new.owner_id
      and (
        j.result #>> '{capability,outputMode}' = 'production_plan_draft'
        or (j.result #> '{capability,outputs}') ? 'production_plan'
        or (
          j.result #>> '{capability,outputMode}' is null
          and coalesce(j.result #>> '{capability,id}', j.payload->>'contentType', j.payload->>'taskCategory') in ('video','audio')
        )
      )
  ) then
    raise exception using
      errcode = '23514',
      message = 'Production plan only outputs cannot be approved for delivery.';
  end if;

  if exists (
    select 1
    from public.assistant_manual_deliveries d
    where d.owner_id = new.owner_id
      and d.job_id = new.job_id
  ) then
    raise exception using
      errcode = '23505',
      message = 'A review cannot be changed after manual delivery has been confirmed.';
  end if;

  return new;
end;
$$;

create or replace function public.guard_assistant_manual_delivery_review()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(
    hashtextextended(new.owner_id::text || ':' || new.job_id::text, 0)
  );

  if exists (
    select 1
    from public.assistant_jobs j
    where j.id = new.job_id
      and j.owner_id = new.owner_id
      and (
        j.result #>> '{capability,outputMode}' = 'production_plan_draft'
        or (j.result #> '{capability,outputs}') ? 'production_plan'
        or (
          j.result #>> '{capability,outputMode}' is null
          and coalesce(j.result #>> '{capability,id}', j.payload->>'contentType', j.payload->>'taskCategory') in ('video','audio')
        )
      )
  ) then
    raise exception using
      errcode = '23514',
      message = 'Production plan only outputs cannot be manually delivered.';
  end if;

  if not exists (
    select 1
    from public.assistant_deliverable_reviews r
    where r.owner_id = new.owner_id
      and r.job_id = new.job_id
      and r.artifact_sha256 = new.artifact_sha256
      and r.decision = 'approved_for_manual_delivery'
  ) then
    raise exception using
      errcode = '23514',
      message = 'Manual delivery requires approval for the exact artifact.';
  end if;

  return new;
end;
$$;

drop trigger if exists assistant_review_delivery_race_guard
  on public.assistant_deliverable_reviews;
create trigger assistant_review_delivery_race_guard
before insert or update on public.assistant_deliverable_reviews
for each row execute function public.guard_assistant_deliverable_review_delivery_race();

drop trigger if exists assistant_manual_delivery_review_guard
  on public.assistant_manual_deliveries;
create trigger assistant_manual_delivery_review_guard
before insert on public.assistant_manual_deliveries
for each row execute function public.guard_assistant_manual_delivery_review();

revoke all on function public.guard_assistant_deliverable_review_delivery_race() from public, anon, authenticated;
revoke all on function public.guard_assistant_manual_delivery_review() from public, anon, authenticated;
