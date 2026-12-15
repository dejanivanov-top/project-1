# Spec for code-review-fixes

branch: claude/feature/code-review-fixes

## Summary
Fixes for the nine findings of a code review of the two stretch goals (auto-categorization and screenshot attachments). Categories must follow edits and never be saved for text that has since changed. The categorization function must not let a logged-in user run up the Anthropic bill with arbitrary text. Long descriptions must still get a category. Storage itself must enforce one screenshot per use case. A few screenshot UI details and a timestamp detail are also corrected.

## Functional Requirements
- Re-categorize after edits: when an author saves an edit that changes the title or the problem, the use case is categorized again in the background, as after a create. Edits that change neither keep the current category.
- Categorize only stored use cases: the function accepts only a use case id. It reads the title and problem from the database (only rows the caller can read) and ignores any text in the request.
- No repeat billing: the database remembers which text the current category belongs to. If the stored title and problem are unchanged since the last categorization, the function returns the saved category without calling Claude. A user can therefore cause at most one Claude call per real edit of their own use case.
- Long text: titles and problems of any length can be categorized. The text sent to Claude is trimmed to a fixed maximum, and the request is not refused.
- No stale saves: the function saves its answer only if the use case has not been edited while Claude was answering. Otherwise it saves nothing, and the newer request saves the category.
- Users still cannot set the category, or the record of which text it belongs to.
- A category saved by the server does not change the use case's "last changed" time (`updated_at`). Only real edits do.
- One screenshot per use case, enforced by Storage: each use case has exactly one possible file name for its image. Storage refuses any other name, so repeated uploads replace the single file instead of adding new ones. Errors from removing a file are checked and reported where it matters.
- Edit page: if the current screenshot's preview cannot be loaded, the page says so and still offers "Remove screenshot".
- Edit page: the preview link lasts long enough for a normal editing session (one hour).
- Review page: closing the screenshot viewer before the image has loaded keeps it closed.

## Possible Edge Cases 
- A title or problem edited twice quickly: only the category for the latest text is saved.
- An edit that changes only the hours, tool or department: no new categorization.
- The function called for a use case the caller can't read: "not found", with no Claude call.
- The function called with text but no id: refused.
- Existing use cases from before this change: their current categories count as matching their current text, so they aren't re-categorized for no reason.
- Replacing a screenshot: the single file is overwritten, and no second file appears.
- An upload under any other name in a use case's folder, or for someone else's use case: refused.
- A manager changing a status: this still updates `updated_at` as before, and does not re-categorize.

## Acceptance Criteria 
- Editing a use case's title or problem updates its category within a few seconds; other edits leave it unchanged.
- Calling the function for an unchanged use case returns its category without a Claude call (visible in the function's response).
- A request with no use case id is refused.
- A problem longer than 4,000 characters still gets a category.
- A category is never saved over a newer edit.
- Storage refuses a second file name in a use case's folder, and replacing an image keeps exactly one file.
- The edit page offers "Remove screenshot" even when the preview fails, and the preview keeps working for an hour.
- Hiding the screenshot viewer during loading keeps it hidden.
- The categorization save leaves `updated_at` unchanged.
- All existing tests and the acceptance checklist still pass.

## Open Questions 
- None. The user approved fixing all nine findings on one branch.

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- Saving an edit that changes the title or problem calls categorization; other edits don't.
- The function's input check requires a use case id and trims long text.
- The screenshot path is fixed per use case; attaching overwrites it; remove errors are reported.
- The edit page shows "Remove screenshot" when the preview fails.
- The viewer stays closed when hidden during loading.
- SQL checks: users can't set the category record; a server category save keeps `updated_at`; Storage refuses any file name other than the fixed one.
