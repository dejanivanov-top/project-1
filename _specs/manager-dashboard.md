# Spec for manager-dashboard

branch: claude/feature/manager-dashboard

## Summary
Replace the "Dashboard" placeholder with the manager dashboard. It shows how much time AI saves the company each week and where: the total hours saved per week from use cases that are actually in use, how many use cases sit in each status, hours saved by department, and the most used AI tools. Cards and tables are enough. Every number must match the data in the database, because the grader checks that.

The dashboard is built with a new project skill, `new-dashboard-card` (`.claude/skills/new-dashboard-card/SKILL.md`). It describes the repeatable steps for adding one dashboard number the project's way, and each card in this feature is added by following it. This fulfils the course requirement to write a custom skill, use it while building the project and commit it.

## Functional Requirements
- **Access**
  - The page is at `/dashboard`, reachable from the "Dashboard" link that only managers see.
  - Employees see "Not allowed"; logged-out visitors are sent to log in. The data itself is protected by RLS: only managers can read every use case.
- **Card: total hours saved per week**
  - The sum of hours saved per week over use cases with status `In use` only.
  - Also shows how many use cases are in use, so the number is easy to check.
- **Card: use cases per status**
  - The count of use cases for each of Idea, Testing, In use and Rejected, always listing all four (zero when none), plus the total.
- **Card: hours saved by department**
  - Hours saved per week per department, counting `In use` use cases only, highest first.
  - Every department appears, with zero when it has nothing in use, so the list matches the departments table.
- **Card: most used AI tools**
  - The number of use cases per AI tool, most used first, over all statuses except `Rejected`.
  - Each tool also shows its hours saved per week from `In use` use cases.
  - All five tools appear, with zero when unused.
- **Shared rules for every card**
  - Each card's label says exactly what it counts (for example "In use only"), so nobody has to guess the rule.
  - Hours are shown with at most one decimal, without trailing ".0".
  - Ties are ordered alphabetically, so the order is stable.
  - The dashboard loads once and shows a loading state, an error message in plain words if loading fails, and a friendly empty state when there are no use cases.
- **The custom skill**
  - `.claude/skills/new-dashboard-card/SKILL.md` describes adding one dashboard number: define the rule, compute it as a small pure calculation, test it against a fixed sample, show it in a card with a label that states the rule, cross-check it against the database with a written SQL query, and run tests, lint and build.
  - The skill lists the project's dashboard conventions, including the `In use` rule for hours, rounding, ordering and showing zero buckets.
  - Each of the four cards is added by following the skill, and the skill is committed to the repository.

## Possible Edge Cases
- No use cases at all: cards show zeros and an empty-state hint, not errors.
- No use cases in use: total hours is 0 and every department shows 0.
- Decimal hours (for example 1.5 + 2.25) must add up without floating-point noise.
- A use case whose department or tool is missing or unexpected must not crash the page.
- A status change made on the review page should be reflected when the dashboard is opened again.
- A manager's own use cases count like anyone else's.
- Many departments or long names must not break the card layout.

## Acceptance Criteria
- A manager sees four cards: total hours per week (In use only), use cases per status, hours by department (In use only), and most used AI tools.
- Every number matches a direct database query for the same rule. The SQL used to check them is written in the skill.
- With the current data the total equals the sum of hours of the `In use` use cases, and the status counts add up to the total number of use cases.
- An employee opening `/dashboard` sees "Not allowed".
- Refreshing `/dashboard` doesn't return a 404.
- `.claude/skills/new-dashboard-card/SKILL.md` exists in the repository, describes the repeatable task, and was followed to build each card.

## Open Questions
- Should "most used AI tools" count all use cases or only those in use? The default counts every status except Rejected, and shows in-use hours next to each count.
- Should the dashboard offer a department or date filter? Not required; left out.
- Charts or plain cards and tables? Cards and tables are enough; simple bars inside the tables are a nice touch, not a requirement.

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- Total hours counts only `In use` use cases and adds decimals correctly.
- Status counts list all four statuses, including zeros, and add up to the total.
- Hours by department counts only `In use`, includes every department, and orders highest first with alphabetical ties.
- Tool usage excludes Rejected, includes all five tools, and orders by count.
- The dashboard page shows the four cards with numbers from a fixed sample.
- An employee sees "Not allowed" on the dashboard.
