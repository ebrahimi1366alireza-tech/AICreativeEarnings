-- Private client media storage. Uploads are scoped to the signed-in owner and their own production order.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-deliverables',
  'client-deliverables',
  false,
  26214400,
  array[
    'image/jpeg','image/png','image/webp','image/gif',
    'video/mp4','video/webm',
    'audio/mpeg','audio/wav','audio/ogg','audio/flac',
    'application/pdf'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owners upload own client deliverables" on storage.objects;
create policy "Owners upload own client deliverables"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'client-deliverables'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.production_orders po
    where po.id::text = (storage.foldername(name))[2]
      and po.owner_id = (select auth.uid())
  )
);

drop policy if exists "Owners read own client deliverables" on storage.objects;
create policy "Owners read own client deliverables"
on storage.objects for select to authenticated
using (
  bucket_id = 'client-deliverables'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.production_orders po
    where po.id::text = (storage.foldername(name))[2]
      and po.owner_id = (select auth.uid())
  )
);

drop policy if exists "Owners delete own client deliverables" on storage.objects;
create policy "Owners delete own client deliverables"
on storage.objects for delete to authenticated
using (
  bucket_id = 'client-deliverables'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.production_orders po
    where po.id::text = (storage.foldername(name))[2]
      and po.owner_id = (select auth.uid())
  )
);
