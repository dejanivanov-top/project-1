-- The categorize-use-case function saves a category only if the use case's
-- text is still the text it categorized (text_hash unchanged). Checking the
-- text rather than updated_at means a manager's status change made meanwhile
-- doesn't throw away a valid answer.
revoke select (updated_at) on public.use_cases from service_role;
grant select (text_hash) on public.use_cases to service_role;
