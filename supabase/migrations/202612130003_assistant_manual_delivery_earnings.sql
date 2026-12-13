-- Append-only manual delivery confirmations and owner-reported payment ledger.
create table if not exists public.assistant_manual_deliveries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.assistant_jobs(id) on delete cascade,
  artifact_sha256 text not null check (artifact_sha256 ~ '^[a-f0-9]{64}$'),
  destination_label text not null check (char_length(destination_label) between 1 and 180),
  external_reference text not null default '' check (char_length(external_reference) <= 1000),
  proof_reference text not null default '' check (char_length(proof_reference) <= 2000),
  confirmation_notes text not null default '' check (char_length(confirmation_notes) <= 3000),
  delivery_status text not null default 'user_confirmed_manual_delivery'
    check (delivery_status = 'user_confirmed_manual_delivery'),
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (owner_id, job_id, artifact_sha256)
);

create index if not exists assistant_manual_deliveries_owner_confirmed
  on public.assistant_manual_deliveries(owner_id, confirmed_at desc);

alter table public.assistant_manual_deliveries enable row level security;
revoke all on table public.assistant_manual_deliveries from anon, authenticated;
grant select, insert on table public.assistant_manual_deliveries to authenticated;

drop policy if exists "Owners read own manual deliveries" on public.assistant_manual_deliveries;
create policy "Owners read own manual deliveries"
  on public.assistant_manual_deliveries for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners confirm only approved artifacts" on public.assistant_manual_deliveries;
create policy "Owners confirm only approved artifacts"
  on public.assistant_manual_deliveries for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.assistant_deliverable_reviews r
      where r.owner_id = assistant_manual_deliveries.owner_id
        and r.job_id = assistant_manual_deliveries.job_id
        and r.artifact_sha256 = assistant_manual_deliveries.artifact_sha256
        and r.decision = 'approved_for_manual_delivery'
    )
  );

create table if not exists public.assistant_earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  delivery_id uuid not null references public.assistant_manual_deliveries(id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z0-9._-]{2,20}$'),
  expected_amount numeric(38,18) not null check (expected_amount > 0),
  received_amount numeric(38,18) null check (received_amount is null or received_amount >= 0),
  fee_amount numeric(38,18) not null default 0 check (fee_amount >= 0),
  payment_status text not null check (payment_status in ('pending','received','disputed','refunded')),
  transaction_reference text not null default '' check (char_length(transaction_reference) <= 1000),
  evidence_reference text not null default '' check (char_length(evidence_reference) <= 2000),
  payment_date date null,
  notes text not null default '' check (char_length(notes) <= 3000),
  verification_status text not null default 'user_attested_only'
    check (verification_status = 'user_attested_only'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, delivery_id),
  check (payment_status <> 'received' or received_amount is not null),
  check (received_amount is null or fee_amount <= received_amount)
);

create index if not exists assistant_earnings_ledger_owner_created
  on public.assistant_earnings_ledger(owner_id, created_at desc);

alter table public.assistant_earnings_ledger enable row level security;
revoke all on table public.assistant_earnings_ledger from anon, authenticated;
grant select, insert, update on table public.assistant_earnings_ledger to authenticated;

drop policy if exists "Owners read own earnings ledger" on public.assistant_earnings_ledger;
create policy "Owners read own earnings ledger"
  on public.assistant_earnings_ledger for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners add earnings for own deliveries" on public.assistant_earnings_ledger;
create policy "Owners add earnings for own deliveries"
  on public.assistant_earnings_ledger for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and verification_status = 'user_attested_only'
    and exists (
      select 1 from public.assistant_manual_deliveries d
      where d.id = assistant_earnings_ledger.delivery_id
        and d.owner_id = assistant_earnings_ledger.owner_id
    )
  );

drop policy if exists "Owners update own earnings ledger" on public.assistant_earnings_ledger;
create policy "Owners update own earnings ledger"
  on public.assistant_earnings_ledger for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and verification_status = 'user_attested_only'
    and exists (
      select 1 from public.assistant_manual_deliveries d
      where d.id = assistant_earnings_ledger.delivery_id
        and d.owner_id = assistant_earnings_ledger.owner_id
    )
  );
