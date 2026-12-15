-- Stretch goal 1: AI auto-categorization.
-- Adds use_cases.category, lets only the server (the categorize-use-case
-- Edge Function, which uses the service role) set it, and categorizes the
-- sample use cases.

alter table public.use_cases
  add column category text
  check (category in ('Writing', 'Analysis', 'Customer support', 'Coding', 'Research', 'Automation', 'Other'));

create index use_cases_category_idx on public.use_cases (category);

-- Guard trigger, extended: logged-in users (employees and managers) can never
-- set or change category. Requests without a user (the Edge Function's
-- service-role client, migrations, the dashboard) can. Everything else is
-- unchanged from the security migration.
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

  if (tg_op = 'INSERT' and new.category is not null)
     or (tg_op = 'UPDATE' and new.category is distinct from old.category) then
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
    if (to_jsonb(new) - 'status' - 'manager_comment' - 'updated_at')
       is distinct from (to_jsonb(old) - 'status' - 'manager_comment' - 'updated_at') then
      raise exception 'A manager can change only the status and the manager comment of another user''s use case'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- Categories for the sample use cases (seed data, so chosen by hand here;
-- new use cases are categorized by the Edge Function).
update public.use_cases u
set category = s.category
from (values
  ('Draft follow-up emails after demos', 'Writing'),
  ('Summarise discovery call notes', 'Writing'),
  ('Research prospects before calls', 'Research'),
  ('First drafts of blog posts', 'Writing'),
  ('Social media post variations', 'Writing'),
  ('Generate campaign images', 'Other'),
  ('Explain budget variances', 'Analysis'),
  ('Spreadsheet formula help', 'Analysis'),
  ('Classify supplier invoices', 'Automation'),
  ('Write scripts for user onboarding', 'Coding'),
  ('Answer common helpdesk questions', 'Customer support'),
  ('Draft job descriptions', 'Writing')
) as s(title, category)
where u.title = s.title
  and u.user_id in (
    'a1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222',
    'a3333333-3333-4333-8333-333333333333', 'a4444444-4444-4444-8444-444444444444'
  );
