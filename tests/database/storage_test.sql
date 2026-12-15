-- Storage security tests for screenshot attachments (stretch goal 2).
--
-- Like security_test.sql: one transaction that rolls back, each check acting
-- as a real logged-in user (role + JWT claims, as Storage and PostgREST do).
-- Ends with 'ALL STORAGE TESTS PASSED'. File type and size limits are bucket
-- settings enforced by the Storage API, so check 1 reads them here and the
-- API itself is tested by uploading through it (see the pull request).

begin;

create function pg_temp.act_as(uid uuid, r text default 'authenticated')
returns void language plpgsql as $$
begin
  perform set_config('role', r, true);
  perform set_config('request.jwt.claims',
    case when uid is null then '{"role":"anon"}'
         else json_build_object('sub', uid, 'role', r)::text end, true);
end $$;

create function pg_temp.reset_user()
returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Deleting rows straight from storage.objects in SQL is normally blocked so
-- files aren't orphaned; allow it here only to test the delete policy.
select set_config('storage.allow_delete_query', 'true', true);

-- Setup: two employees, a manager, one use case each for the employees.
insert into auth.users (id, aud, role, email, raw_user_meta_data) values
  ('5e100000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'st.emp1@example.com', '{"full_name":"St Emp One"}'),
  ('5e200000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'st.emp2@example.com', '{"full_name":"St Emp Two"}'),
  ('5e300000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'st.mgr@example.com',  '{"full_name":"St Manager"}');
update public.profiles set role = 'manager' where id = '5e300000-0000-4000-8000-000000000003';
insert into public.use_cases (id, user_id, title, problem, ai_tool, department_id) values
  ('5c100000-0000-4000-8000-000000000001', '5e100000-0000-4000-8000-000000000001', 'Emp1 case', 'x', 'Claude',
   (select id from public.departments where name = 'IT')),
  ('5c200000-0000-4000-8000-000000000002', '5e200000-0000-4000-8000-000000000002', 'Emp2 case', 'x', 'Claude',
   (select id from public.departments where name = 'IT'));

-- 1. The bucket is private and limited to images up to 5 MB.
do $$
declare b storage.buckets;
begin
  select * into b from storage.buckets where id = 'screenshots';
  if b.id is null then raise exception 'FAIL 1: bucket missing'; end if;
  if b.public then raise exception 'FAIL 1b: bucket is public'; end if;
  if b.file_size_limit is distinct from 5242880 then raise exception 'FAIL 1c: size limit is not 5 MB'; end if;
  if not (b.allowed_mime_types @> array['image/png','image/jpeg','image/webp','image/gif']
          and array_length(b.allowed_mime_types, 1) = 4) then
    raise exception 'FAIL 1d: allowed types are not exactly the four image types';
  end if;
end $$;

-- 2. The author uploads into their own folder and records the path.
select pg_temp.act_as('5e100000-0000-4000-8000-000000000001');
do $$
begin
  insert into storage.objects (bucket_id, name, owner_id)
  values ('screenshots', '5e100000-0000-4000-8000-000000000001/5c100000-0000-4000-8000-000000000001/screenshot',
          '5e100000-0000-4000-8000-000000000001');
  update public.use_cases
     set screenshot_path = '5e100000-0000-4000-8000-000000000001/5c100000-0000-4000-8000-000000000001/screenshot'
   where id = '5c100000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL 2: author could not record the screenshot'; end if;
  if (select count(*) from storage.objects where bucket_id = 'screenshots') <> 1 then
    raise exception 'FAIL 2b: author cannot see their own screenshot';
  end if;

  -- Not into someone else's use case, even inside their own folder.
  begin
    insert into storage.objects (bucket_id, name)
    values ('screenshots', '5e100000-0000-4000-8000-000000000001/5c200000-0000-4000-8000-000000000002/screenshot');
    raise exception 'FAIL 2c: author uploaded for another user''s use case';
  exception when insufficient_privilege then null;
  end;

  -- One file per use case: any other name, even in the author's own folder,
  -- is refused, so uploads can only overwrite the single screenshot.
  begin
    insert into storage.objects (bucket_id, name)
    values ('screenshots', '5e100000-0000-4000-8000-000000000001/5c100000-0000-4000-8000-000000000001/second.png');
    raise exception 'FAIL 2e: author stored a second file for one use case';
  exception when insufficient_privilege then null;
  end;

  -- The row can't point at a file outside its own author/use case folder.
  begin
    update public.use_cases
       set screenshot_path = '5e200000-0000-4000-8000-000000000002/5c200000-0000-4000-8000-000000000002/screenshot'
     where id = '5c100000-0000-4000-8000-000000000001';
    raise exception 'FAIL 2d: a use case pointed at another user''s file';
  exception when check_violation then null;
  end;
end $$;

-- 3. Another employee can't see, upload over, rename or delete it.
--    (Inserting the same name again fails on the unique name; for another
--    employee the policy refuses it first.)
select pg_temp.act_as('5e200000-0000-4000-8000-000000000002');
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'screenshots') then
    raise exception 'FAIL 3: employee sees another employee''s screenshot';
  end if;
  begin
    insert into storage.objects (bucket_id, name)
    values ('screenshots', '5e100000-0000-4000-8000-000000000001/5c100000-0000-4000-8000-000000000001/screenshot');
    raise exception 'FAIL 3b: employee uploaded into another employee''s folder';
  exception when insufficient_privilege then null;
  end;
  update storage.objects set name = name || '.moved' where bucket_id = 'screenshots';
  if found then raise exception 'FAIL 3c: employee changed another employee''s file'; end if;
  delete from storage.objects where bucket_id = 'screenshots';
  if found then raise exception 'FAIL 3d: employee deleted another employee''s file'; end if;
end $$;

-- 4. A manager can view every screenshot but not upload, change or delete.
select pg_temp.act_as('5e300000-0000-4000-8000-000000000003');
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'screenshots') <> 1 then
    raise exception 'FAIL 4: manager cannot view the screenshot';
  end if;
  begin
    insert into storage.objects (bucket_id, name)
    values ('screenshots', '5e100000-0000-4000-8000-000000000001/5c100000-0000-4000-8000-000000000001/screenshot');
    raise exception 'FAIL 4b: manager uploaded a screenshot';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where bucket_id = 'screenshots';
  if found then raise exception 'FAIL 4c: manager deleted a screenshot'; end if;
  begin
    update public.use_cases set screenshot_path = null where id = '5c100000-0000-4000-8000-000000000001';
    raise exception 'FAIL 4d: manager removed the screenshot from another user''s use case';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. Logged-out visitors see nothing.
select pg_temp.act_as(null, 'anon');
do $$
declare n int;
begin
  begin
    select count(*) into n from storage.objects where bucket_id = 'screenshots';
    if n > 0 then raise exception 'FAIL 5: anon sees screenshots'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. The author can delete their own screenshot.
select pg_temp.act_as('5e100000-0000-4000-8000-000000000001');
do $$
begin
  delete from storage.objects where bucket_id = 'screenshots';
  if not found then raise exception 'FAIL 6: author could not delete their screenshot'; end if;
end $$;

select pg_temp.reset_user();
select 'ALL STORAGE TESTS PASSED' as result;

rollback;
