-- 0006 — Storage buckets for videos, thumbnails and avatars
-- Files go in a folder named after the uploader's user id: <user_id>/<file>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('clips', 'clips', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime']),      -- 50 MB
  ('thumbnails', 'thumbnails', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']), -- 5 MB
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])        -- 2 MB
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read for media" on storage.objects;
create policy "Public read for media" on storage.objects for select
  using (bucket_id in ('clips', 'thumbnails', 'avatars'));

drop policy if exists "Upload to your own folder" on storage.objects;
create policy "Upload to your own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('clips', 'thumbnails', 'avatars')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Replace your own files" on storage.objects;
create policy "Replace your own files" on storage.objects for update to authenticated
  using (bucket_id in ('clips', 'thumbnails', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Delete your own files" on storage.objects;
create policy "Delete your own files" on storage.objects for delete to authenticated
  using (bucket_id in ('clips', 'thumbnails', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
