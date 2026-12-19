-- ARCHIVAL COPY ONLY: publishable API key literal redacted from this recovery copy.
-- Original exact SQL remains in production supabase_migrations.schema_migrations for comparison.
-- Do not move this file into supabase/migrations or apply it.
create or replace function public.get_assistant_worker_secret()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'assistant_worker_secret'
  order by created_at desc
  limit 1;
$$;
revoke all on function public.get_assistant_worker_secret() from public, anon, authenticated;
grant execute on function public.get_assistant_worker_secret() to service_role;

select vault.create_secret(encode(gen_random_bytes(48), 'hex'), 'assistant_worker_secret', 'Authentication secret for the private assistant queue worker');

select cron.unschedule(jobid) from cron.job where jobname = 'assistant-jobs-worker';

select cron.schedule(
  'assistant-jobs-worker',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://hkbyijbvkymwnsgyoqmm.supabase.co/functions/v1/assistant-jobs-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', '[REDACTED_PUBLISHABLE_KEY]',
        'Authorization', 'Bearer [REDACTED_PUBLISHABLE_KEY]',
        'x-assistant-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'assistant_worker_secret' order by created_at desc limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    );
  $job$
);
