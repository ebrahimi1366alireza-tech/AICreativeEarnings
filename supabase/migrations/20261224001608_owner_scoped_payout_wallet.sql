create table if not exists public.payout_wallets (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  asset_symbol text not null check (asset_symbol ~ '^[A-Z0-9]{2,12}$'),
  network text not null check (char_length(network) between 2 and 40 and network ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]*$'),
  address text not null check (char_length(address) between 20 and 180 and address !~ '\\s'),
  address_verified boolean not null default false,
  verification_method text not null default 'not_verified' check (verification_method = 'not_verified'),
  updated_at timestamptz not null default now()
);

alter table public.payout_wallets enable row level security;

drop policy if exists "Users manage own payout wallet" on public.payout_wallets;
create policy "Users manage own payout wallet"
on public.payout_wallets for all to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid());

revoke all on public.payout_wallets from anon;
grant select, insert, update, delete on public.payout_wallets to authenticated;
