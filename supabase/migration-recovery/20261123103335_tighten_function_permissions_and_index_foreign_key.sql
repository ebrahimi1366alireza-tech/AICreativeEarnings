revoke execute on function public.handle_new_user() from public, anon, authenticated;
create index if not exists production_orders_opportunity_id_idx
  on public.production_orders(opportunity_id);
