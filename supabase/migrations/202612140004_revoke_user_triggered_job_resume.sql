-- A user assertion must never resume an assistant job. The authenticated
-- API records user_marked_complete only; trusted verification/resume is a
-- separate server-controlled operation and is not implemented by this RPC.
begin;
revoke all on function public.complete_assistant_human_handoff(uuid)
  from public, anon, authenticated;
commit;
