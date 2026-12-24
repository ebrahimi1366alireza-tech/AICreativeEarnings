alter table public.human_verification_handoffs
  add column if not exists provider_event_timestamp bigint;
