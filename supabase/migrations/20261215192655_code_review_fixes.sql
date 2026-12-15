-- Code review fixes for the two stretch goals.

-- 1. Remember which text the current category belongs to.
--    text_hash is computed by the database from the stored title and problem;
--    categorized_hash is the text_hash the categorize-use-case function last
--    categorized. When they match, the category is current and the function
--    returns it without calling Claude again.
alter table public.use_cases
  add column text_hash text generated always as (md5(title || E'\n' || problem)) stored,
  add column categorized_hash text;

-- 2. Guard trigger: users can't set categorized_hash either, and a category
--    save by the server (no user id) keeps updated_at unchanged.
create or replace function private.guard_use_case()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := (select auth.uid());
  is_manager boolean;
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    -- Only a server write that touches nothing but the category keeps the old
    -- "last changed" time. (text_hash is generated after this trigger runs.)
    if uid is null
       and (to_jsonb(new) - 'category' - 'categorized_hash' - 'updated_at' - 'text_hash')
           = (to_jsonb(old) - 'category' - 'categorized_hash' - 'updated_at' - 'text_hash') then
      new.updated_at := old.updated_at;
    else
      new.updated_at := now();
    end if;
    if new.user_id is distinct from old.user_id then
      raise exception 'The author of a use case cannot be changed'
        using errcode = '42501';
    end if;
  end if;

  if uid is null then
    return new;
  end if;

  if (tg_op = 'INSERT' and (new.category is not null or new.categorized_hash is not null))
     or (tg_op = 'UPDATE' and (new.category is distinct from old.category
                               or new.categorized_hash is distinct from old.categorized_hash)) then
    raise exception 'The category is set automatically and cannot be changed by hand'
      using errcode = '42501';
  end if;

  is_manager := private.is_manager();

  if tg_op = 'INSERT' then
    if not is_manager and (new.status <> 'Idea' or new.manager_comment is not null) then
      raise exception 'Only a manager can set the status or the manager comment'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if not is_manager then
    if new.status is distinct from old.status
       or new.manager_comment is distinct from old.manager_comment then
      raise exception 'Only a manager can change the status or the manager comment'
        using errcode = '42501';
    end if;
  elsif old.user_id <> uid then
    if (to_jsonb(new) - 'status' - 'manager_comment' - 'updated_at' - 'text_hash')
       is distinct from (to_jsonb(old) - 'status' - 'manager_comment' - 'updated_at' - 'text_hash') then
      raise exception 'A manager can change only the status and the manager comment of another user''s use case'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- Existing categories belong to the current text.
update public.use_cases set categorized_hash = text_hash where category is not null;

-- 3. The server saves the category only if the row wasn't edited meanwhile,
--    so it may read updated_at, and it writes categorized_hash with category.
grant select (updated_at), update (categorized_hash) on public.use_cases to service_role;

-- 4. One screenshot per use case: its only possible file is
--    <author id>/<use case id>/screenshot. Uploads overwrite that one file.
alter table public.use_cases drop constraint use_cases_screenshot_path_check;
alter table public.use_cases add constraint use_cases_screenshot_path_check check (
  screenshot_path is null
  or screenshot_path = user_id::text || '/' || id::text || '/screenshot'
);

drop policy "Authors upload screenshots of their own use cases" on storage.objects;
drop policy "Authors replace screenshots of their own use cases" on storage.objects;

create policy "Authors upload screenshots of their own use cases"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'screenshots'
    and exists (
      select 1 from public.use_cases u
      where u.user_id = (select auth.uid())
        and name = u.user_id::text || '/' || u.id::text || '/screenshot'
    )
  );

create policy "Authors replace screenshots of their own use cases"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'screenshots'
    and exists (
      select 1 from public.use_cases u
      where u.user_id = (select auth.uid())
        and name = u.user_id::text || '/' || u.id::text || '/screenshot'
    )
  );
