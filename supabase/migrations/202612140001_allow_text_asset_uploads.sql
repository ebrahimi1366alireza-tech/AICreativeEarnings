-- Allow the text MIME types accepted by the owner upload validator.
-- Keep the bucket private and preserve all existing allowed types.
do $$
begin
  if not exists (
    select 1 from storage.buckets where id = 'client-deliverables'
  ) then
    raise exception 'Required storage bucket client-deliverables does not exist';
  end if;

  update storage.buckets
  set allowed_mime_types = (
    select array_agg(distinct mime_type order by mime_type)
    from unnest(
      coalesce(allowed_mime_types, array[]::text[]) ||
      array[
        'text/plain',
        'text/markdown',
        'text/csv',
        'application/csv',
        'application/json',
        'text/json'
      ]::text[]
    ) as accepted(mime_type)
  )
  where id = 'client-deliverables';
end;
$$;
