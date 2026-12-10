alter table public.assistant_jobs
  add column if not exists discovery_key text
  generated always as (
    case
      when payload->>'discoverySource' = 'scheduled'
       and nullif(btrim(payload->>'sourceUrl'), '') is not null
      then md5(lower(btrim(payload->>'sourceUrl')))
      else null
    end
  ) stored;

create unique index if not exists assistant_jobs_owner_discovery_key_uq
  on public.assistant_jobs (owner_id, discovery_key)
  where discovery_key is not null;
