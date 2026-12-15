# Spec for manager-review

branch: claude/feature/manager-review

## Summary
Replace the "Review" placeholder with the manager review page. A manager sees every use case in the company with its author's name, can narrow the list by status and by department, and can change a use case's status and add or edit the manager comment. The database already allows exactly this: RLS lets managers read every use case and author profile, and the guard trigger lets a manager change only `status` and `manager_comment` on other people's use cases. Employees keep seeing "Not allowed" on this page, and the database refuses them anyway. This feature also covers the demo manager account the grader logs in with.

## Functional Requirements
- **Access**
  - The page is at `/review` and is reachable from the "Review" link that only managers see.
  - Employees who open it see "Not allowed"; logged-out visitors are sent to log in.
- **List**
  - Shows all use cases, newest first, across every author and department.
  - Each row shows title, author's full name, department, AI tool, hours saved per week, status, created date and the current manager comment.
  - The problem text can be read without leaving the page (for example by expanding a row).
  - A count shows how many use cases match the current filters.
- **Filters**
  - A status filter: All, Idea, Testing, In use, Rejected.
  - A department filter: All plus every department loaded from the database.
  - Both filters work together, and a "Clear filters" action resets them.
  - The chosen filters are kept in the page address, so refreshing or sharing the link keeps them.
  - An empty result shows a clear "no use cases match" message.
- **Review a use case**
  - From each row, the manager can change the status and add, edit or clear the manager comment, then save.
  - Only `status` and `manager_comment` are sent; nothing else about the use case can be changed from this page.
  - While saving, the controls are disabled so a double click doesn't save twice. On success the row updates in place and a short confirmation shows. On failure the error is shown in plain words and the previous values stay.
  - Unsaved edits can be cancelled, returning the row to its saved values.
  - A blank comment is stored as no comment.
- **After review**
  - The author sees the new status and comment in My use cases (already supported).
- **Demo manager**
  - A demo manager account exists for the grader. It is created in the Supabase dashboard and its role is set to `manager` by hand. Its password is shared with the grader and never committed.

## Possible Edge Cases
- A use case is deleted by its author while the manager has it open: saving should report "not found" instead of failing silently.
- Two managers review the same use case at the same time: the last save wins; the row shows what was saved.
- A manager reviews their own use case: allowed, since managers may change status anyway.
- An author without a full name (for example an old sign-up): show their email-free fallback such as "Unknown author", not a blank.
- A department filter for a department with no use cases shows the empty message.
- An unknown status or department in the page address is ignored and treated as All.
- Long comments and titles must not break the layout.
- A manager whose role is removed while the page is open: the next save fails with "not allowed" from the database.

## Acceptance Criteria
- A manager sees all use cases, including ones just created by a new employee, with the author's name.
- Filtering by status, by department, and by both, shows only matching use cases and the correct count.
- A manager can change a status and add a comment; the change persists after a refresh.
- Back in the employee's account, the new status and comment are visible on their use case.
- Only `status` and `manager_comment` change; title, problem, tool, department and hours are untouched.
- An employee opening `/review` sees "Not allowed", and the database refuses an employee status change.
- Refreshing `/review` with filters in the address keeps the filters and does not return a 404.
- A demo manager account exists and can log in.

## Open Questions
- Should status and comment be saved together with one button, or should status save instantly when chosen? The default is one Save button per row for both.
- Should the list be paginated? With course-sized data, one list is enough; pagination can wait.
- Should the manager also be able to filter by AI tool or search by title? Not required; left out unless wanted.
- Should managers see the author's email as well as their name? Emails live in the auth system, not in `profiles`; the default is name only.

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- The review page lists every use case returned, with the author's name, newest first.
- Status and department filters narrow the list, combine, and can be cleared; filters are read from the page address.
- Saving a review sends only `status` and `manager_comment`, and a blank comment is sent as no comment.
- A failed save shows an error and keeps the previous values.
- An employee sees "Not allowed" on the review page.
- The database security test still passes: a manager can change status and comment, an employee cannot.
