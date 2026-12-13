-- Persist the owner's human decision separately from model-generated quality advice.
create table if not exists public.assistant_deliverable_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.assistant_jobs(id) on delete cascade,
  decision text not null check (decision in ('approved_for_manual_delivery','revision_requested')),
  artifact_sha256 text not null check (artifact_sha256 ~ '^[a-f0-9]{64}$'),
  reviewer_notes text not null default '' check (char_length(reviewer_notes) <= 3000),
  decided_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (owner_id, job_id)
);

create index if not exists assistant_deliverable_reviews_owner_decided
  on public.assistant_deliverable_reviews(owner_id, decided_at desc);

alter table public.assistant_deliverable_reviews enable row level security;
drop policy if exists "Owners read own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners read own deliverable reviews"
  on public.assistant_deliverable_reviews for select to authenticated
  using ((select auth.uid()) = owner_id);
drop policy if exists "Owners create own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners create own deliverable reviews"
  on public.assistant_deliverable_reviews for insert to authenticated
  with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners update own deliverable reviews" on public.assistant_deliverable_reviews;
create policy "Owners update own deliverable reviews"
  on public.assistant_deliverable_reviews for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
grant select, insert, update on public.assistant_deliverable_reviews to authenticated;
