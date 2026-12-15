# Spec for database-schema-rls

branch: claude/feature/database-schema-rls

## Summary
Build the complete database layer for the AI use-case tracker in the new Supabase project "Project 1" (ref `petaafysahnqoveobcde`). This covers the three tables fixed by the course (`departments`, `profiles`, `use_cases`), the trigger that creates a profile at sign-up, row level security for every table, the protections that stop employees from changing their role or a use case's review fields, and sample data for the dashboard. Every change is stored as a migration in `supabase/migrations/`, so the database can be rebuilt from the repository alone. The old `ai-use-case-tracker` project is not touched or copied. The project reference in CLAUDE.md is updated to the new project.

## Functional Requirements
- **Departments**
  - Table `departments` with `id` (uuid, primary key) and `name` (text, unique, required).
  - Seeded with at least Sales, Marketing, Finance, HR and IT.
  - Every logged-in user can read departments. Nobody can insert, update or delete them through the API.
- **Profiles**
  - Table `profiles` with `id` (uuid, primary key, references the auth user and is deleted with it), `full_name` (text), `department_id` (references departments), `role` (text, `employee` or `manager`, default `employee`) and `created_at` (default now).
  - When a user signs up, a trigger creates their profile. It takes the full name and department from the sign-up data. The role is always `employee`, whatever the client sends.
  - A user can read their own profile. A manager can read all profiles, so the review page can show author names.
  - A user can update their own `full_name` and `department_id` but never their `role`. The role changes only when set by hand in the Supabase dashboard.
- **Use cases**
  - Table `use_cases` with the course columns: `id`, `user_id` (the author, references profiles), `title` (required, not blank), `problem` (required, not blank), `ai_tool` (`ChatGPT`, `Claude`, `Copilot`, `Gemini` or `Other`), `department_id` (references departments), `hours_saved_per_week` (numeric, 0 or more), `status` (`Idea`, `Testing`, `In use` or `Rejected`, default `Idea`), `manager_comment` (optional), `created_at` (default now) and `updated_at`.
  - `updated_at` is set automatically on every change.
  - Employees can select, insert, update and delete only their own rows (`user_id` is their own id). Update rules check the row both before and after the change, so a row cannot be handed to another user.
  - Employees cannot set or change `status` or `manager_comment`, even on their own rows. A new row from an employee always starts as `Idea` with no comment. This is enforced in the database, with a trigger or a database function. The options are explained to the user before one is written.
  - Managers can read all use cases and can change `status` and `manager_comment` on any of them.
- **Role checks**
  - Every role check reads `profiles.role`, never the user's metadata.
  - A helper such as "is the current user a manager" is available to policies without causing recursive policy checks on `profiles`.
- **Sample data**
  - At least 10 sample use cases across at least 3 departments, covering every status and several AI tools, with realistic titles, problems and hours.
  - The sample authors are sample employee users. At least one sample manager account exists, with its role set the way the dashboard would set it.
  - One of them is the **demo manager** the grader logs in with. Its email and password are handed to the grader, never committed to the repository. Because managers read through RLS, it also sees use cases the grader creates during testing.
- **Project setup**
  - All schema, triggers, policies and seed data are applied to `petaafysahnqoveobcde` as migrations and saved in `supabase/migrations/`.
  - CLAUDE.md names the new project ref and region in place of the old one.
  - The security advisors report no errors after the migrations.

## Possible Edge Cases
- A sign-up that sends `role: manager` in its metadata must still get an `employee` profile.
- A sign-up with no department, or a department id that does not exist, must not break the sign-up.
- An employee who includes `status: 'In use'` or a `manager_comment` in an insert must not create a reviewed row.
- An employee who edits their own row and changes `status` at the same time must be refused (or have the change ignored; see Open Questions).
- An employee updating `user_id` to another user's id must fail.
- A manager editing their own use case as an author: they can change everything, since managers may change status anyway.
- Negative hours, empty titles and unknown AI tools must be rejected by the database, not only by the form.
- Deleting a user in the dashboard removes their profile; what happens to their use cases must be decided (cascade or block).
- A department in use by profiles or use cases should not be silently deletable.
- Anonymous (not logged-in) requests must see no data in any table.

## Acceptance Criteria
- The three tables exist in `petaafysahnqoveobcde` with the course names, columns, defaults and constraints, and RLS is on for each.
- A new sign-up gets a profile with role `employee`, even when it sends a different role.
- As a real employee: reading another employee's use case returns nothing, changing your own `status` fails, setting your own `manager_comment` fails, and changing your own `role` fails.
- As a real employee: creating, reading, editing and deleting your own use cases works.
- As a manager: all use cases are readable, and `status` and `manager_comment` can be changed on any use case.
- An anonymous request reads no rows from any table.
- At least 10 sample use cases across at least 3 departments are present.
- `supabase/migrations/` holds every change, in order, and applying them to an empty project rebuilds the same database.
- CLAUDE.md refers to the new project.
- A demo manager can log in and read every use case, including one created by a brand-new sign-up (see [acceptance-checklist.md](acceptance-checklist.md)).
- An employee can read the `status` and `manager_comment` a manager set on their own use case.
- The Supabase security advisors show no errors.

## Open Questions
- Lock enforcement: a trigger that rejects the change with an error, a trigger that silently keeps the old values, or column-level privileges combined with a manager-only database function? To be explained and chosen before writing it. Rejecting with a clear error is the likely default.
- When a user is deleted, should their use cases be deleted with them, or should the delete be blocked?
- Should a manager be able to edit the title, problem and other fields of someone else's use case, or only `status` and `manager_comment`? The rules say only those two; the default is to restrict managers to them.
- How are sample users created: through the auth admin API from a script, or inserted directly by a seed migration? Their passwords must not be committed in plain text if they are real logins.
- Should employees see other people's names on anything, or only their own profile?

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- Sign-up creates an `employee` profile, even when the sign-up asks for `manager`.
- An employee cannot read another employee's use case.
- An employee cannot change `status` or `manager_comment` on their own use case, and cannot insert a use case with a status other than `Idea`.
- An employee cannot change their own `role`.
- An employee can create, edit and delete their own use case.
- A manager can read every use case and change `status` and `manager_comment`.
- An anonymous client reads no use cases or profiles.
- Invalid data (negative hours, empty title, unknown tool) is rejected.
