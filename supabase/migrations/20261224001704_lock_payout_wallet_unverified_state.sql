alter table public.payout_wallets
  add constraint payout_wallets_address_verified_false
  check (address_verified = false);

revoke insert, update on public.payout_wallets from authenticated;
grant select, delete on public.payout_wallets to authenticated;
grant insert (owner_id, asset_symbol, network, address, updated_at)
  on public.payout_wallets to authenticated;
grant update (asset_symbol, network, address, updated_at)
  on public.payout_wallets to authenticated;
