-- Enforce that every review, delivery, and earnings row belongs to a job owned by the same user.
-- API checks remain in place; these policies also protect direct authenticated PostgREST writes.

drop policy if exists "Owners create own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners create own deliverable reviews"
  on public.assistant_deliverable_reviews for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.assistant_jobs j
      where j.id = assistant_deliverable_reviews.job_id
        and j.owner_id = assistant_deliverable_reviews.owner_id
    )
  );

drop policy if exists "Owners update own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners update own deliverable reviews"
  on public.assistant_deliverable_reviews for update to authenticated
  using (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.assistant_jobs j
      where j.id = assistant_deliverable_reviews.job_id
        and j.owner_id = assistant_deliverable_reviews.owner_id
    )
  )
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.assistant_jobs j
      where j.id = assistant_deliverable_reviews.job_id
        and j.owner_id = assistant_deliverable_reviews.owner_id
    )
  );

drop policy if exists "Owners confirm only approved artifacts" on public.assistant_manual_deliveries;
create policy "Owners confirm only approved artifacts"
  on public.assistant_manual_deliveries for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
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

drop policy if exists "Owners add earnings for own deliveries" on public.assistant_earnings_ledger;
create policy "Owners add earnings for own deliveries"
  on public.assistant_earnings_ledger for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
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

drop policy if exists "Owners update own earnings ledger" on public.assistant_earnings_ledger;
create policy "Owners update own earnings ledger"
  on public.assistant_earnings_ledger for update to authenticated
  using (
    (select auth.uid()) = owner_id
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
    (select auth.uid()) = owner_id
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
