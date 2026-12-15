# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AI use-case tracker: employees log how they use AI at work, a manager reviews the entries, and a dashboard shows the hours AI saves per week, broken down by tool and by department. It is a Supabase-backed web app deployed on Vercel (free Hobby plan; moved from Netlify after its free credits ran out).

## Stack and commands

- Vite + React 19 (JavaScript, no TypeScript), React Router, `@supabase/supabase-js`, Tailwind CSS v4 (via `@tailwindcss/vite`). Tests: Vitest + Testing Library (jsdom).
- `npm run dev` starts the dev server, `npm run build` builds to `dist/`, `npm run lint` runs ESLint and `npm test` runs the Vitest suite in `tests/`.
- Database security tests: run [tests/database/security_test.sql](tests/database/security_test.sql) in the Supabase SQL editor (or through the MCP `execute_sql`). It rolls back and ends with `ALL SECURITY TESTS PASSED`. [tests/database/storage_test.sql](tests/database/storage_test.sql) does the same for the screenshot bucket and ends with `ALL STORAGE TESTS PASSED`.
- `.env` (git-ignored) holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; see `.env.example`. Vercel needs the same two variables (Project Settings → Environment Variables).
- `package.json` pins `@babel/core` through `overrides`, because `@babel/core` 7.29.20 was published without its matching `@babel/helpers`. Remove the pin once a fixed release exists.

## Edge Function

- Code: [supabase/functions/categorize-use-case/](supabase/functions/categorize-use-case/). `categories.ts` holds the pure helpers (tested by Vitest); `index.ts` is the Deno handler.
- Secrets (set by the owner, never committed): `npx supabase secrets set ANTHROPIC_API_KEY=... --remote=petaafysahnqoveobcde`. Optional `CATEGORIZE_MODEL` overrides the default model `claude-opus-5-5`.
- Deploy: `npx supabase functions deploy categorize-use-case --remote=petaafysahnqoveobcde --no-verify-jwt` (after `npx supabase login`). The function checks the caller itself with `auth.getUser`, because the gateway JWT check does not accept the new publishable keys and signing keys. The CLI asks for confirmation before changing production (`--yes` skips it, so use it only once the owner has agreed).
- The service role may only read `id` and `text_hash` and write `category` and `categorized_hash` on `use_cases` (migrations `grant_service_role_category`, `code_review_fixes`, `categorize_save_if_text_unchanged`); the security migration gives it no other table rights.

## Frontend layout

- `src/lib/`: the Supabase client, `api.js` (every query), `validation.js` (form rules that mirror the database checks, plus payload builders that never send `status`, `manager_comment` or `role`), `errors.js` (plain-word error messages) and `constants.js` (AI tools, statuses, GitHub URL).
- `src/auth/`: `AuthProvider` (session, plus the profile and role read from `profiles`) and route guards (`RequireAuth`, `PublicOnly`, `RequireManager`).
- `src/pages/` holds one component per page. `src/components/` holds the layout (header, nav, footer) and small UI pieces.
- "My use cases" queries filter by `user_id` as well as relying on RLS, because managers can read every row.
- Manager review (`/review`) loads every use case with the author name (`author:profiles(full_name)`), filters on the client, and keeps the filters in the address (`?status=&department=`). Saving sends only `status` and `manager_comment` (`src/lib/review.js`).
- Manager dashboard (`/dashboard`) computes every card in the browser from the rows managers can read, using pure functions in `src/lib/dashboard.js`. Hours count **only `In use`** use cases. To add or change a dashboard card, use the project skill `/new-dashboard-card` ([.claude/skills/new-dashboard-card/SKILL.md](.claude/skills/new-dashboard-card/SKILL.md)): it holds the conventions, the steps and a SQL cross-check query for every card.
- Auto-categorization: after a create, and after an edit that changes the title or problem, `categorizeUseCase` (`src/lib/api.js`) calls the Edge Function `categorize-use-case` in the background with only the use case id. The function reads the stored text (RLS decides access), trims very long text, and calls Claude only if `categorized_hash` differs from the generated `text_hash`; otherwise it returns the saved category (`cached: true`). It saves with the service role only if the text is unchanged since it read it (otherwise 409), and that save keeps `updated_at`. The guard trigger stops users from setting `category` or `categorized_hash`. A failure never blocks the save.
- Screenshots: one image per use case in the private Storage bucket `screenshots`, always at `<author id>/<use case id>/screenshot`. Storage accepts no other name, so an upload overwrites the one file. The bucket allows only PNG, JPEG, WebP and GIF up to 5 MB. Storage policies let only the author upload, replace or delete, and the author and managers view, through short-lived signed links (`screenshotUrl` in `src/lib/api.js`; the edit page asks for one hour). The image is saved after the use case; a failed upload never undoes the save. Deleting a use case deletes its image.
- `vercel.json` builds the app and rewrites every path to `index.html`, so refreshing a page doesn't return a 404.

## Workflow

- Start every feature with `/spec <short idea>` ([.claude/commands/spec.md](.claude/commands/spec.md)). It needs a clean working tree. It creates a `claude/feature/<slug>` branch and writes `_specs/<slug>.md` from [_specs/template.md](_specs/template.md). Plan from that spec.
- Work on feature branches and merge to `main` through pull requests. Never commit straight to `main`.
- Each spec asks for tests in `./tests`.
- The grader tests the deployed app against [_specs/acceptance-checklist.md](_specs/acceptance-checklist.md). Keep every item on it passing.

## Roles

- **employee**: every new sign-up gets this role. An employee can create, read, edit and delete only their own use cases. They can see the status and manager comment on those use cases but cannot change them.
- **manager**: someone becomes a manager only when the role is set by hand in the Supabase dashboard. Users can never choose or change their own role. A manager can read all use cases, filter them by status and department, change the status, add or edit a comment, and see the dashboard.

## Data model (keep these names)

The table and column names are fixed by the course, so keep them. You may add columns.

- `departments`: `id` uuid PK, `name` text (for example Sales, Marketing, Finance, HR, IT)
- `profiles`: `id` uuid PK → `auth.users`, `full_name` text (entered at sign-up), `department_id` → departments, `role` text (`employee` | `manager`, default `employee`), `created_at` timestamptz default now()
- `use_cases`: `id` uuid PK, `user_id` → profiles (the author), `title` text required, `problem` text required, `ai_tool` (`ChatGPT` | `Claude` | `Copilot` | `Gemini` | `Other`), `department_id` → departments, `hours_saved_per_week` numeric ≥ 0, `status` (`Idea` | `Testing` | `In use` | `Rejected`, default `Idea`), `manager_comment` text optional, `created_at` default now(), `updated_at` set on every change. Added columns: `category` and `categorized_hash` (set only by the categorize-use-case function), `text_hash` (generated from title and problem) and `screenshot_path` (the author's image in Storage, or null)

All schema SQL, triggers and RLS policies go in `supabase/migrations/`, so the database can be rebuilt from the repository alone.

Supabase project: `Project 1` (ref `petaafysahnqoveobcde`, eu-west-1). Do not use or copy the older `ai-use-case-tracker` project (`ftcmddrufkebdddabzeq`); this app is rebuilt from scratch.

## Security rules (enforced in the database, never only in the UI)

- RLS is on for every table.
- Employees can select, insert, update and delete only rows where `user_id = auth.uid()`. UPDATE policies need both `USING` and `WITH CHECK`.
- Employees cannot change `status` or `manager_comment`, even on their own rows. RLS is per row, not per column, so enforce this with a trigger or a database function. Explain the options before writing one.
- Managers can read all use cases and update `status` and `manager_comment`.
- A trigger creates each new profile with role `employee`, whatever the client sends. Users cannot update their own `role`.
- All logged-in users can read `departments`.
- Base role checks on the `profiles.role` column, never on `user_metadata`, which users can edit.
- The frontend uses only the anon (publishable) key. The `service_role` key never goes in frontend code, the repository or Vercel.
- Test each rule as a real employee user. Reading another employee's use case must fail, and so must changing your own `status`.

## Required features

- Email and password auth: sign up, log in and log out. Pages behind login redirect to the login page.
- My use cases: the user's own use cases, newest first, showing title, tool, hours and status. Create, edit and delete forms. The department dropdown is loaded from the database.
- Manager review: all use cases with the author's name, status and department filters, status changes and a comment.
- Manager dashboard: total hours per week (status `In use` only), count of use cases per status, hours by department, and the most used AI tools. Cards or tables are enough.
- At least 10 sample use cases across at least 3 departments.
- A footer link to the GitHub repository.
