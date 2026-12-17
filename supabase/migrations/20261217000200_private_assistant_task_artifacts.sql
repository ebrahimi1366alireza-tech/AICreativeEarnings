-- Private storage for assistant-generated text task artifacts.
-- The worker writes with the service role only after verifying job ownership.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'assistant-task-artifacts',
  'assistant-task-artifacts',
  false,
  409600,
  array['text/markdown', 'text/markdown; charset=utf-8', 'text/plain']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owners read own assistant task artifacts" on storage.objects;
create policy "Owners read own assistant task artifacts"
on storage.objects for select to authenticated
using (
  bucket_id = 'assistant-task-artifacts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1
    from public.assistant_jobs j
    where j.id::text = (storage.foldername(name))[2]
      and j.owner_id = (select auth.uid())
  )
);

-- No authenticated INSERT/UPDATE policy is intentionally provided.
-- Only the worker service role may write artifacts; no public object access or signed URL is created.
