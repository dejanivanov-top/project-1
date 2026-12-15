-- The categorize-use-case Edge Function saves the AI category with the
-- service role. The security migration grants table rights only to
-- `authenticated`, so give the service role the least it needs: find a row by
-- id and write its category. Nothing else.
grant select (id), update (category) on public.use_cases to service_role;
