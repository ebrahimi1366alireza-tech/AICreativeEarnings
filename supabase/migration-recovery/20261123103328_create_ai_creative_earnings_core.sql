create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  platform text,
  source_url text,
  description text,
  requirements text,
  content_type text not null default 'other' check (content_type in ('image','video','image_video','other')),
  budget_min numeric(12,2),
  budget_max numeric(12,2),
  currency text not null default 'USD',
  deadline timestamptz,
  status text not null default 'discovered' check (status in ('discovered','evaluating','saved','applied','accepted','rejected','completed','expired')),
  fit_score smallint check (fit_score between 0 and 100),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint opportunities_budget_range check (budget_min is null or budget_max is null or budget_max >= budget_min)
);

create table public.production_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  title text not null,
  client_name text,
  brief text,
  content_type text not null check (content_type in ('image','video','image_video','other')),
  status text not null default 'draft' check (status in ('draft','queued','in_progress','quality_check','delivered','revision','approved','cancelled')),
  agreed_amount numeric(12,2),
  currency text not null default 'USD',
  due_at timestamptz,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  order_id uuid not null references public.production_orders(id) on delete cascade,
  asset_type text not null check (asset_type in ('brief','prompt','reference','draft','final','thumbnail','other')),
  file_name text,
  storage_path text,
  external_url text,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint assets_location_present check (storage_path is not null or external_url is not null)
);

create table public.earnings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  order_id uuid references public.production_orders(id) on delete set null,
  description text not null,
  gross_amount numeric(12,2) not null default 0 check (gross_amount >= 0),
  platform_fee numeric(12,2) not null default 0 check (platform_fee >= 0),
  other_costs numeric(12,2) not null default 0 check (other_costs >= 0),
  net_amount numeric(12,2) generated always as (gross_amount - platform_fee - other_costs) stored,
  currency text not null default 'USD',
  status text not null default 'pending' check (status in ('pending','received','refunded','cancelled')),
  earned_at timestamptz,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index opportunities_owner_status_idx on public.opportunities(owner_id, status);
create index opportunities_deadline_idx on public.opportunities(deadline);
create index production_orders_owner_status_idx on public.production_orders(owner_id, status);
create index assets_order_idx on public.assets(order_id);
create index assets_owner_idx on public.assets(owner_id);
create index earnings_owner_status_idx on public.earnings(owner_id, status);
create index earnings_order_idx on public.earnings(order_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger opportunities_set_updated_at before update on public.opportunities
for each row execute function public.set_updated_at();
create trigger production_orders_set_updated_at before update on public.production_orders
for each row execute function public.set_updated_at();
create trigger earnings_set_updated_at before update on public.earnings
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.opportunities enable row level security;
alter table public.production_orders enable row level security;
alter table public.assets enable row level security;
alter table public.earnings enable row level security;

create policy "Users can view own profile" on public.profiles
for select to authenticated using (id = (select auth.uid()));
create policy "Users can insert own profile" on public.profiles
for insert to authenticated with check (id = (select auth.uid()));
create policy "Users can update own profile" on public.profiles
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Users manage own opportunities" on public.opportunities
for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Users manage own production orders" on public.production_orders
for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Users manage own assets" on public.assets
for all to authenticated using (
  owner_id = (select auth.uid())
  and exists (select 1 from public.production_orders po where po.id = order_id and po.owner_id = (select auth.uid()))
) with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.production_orders po where po.id = order_id and po.owner_id = (select auth.uid()))
);
create policy "Users manage own earnings" on public.earnings
for all to authenticated using (owner_id = (select auth.uid())) with check (
  owner_id = (select auth.uid())
  and (order_id is null or exists (
    select 1 from public.production_orders po where po.id = order_id and po.owner_id = (select auth.uid())
  ))
);

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.opportunities to authenticated;
grant select, insert, update, delete on public.production_orders to authenticated;
grant select, insert, update, delete on public.assets to authenticated;
grant select, insert, update, delete on public.earnings to authenticated;
