alter table public.payout_wallets
  drop constraint if exists payout_wallets_address_check;

alter table public.payout_wallets
  add constraint payout_wallets_address_check
  check (char_length(address) between 20 and 180 and address !~ '\\s');
