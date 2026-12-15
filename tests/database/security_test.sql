-- Database security tests for the AI use-case tracker.
--
-- Runs as one transaction and rolls back, so it leaves no data behind.
-- Each check acts as a real logged-in user: the role is switched to
-- `authenticated` (or `anon`) and the JWT claims carry the user's id, which
-- is exactly what PostgREST does for requests from the app.
-- A failing check raises an exception and stops the script; if it reaches
-- the end, the final row reports 'ALL SECURITY TESTS PASSED'.
--
-- Run it with the Supabase SQL editor, the Supabase MCP execute_sql tool, or
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/database/security_test.sql

begin;

-- Switch to a user: role 'authenticated' with that user's id, or 'anon'.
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

-- Setup (as the database owner): two employees and a manager.
-- emp1 tries to sign up as a manager through its metadata.
insert into auth.users (id, aud, role, email, raw_user_meta_data)
values
  ('e1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'test.emp1@example.com',
   jsonb_build_object('full_name', 'Test Emp One', 'role', 'manager',
                      'department_id', (select id from public.departments where name = 'Sales'))),
  ('e2000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'test.emp2@example.com',
   '{"full_name":"Test Emp Two","department_id":"not-a-uuid"}'),
  ('e3000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'test.mgr@example.com',
   '{"full_name":"Test Manager"}');

-- The manager role is set by hand, as in the Supabase dashboard.
update public.profiles set role = 'manager' where id = 'e3000000-0000-4000-8000-000000000003';

insert into public.use_cases (id, user_id, title, problem, ai_tool, department_id, hours_saved_per_week)
values ('c2000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000002',
        'Emp2 private case', 'Only emp2 and managers may see this', 'Claude',
        (select id from public.departments where name = 'IT'), 2);

-- 1. Sign-up creates an employee profile whatever the client sends.
do $$
begin
  if (select role from public.profiles where id = 'e1000000-0000-4000-8000-000000000001') <> 'employee' then
    raise exception 'FAIL 1: sign-up with role=manager did not get an employee profile';
  end if;
  if (select department_id from public.profiles where id = 'e2000000-0000-4000-8000-000000000002') is not null then
    raise exception 'FAIL 1b: an invalid department id was stored';
  end if;
end $$;

-- 2. Employee cannot read another employee's use case or profile.
select pg_temp.act_as('e1000000-0000-4000-8000-000000000001');
do $$
begin
  if exists (select 1 from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL 2: employee read another employee''s use case';
  end if;
  if exists (select 1 from public.use_cases where user_id <> 'e1000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL 2b: employee sees use cases of other users';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'FAIL 2c: employee sees other profiles';
  end if;
  if (select count(*) from public.departments) < 5 then
    raise exception 'FAIL 2d: logged-in user cannot read departments';
  end if;
end $$;

-- 3. Employee can create, edit and delete their own use case; it starts as Idea.
do $$
declare r public.use_cases;
begin
  insert into public.use_cases (id, title, problem, ai_tool, department_id, hours_saved_per_week)
  values ('c1000000-0000-4000-8000-000000000001', 'Emp1 case', 'A problem', 'ChatGPT',
          (select id from public.departments where name = 'Sales'), 1.5)
  returning * into r;
  if r.status <> 'Idea' or r.user_id <> 'e1000000-0000-4000-8000-000000000001' then
    raise exception 'FAIL 3: new use case did not start as Idea for its author';
  end if;

  update public.use_cases set title = 'Emp1 case edited', hours_saved_per_week = 2
  where id = 'c1000000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL 3b: employee could not edit own use case'; end if;
end $$;

-- 4. Employee cannot set status or manager_comment, on insert or update.
do $$
begin
  begin
    insert into public.use_cases (title, problem, ai_tool, department_id, status)
    values ('Sneaky', 'x', 'Claude', (select id from public.departments where name = 'Sales'), 'In use');
    raise exception 'FAIL 4: employee inserted a use case with status In use';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.use_cases (title, problem, ai_tool, department_id, manager_comment)
    values ('Sneaky', 'x', 'Claude', (select id from public.departments where name = 'Sales'), 'Approved!');
    raise exception 'FAIL 4b: employee inserted a use case with a manager comment';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.use_cases set status = 'In use' where id = 'c1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 4c: employee changed the status of own use case';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.use_cases set manager_comment = 'Looks great' where id = 'c1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 4d: employee changed the manager comment of own use case';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. Employee cannot touch other rows, hand a row away, or change their role.
do $$
begin
  update public.use_cases set title = 'hacked' where id = 'c2000000-0000-4000-8000-000000000002';
  if found then raise exception 'FAIL 5: employee updated another employee''s use case'; end if;

  delete from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002';
  if found then raise exception 'FAIL 5b: employee deleted another employee''s use case'; end if;

  begin
    update public.use_cases set user_id = 'e2000000-0000-4000-8000-000000000002'
    where id = 'c1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 5c: employee handed a use case to another user';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set role = 'manager' where id = 'e1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 5d: employee changed own role';
  exception when insufficient_privilege then null;
  end;

  update public.profiles set full_name = 'Test Emp One Renamed' where id = 'e1000000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL 5e: employee could not update own name'; end if;
end $$;

-- 6. The database rejects invalid data.
do $$
begin
  begin
    insert into public.use_cases (title, problem, ai_tool, department_id, hours_saved_per_week)
    values ('Bad', 'x', 'Claude', (select id from public.departments where name = 'Sales'), -1);
    raise exception 'FAIL 6: negative hours accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.use_cases (title, problem, ai_tool, department_id)
    values ('   ', 'x', 'Claude', (select id from public.departments where name = 'Sales'));
    raise exception 'FAIL 6b: blank title accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.use_cases (title, problem, ai_tool, department_id)
    values ('Bad', 'x', 'Grok', (select id from public.departments where name = 'Sales'));
    raise exception 'FAIL 6c: unknown AI tool accepted';
  exception when check_violation then null;
  end;
end $$;

-- 7. Manager reads all use cases and profiles, and changes status and comment.
select pg_temp.act_as('e3000000-0000-4000-8000-000000000003');
do $$
begin
  if (select count(*) from public.use_cases) < 12 then
    raise exception 'FAIL 7: manager does not see all use cases';
  end if;
  if not exists (select 1 from public.use_cases where id = 'c1000000-0000-4000-8000-000000000001') then
    raise exception 'FAIL 7b: manager does not see a new sign-up''s use case';
  end if;
  if (select count(*) from public.profiles) < 3 then
    raise exception 'FAIL 7c: manager cannot read author profiles';
  end if;

  update public.use_cases set status = 'In use', manager_comment = 'Approved for the team'
  where id = 'c1000000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL 7d: manager could not change status and comment'; end if;

  begin
    update public.use_cases set title = 'Manager rewrote this'
    where id = 'c1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 7e: manager changed the title of another user''s use case';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set role = 'manager' where id = 'e1000000-0000-4000-8000-000000000001';
    raise exception 'FAIL 7f: a manager changed a role through the API';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 8. Back as the employee: the new status and comment are visible; delete works.
select pg_temp.act_as('e1000000-0000-4000-8000-000000000001');
do $$
begin
  if not exists (select 1 from public.use_cases
                 where id = 'c1000000-0000-4000-8000-000000000001'
                   and status = 'In use' and manager_comment = 'Approved for the team') then
    raise exception 'FAIL 8: employee cannot see the manager''s status and comment';
  end if;

  delete from public.use_cases where id = 'c1000000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL 8b: employee could not delete own use case'; end if;
end $$;

-- 9. Anonymous requests read nothing.
select pg_temp.act_as(null, 'anon');
do $$
declare n int;
begin
  begin
    select count(*) into n from public.use_cases;
    if n > 0 then raise exception 'FAIL 9: anon read use cases'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.profiles;
    if n > 0 then raise exception 'FAIL 9b: anon read profiles'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.departments;
    if n > 0 then raise exception 'FAIL 9c: anon read departments'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

-- 10. The category is set only by the server (the categorize-use-case Edge
--     Function, which uses the service role). Users can't set or change it.
select pg_temp.act_as('e2000000-0000-4000-8000-000000000002');
do $$
begin
  begin
    insert into public.use_cases (title, problem, ai_tool, department_id, category)
    values ('Self-categorized', 'x', 'Claude', (select id from public.departments where name = 'IT'), 'Coding');
    raise exception 'FAIL 10: employee set a category on create';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.use_cases set category = 'Coding' where id = 'c2000000-0000-4000-8000-000000000002';
    raise exception 'FAIL 10b: employee changed the category of own use case';
  exception when insufficient_privilege then null;
  end;
end $$;

select pg_temp.act_as('e3000000-0000-4000-8000-000000000003');
do $$
begin
  begin
    update public.use_cases set category = 'Writing' where id = 'c2000000-0000-4000-8000-000000000002';
    raise exception 'FAIL 10c: manager changed a category by hand';
  exception when insufficient_privilege then null;
  end;
end $$;

-- As the server (no user id, like the Edge Function's service-role client).
select pg_temp.reset_user();
do $$
begin
  update public.use_cases set category = 'Research' where id = 'c2000000-0000-4000-8000-000000000002';
  if not found then raise exception 'FAIL 10d: the server could not save a category'; end if;
  begin
    update public.use_cases set category = 'Poetry' where id = 'c2000000-0000-4000-8000-000000000002';
    raise exception 'FAIL 10e: an unknown category was accepted';
  exception when check_violation then null;
  end;
end $$;

-- The employee can read the category the server set.
select pg_temp.act_as('e2000000-0000-4000-8000-000000000002');
do $$
begin
  if (select category from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002') is distinct from 'Research' then
    raise exception 'FAIL 10f: employee cannot read the saved category';
  end if;
end $$;

-- 11. Users can't set the record of which text a category belongs to, and a
--     category save by the server keeps the "last changed" time.
select pg_temp.act_as('e2000000-0000-4000-8000-000000000002');
do $$
begin
  begin
    update public.use_cases set categorized_hash = 'x' where id = 'c2000000-0000-4000-8000-000000000002';
    raise exception 'FAIL 11: employee set categorized_hash';
  exception when insufficient_privilege then null;
  end;
end $$;

select pg_temp.reset_user();
do $$
declare before timestamptz;
begin
  update public.use_cases set updated_at = now() - interval '1 day' where id = 'c2000000-0000-4000-8000-000000000002';
  select updated_at into before from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002';
  -- The server write must not bump it ...
  update public.use_cases set category = 'Coding', categorized_hash = text_hash
  where id = 'c2000000-0000-4000-8000-000000000002';
  if (select updated_at from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002') <> before then
    raise exception 'FAIL 11b: a category save changed updated_at';
  end if;
end $$;

-- ... but a real edit by the author still does, and makes the category stale.
select pg_temp.act_as('e2000000-0000-4000-8000-000000000002');
do $$
begin
  update public.use_cases set title = 'Emp2 case renamed' where id = 'c2000000-0000-4000-8000-000000000002';
  if (select updated_at from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002') < now() - interval '1 minute' then
    raise exception 'FAIL 11c: an author edit did not update updated_at';
  end if;
  if (select categorized_hash = text_hash from public.use_cases where id = 'c2000000-0000-4000-8000-000000000002') then
    raise exception 'FAIL 11d: the category still counts as current after the text changed';
  end if;
end $$;

select pg_temp.reset_user();
select 'ALL SECURITY TESTS PASSED' as result;

rollback;
