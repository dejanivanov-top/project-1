-- Row level security, the sign-up trigger, role protection and the
-- employee lock on use_cases.status / use_cases.manager_comment.
--
-- Role checks read public.profiles.role, never user_metadata.

-- Helpers live in a schema the API does not expose, so they cannot be
-- called as RPCs, only used inside policies and triggers.
create schema if not exists private;
grant usage on schema private to authenticated;

-- Security definer so policies on profiles can call it without recursing
-- into the profiles policies.
create function private.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'manager'
  );
$$;

revoke all on function private.is_manager() from public;
grant execute on function private.is_manager() to authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up trigger: every new auth user gets an employee profile.
-- The role is never read from the client.
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dept_text text := new.raw_user_meta_data ->> 'department_id';
  dept_id   uuid;
begin
  if dept_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into dept_id from public.departments where id = dept_text::uuid;
  end if;

  insert into public.profiles (id, full_name, department_id, role)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    dept_id,
    'employee'
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- use_cases guard: runs before every insert and update.
--  * Employees may not set status (other than Idea) or manager_comment, and
--    may not change either afterwards: the request fails with an error.
--  * Managers may change only status and manager_comment on other people's
--    use cases.
--  * user_id and created_at never change; updated_at is set on every change.
-- Requests without a logged-in user (migrations, the dashboard, service
-- role) are not checked: anon has no table access at all.
-- ---------------------------------------------------------------------------
create function private.guard_use_case()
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
    new.updated_at := now();
    new.created_at := old.created_at;
    if new.user_id is distinct from old.user_id then
      raise exception 'The author of a use case cannot be changed'
        using errcode = '42501';
    end if;
  end if;

  if uid is null then
    return new;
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
    if (to_jsonb(new) - 'status' - 'manager_comment' - 'updated_at')
       is distinct from (to_jsonb(old) - 'status' - 'manager_comment' - 'updated_at') then
      raise exception 'A manager can change only the status and the manager comment of another user''s use case'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_use_case() from public;

create trigger use_cases_guard
  before insert or update on public.use_cases
  for each row execute function private.guard_use_case();

-- ---------------------------------------------------------------------------
-- Table privileges. anon gets nothing; authenticated gets only what the
-- policies below can allow.
-- ---------------------------------------------------------------------------
revoke all on public.departments, public.profiles, public.use_cases from anon, authenticated;

grant select on public.departments to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, department_id) on public.profiles to authenticated; -- never role
grant select, insert, update, delete on public.use_cases to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.departments enable row level security;
alter table public.profiles    enable row level security;
alter table public.use_cases   enable row level security;

-- departments: every logged-in user can read them.
create policy "Logged-in users can read departments"
  on public.departments for select to authenticated
  using (true);

-- profiles
create policy "Users read their own profile, managers read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_manager()));

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- use_cases
create policy "Employees read their own use cases, managers read all"
  on public.use_cases for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_manager()));

create policy "Users create their own use cases"
  on public.use_cases for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users update their own use cases"
  on public.use_cases for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Managers update any use case"
  on public.use_cases for update to authenticated
  using ((select private.is_manager()))
  with check ((select private.is_manager()));

create policy "Users delete their own use cases"
  on public.use_cases for delete to authenticated
  using (user_id = (select auth.uid()));
