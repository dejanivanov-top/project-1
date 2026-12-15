# Spec for frontend-auth-my-use-cases

branch: claude/feature/frontend-auth-my-use-cases

## Summary
Create the web app's frontend and its first two areas: email and password authentication (sign up, log in, log out) and "My use cases", where an employee lists, creates, edits and deletes their own AI use cases. The app talks to Supabase project "Project 1" (`petaafysahnqoveobcde`) with the anon (publishable) key only, and relies on the database's RLS and triggers for every security rule. This feature also sets up the shared page layout (header, navigation, footer with the GitHub link) and the routing, so that refreshing any page on Vercel does not return a 404. The manager review page and dashboard are separate later features; this one only prepares navigation room for them.

## Functional Requirements
- **App setup**
  - A frontend project in the repository, built as a single-page app that can be deployed to Vercel's free Hobby plan (originally Netlify; changed when its free credits ran out).
  - The Supabase URL and anon key come from environment settings, not hard-coded secrets. The `service_role` key is never used.
  - CLAUDE.md is updated with the chosen stack and its build, lint and test commands.
- **Shared layout**
  - Every page has a header with the app name and, when logged in, the user's name, links to the pages they can use and a log-out button.
  - Managers also see links to Review and Dashboard (the pages themselves come in later features; until then the links can be hidden or point to a placeholder).
  - Every page has a footer that links to the GitHub repository (`dejanivanov-top/project-1`).
- **Sign up**
  - Fields: full name, email and password. The full name is sent as sign-up data, so the database trigger stores it on the profile. The form never sends a role.
  - No department at sign-up: RLS lets only logged-in users read `departments`, so the list cannot load on the sign-up page. The department is chosen on each use case, from a dropdown loaded after login.
  - Clear messages for an email already in use, a weak or too short password and missing fields.
  - If the project requires email confirmation, the page says to check the inbox; otherwise the user is logged in and taken to My use cases.
- **Log in and log out**
  - Log in with email and password; a wrong password shows a clear error.
  - Log out ends the session and returns to the login page.
  - The session survives a page refresh.
- **Route protection**
  - Every page except login and sign-up requires a logged-in user; visitors are redirected to the login page and, after logging in, return to the page they asked for.
  - Logged-in users who open login or sign-up are sent to My use cases.
  - Manager-only pages (added later) show a "not allowed" message to employees. The database still enforces this.
- **My use cases (list)**
  - Shows only the current user's use cases, newest first.
  - Each row shows title, AI tool, hours saved per week and status. The manager comment is visible on the use case when one exists.
  - An empty state invites the user to add their first use case.
- **Create and edit**
  - Form fields: title, problem, AI tool (ChatGPT, Claude, Copilot, Gemini, Other), department (dropdown from the database, defaulting to the user's profile department when it has one) and hours saved per week.
  - Status and manager comment are shown read-only on edit and are never sent by the form; a new use case starts as Idea.
  - Validation in the form mirrors the database rules: title and problem required, hours 0 or more, tool from the list. Database errors are still shown in plain words if they occur.
- **Delete**
  - Each own use case can be deleted after an in-page confirmation (not a browser pop-up).
- **Deployment**
  - A Vercel configuration that builds the app and serves the app's entry page for every path, so refreshing any page does not return a 404.

## Possible Edge Cases
- The session expires while a form is open: saving should send the user to log in instead of failing silently.
- A use case was deleted or changed by its author in another tab: editing it should show "not found" rather than crash.
- A user opens the edit page of someone else's use case by URL: RLS returns nothing, so the page shows "not found".
- A manager editing their own use case through My use cases: the form still does not send status or comment.
- The departments list fails to load: the form shows an error instead of an empty dropdown.
- Decimal hours such as 1.5 must be accepted; text or negative values must not.
- Very long titles or problems should not break the list layout.
- Email confirmation is on and the user tries to log in before confirming: show a clear message.
- Double-clicking save must not create two use cases.

## Acceptance Criteria
- The deployed app loads over https, and the login page shows no console errors.
- A new user can sign up, log in and log out; their profile gets the chosen name and the role `employee`.
- Pages behind login redirect to the login page when logged out.
- An employee can create a use case; it appears at the top of My use cases with status Idea.
- The employee can edit and delete their own use case.
- The employee never sees use cases created by other users.
- Status and manager comment set by a manager are visible to the author and cannot be changed by them.
- The department dropdown shows the departments from the database.
- Refreshing any page on Vercel does not return a 404.
- The footer links to the GitHub repository.
- No `service_role` key appears in the code, the repository or Vercel settings.

## Open Questions
- ~~Frontend stack~~ Decided: Vite + React (JavaScript) + supabase-js, styled with Tailwind, with a client-side router.
- Should email confirmation stay on? The grader needs to sign up and log in quickly; turning it off in Supabase makes that immediate.
- Should a user be able to change their name and department after sign-up (a small profile page), or is that out of scope for now?
- Should the department on a use case always be the author's department, or can they choose another one? The spec currently lets them choose, defaulting to their own.

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- The sign-up form requires name, email and password, and never sends a role.
- Protected pages redirect to login when there is no session.
- My use cases lists only the user's own rows, newest first.
- The use-case form validates title, problem, tool and hours, and does not send status or manager comment.
- Deleting asks for confirmation before removing the use case.
- The footer contains the GitHub repository link.
