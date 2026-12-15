-- Stretch goal 2: one screenshot per use case, in a private Storage bucket.
--
-- Files live at  screenshots/<author id>/<use case id>/<file name>
-- so the Storage policies can tell who owns a file from its path alone.

-- 1. Which image belongs to a use case. The author sets it like any other of
--    their own fields (the guard trigger already stops managers changing it on
--    other people's rows). The check ties the path to this row's author and
--    id, so a row can't point at someone else's file.
alter table public.use_cases
  add column screenshot_path text
    constraint use_cases_screenshot_path_check check (
      screenshot_path is null
      or screenshot_path ~ ('^' || user_id::text || '/' || id::text || '/[A-Za-z0-9._-]{1,100}$')
    );

-- 2. The bucket: private (no public URLs), images only, at most 5 MB.
--    Type and size are enforced by Storage itself on every upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. Policies on storage.objects for this bucket.
--    View: the author (first folder is their id) or any manager.
create policy "Authors and managers view screenshots"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'screenshots'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_manager())
    )
  );

--    Upload: only into your own folder, and only for a use case you wrote.
create policy "Authors upload screenshots of their own use cases"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.use_cases u
      where u.id::text = (storage.foldername(name))[2]
        and u.user_id = (select auth.uid())
    )
  );

--    Replace: same rule before and after.
create policy "Authors replace screenshots of their own use cases"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.use_cases u
      where u.id::text = (storage.foldername(name))[2]
        and u.user_id = (select auth.uid())
    )
  );

--    Delete: only files in your own folder (also after the use case is gone,
--    so deleting a use case can clean up its image).
create policy "Authors delete their own screenshots"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
