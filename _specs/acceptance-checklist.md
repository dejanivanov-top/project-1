# Acceptance checklist

The grader checks the deployed app against this list. Every feature spec should keep it passing.

- [ ] The URL opens over https and the login page loads without errors
- [ ] A new user can sign up, log in and log out
- [ ] As an employee, a new use case can be created and appears in My use cases with status Idea
- [ ] The employee can edit and delete their own use case
- [ ] The employee does not see use cases created by other users
- [ ] The demo manager can log in and sees all use cases, including the grader's
- [ ] The manager can filter by status and department, change a status and add a comment
- [ ] Back in the employee account, the new status and comment are visible
- [ ] The dashboard shows numbers that match the data
- [ ] Refreshing any page does not return a 404
- [ ] The footer links to the GitHub repository

## What each item needs

| Item | Delivered by |
|---|---|
| https, login page loads | Vercel deploy, login page |
| Sign up, log in, log out | Auth pages; sign-up trigger creates an `employee` profile |
| New use case starts as Idea | Database default and the employee lock on `status` |
| Edit and delete own use case | Employee RLS policies, My use cases forms |
| Employee doesn't see others' use cases | Employee select policy |
| Demo manager sees everything | A demo manager account whose login is handed to the grader (never committed), manager select policy |
| Filter, change status, comment | Manager review page, manager update rights |
| Employee sees the new status and comment | Employee can read, but not change, both fields |
| Dashboard numbers match | Dashboard queries (`In use` only for hours) |
| Refresh doesn't 404 | Vercel single-page-app rewrite (`vercel.json`) |
| Footer GitHub link | Shared layout footer |
