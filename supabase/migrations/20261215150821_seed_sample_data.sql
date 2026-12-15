-- Sample data: 4 sample employees and 12 use cases across 5 departments.
--
-- The sample employees exist only as authors. Their password is a random
-- value that is hashed and thrown away, so nobody can log in as them.
-- The sign-up trigger creates their profiles (role employee).
-- The demo manager is NOT created here: it is a real login whose password
-- must never be in the repository. See _specs/database-schema-rls.md.

with sample_users (id, email, full_name, dept) as (
  values
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'ana.sales@example.com',      'Ana Petrova',   'Sales'),
    ('a2222222-2222-4222-8222-222222222222'::uuid, 'marko.marketing@example.com', 'Marko Ilic',    'Marketing'),
    ('a3333333-3333-4333-8333-333333333333'::uuid, 'lena.finance@example.com',    'Lena Novak',    'Finance'),
    ('a4444444-4444-4444-8444-444444444444'::uuid, 'tom.it@example.com',          'Tom Berger',    'IT')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000', su.id, 'authenticated', 'authenticated', su.email,
  extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', su.full_name, 'department_id', d.id),
  now(), now(),
  '', '', '', '', '', '', '', ''
from sample_users su
join public.departments d on d.name = su.dept;

with sample (author, dept, title, problem, tool, hours, status, comment, age_days) as (
  values
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Sales', 'Draft follow-up emails after demos',
     'Writing a personalised follow-up after every product demo takes 15 minutes each.',
     'ChatGPT', 3.0, 'In use', 'Great result, roll out to the whole sales team.', 40),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Sales', 'Summarise discovery call notes',
     'Call notes are long and the key needs get lost before the proposal is written.',
     'Claude', 2.5, 'Testing', null, 21),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Sales', 'Research prospects before calls',
     'Preparing background on a new prospect means reading many web pages.',
     'Gemini', 1.5, 'Idea', null, 5),
    ('a2222222-2222-4222-8222-222222222222'::uuid, 'Marketing', 'First drafts of blog posts',
     'Each blog post needs an outline and a first draft before the expert review.',
     'Claude', 4.0, 'In use', 'Keep the expert review step.', 35),
    ('a2222222-2222-4222-8222-222222222222'::uuid, 'Marketing', 'Social media post variations',
     'We need several versions of each post for different channels.',
     'ChatGPT', 2.0, 'In use', null, 30),
    ('a2222222-2222-4222-8222-222222222222'::uuid, 'Marketing', 'Generate campaign images',
     'Stock images look generic and custom design takes days.',
     'Other', 1.0, 'Rejected', 'Brand and licensing concerns; revisit next year.', 25),
    ('a3333333-3333-4333-8333-333333333333'::uuid, 'Finance', 'Explain budget variances',
     'Monthly variance comments for each cost centre are written by hand.',
     'Copilot', 3.5, 'In use', 'Numbers must still be checked by the controller.', 28),
    ('a3333333-3333-4333-8333-333333333333'::uuid, 'Finance', 'Spreadsheet formula help',
     'Complex lookup and pivot formulas take a long time to get right.',
     'Copilot', 1.5, 'Testing', null, 14),
    ('a3333333-3333-4333-8333-333333333333'::uuid, 'Finance', 'Classify supplier invoices',
     'Invoices arrive in many formats and must be coded to the right account.',
     'Claude', 5.0, 'Idea', null, 3),
    ('a4444444-4444-4444-8444-444444444444'::uuid, 'IT', 'Write scripts for user onboarding',
     'Setting up accounts for new hires is repetitive manual work.',
     'Claude', 4.5, 'In use', 'Reviewed by security, approved.', 45),
    ('a4444444-4444-4444-8444-444444444444'::uuid, 'IT', 'Answer common helpdesk questions',
     'Many tickets ask the same password and VPN questions.',
     'Gemini', 6.0, 'Testing', 'Check the answers against the IT policy first.', 12),
    ('a4444444-4444-4444-8444-444444444444'::uuid, 'HR', 'Draft job descriptions',
     'HR asked IT for help writing technical job descriptions faster.',
     'ChatGPT', 2.0, 'Idea', null, 2)
)
insert into public.use_cases (
  user_id, department_id, title, problem, ai_tool, hours_saved_per_week,
  status, manager_comment, created_at, updated_at
)
select s.author, d.id, s.title, s.problem, s.tool, s.hours, s.status, s.comment,
       now() - make_interval(days => s.age_days), now() - make_interval(days => s.age_days)
from sample s
join public.departments d on d.name = s.dept;
