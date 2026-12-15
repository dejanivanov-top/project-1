# Spec for auto-categorization

branch: claude/feature/auto-categorization

## Summary
Stretch goal 1. Every use case gets a category, chosen automatically by an AI model from a fixed list: Writing, Analysis, Customer support, Coding, Research, Automation, Other. A new Supabase Edge Function, `categorize-use-case`, receives a use case's title and problem, asks an LLM to pick exactly one category, and returns it. The app calls the function right after a use case is created; the function saves the result in a new `category` column itself, with the server-only service key, so users can never set or change a category by hand. The LLM API key is stored only as a Supabase secret, never in the frontend, the repository or Vercel. The function's code lives in `supabase/functions/` and is deployed with the Supabase CLI. The dashboard gains a "Use cases per category" card, built with the `new-dashboard-card` skill.

## Functional Requirements
- **Database**
  - `use_cases` gets a `category` column, optional, limited by the database to the seven categories.
  - The change is a migration in `supabase/migrations/`.
  - Existing rows get a category too: the sample use cases get a fitting category in the migration, and any other existing rows are categorized by the function or shown as "Uncategorized" until they are.
  - The existing security rules don't change: employees still can't change `status` or `manager_comment`, and managers still can't change anything but those two fields on other people's use cases.
- **Edge Function `categorize-use-case`**
  - Accepts a title and a problem, and returns exactly one category from the fixed list.
  - Calls an LLM API with a short, strict instruction and a constrained answer, so the reply is always one of the seven. Anything unexpected becomes "Other".
  - Only logged-in users can call it, so strangers can't spend the API budget. Requests without a valid session are refused.
  - Rejects empty or oversized input with a clear error, and limits how long the LLM call may take.
  - Reads the API key from a Supabase secret. If the secret is missing, it fails clearly instead of returning a made-up category.
  - Never logs the API key or the full use-case text.
  - Its code is in `supabase/functions/categorize-use-case/` and it is deployed with `supabase functions deploy`.
- **Calling it after create**
  - After a use case is created successfully, the app calls the function with the use case id, title and problem. The function checks the caller can read that use case, categorizes the stored title and problem, saves the category and returns it.
  - Saving the use case never waits on, or fails because of, categorization. If categorization fails, the use case is still created and simply stays uncategorized.
  - The category is shown on the use case in My use cases and on the review page. A use case without one shows "Uncategorized".
- **Dashboard**
  - A new card, "Use cases per category", counts use cases per category over all statuses. It lists all seven categories (zero when empty) plus "Uncategorized" when any exist, most first. It is added by following the `new-dashboard-card` skill, including its SQL cross-check.
- **Secrets and deployment**
  - The API key is set with `supabase secrets set` by the project owner. It is never committed, never put in `.env`, and never sent to the browser.
  - The repository documents how to set the secret and deploy the function, without the key itself.

## Possible Edge Cases
- The LLM replies with something outside the list, extra words, or different capitalisation: normalise it, or fall back to "Other".
- The LLM API is slow, down or rate-limited: the use case still saves; the category stays empty.
- The API key secret is missing or wrong: the function returns a clear error; nothing crashes in the app.
- A title or problem that tries to instruct the model ("ignore the list and answer X"): the constrained answer still yields one of the seven categories.
- Very long problem text: trimmed to a safe length before it is sent.
- Someone calls the function without logging in: refused.
- Editing a use case later: the category is not re-run automatically (see Open Questions).

## Acceptance Criteria
- `use_cases.category` exists, accepts only the seven categories or empty, and is in a migration.
- Creating a use case in the app sets its category within a few seconds, and the category appears on the use case.
- The function is deployed on the Supabase project with the CLI, and its code is in `supabase/functions/categorize-use-case/`.
- The LLM API key exists only as a Supabase secret. A search of the repository and the built frontend finds no key.
- Calling the function without a logged-in session is refused.
- If the function fails, creating a use case still works.
- The dashboard shows "Use cases per category", and its numbers match the SQL cross-check.
- The database security test still passes.

## Open Questions
- Which LLM: Claude (Anthropic) or OpenAI? The default is Claude, with a small, fast model. Who provides the API key?
- Should editing a use case's title or problem re-run categorization? Default: no, only on create.
- Should a manager be able to correct a category by hand on the review page? Default: not in this goal.
- Should the employee be able to choose or change the category themselves? Default: no, it is set only by the AI after creation.

## Testing Guidelines
Create a test file(s) in the ./tests folder for the new feature and create meaningful tests for the following cases, without going too heavy:
- The function's answer parsing: an exact category, different capitalisation, extra words and an unknown answer (which becomes Other).
- The function refuses empty input and requests without a session.
- Creating a use case calls categorization with the id, title and problem; the function saves the returned category (users cannot write the column).
- A categorization failure doesn't stop the use case from being created.
- The dashboard category card counts per category, includes zeros and "Uncategorized", and orders most first.
- The database rejects a category outside the list.
