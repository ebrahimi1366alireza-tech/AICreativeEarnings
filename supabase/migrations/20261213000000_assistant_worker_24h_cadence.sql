-- Run the assistant queue worker every 15 minutes, 24 hours a day.
-- pg_cron evaluates this expression in UTC; the cadence therefore includes
-- midnight and noon in Armenia as well as every other hour.
-- Each invocation claims at most one existing queued job. Discovery remains
-- paused unless the explicit discover_and_process action is supplied.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'assistant-jobs-worker'),
  schedule := '*/15 * * * *'
);
