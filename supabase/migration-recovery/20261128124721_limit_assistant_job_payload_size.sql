alter table public.assistant_jobs
  add constraint assistant_jobs_payload_size_check
  check (pg_column_size(payload) <= 16000);
