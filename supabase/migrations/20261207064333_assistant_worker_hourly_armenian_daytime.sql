select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'assistant-jobs-worker'),
  schedule := '0 4-15 * * *',
  command := $job$
    select net.http_post(
      url := 'https://hkbyijbvkymwnsgyoqmm.supabase.co/functions/v1/assistant-jobs-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_mt2ZWdxuFUQDKmBnV0JUsw_Ph-x-HvM',
        'Authorization', 'Bearer sb_publishable_mt2ZWdxuFUQDKmBnV0JUsw_Ph-x-HvM',
        'x-assistant-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'assistant_worker_secret' order by created_at desc limit 1)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $job$
);
