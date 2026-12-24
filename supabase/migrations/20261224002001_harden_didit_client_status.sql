begin;

drop policy if exists "Users update own verification handoffs"
  on public.human_verification_handoffs;

create policy "Users update own verification handoffs"
  on public.human_verification_handoffs
  for update to authenticated
  using (
    (select auth.uid()) = owner_id
    and status not in ('verified','rejected','expired')
  )
  with check (
    (select auth.uid()) = owner_id
    and status in ('opened','notified','user_marked_complete')
    and (provider = 'manual' or status in ('opened','notified'))
  );

commit;
