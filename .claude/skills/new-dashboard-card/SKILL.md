---
name: new-dashboard-card
description: Add one number or breakdown to the manager dashboard of the AI use-case tracker, following the project's conventions (In use rule for hours, rounding, ordering, zero buckets), with a unit test and a SQL cross-check so the number matches the database. Use when asked to add, change or fix a dashboard card, metric, KPI or breakdown, for example "add a card for average hours per use case" or "show hours by AI tool".
---

# Add a dashboard card

The manager dashboard (`/dashboard`) shows numbers the grader checks against the
database. Every card is built the same way so the numbers are correct, tested and
easy to verify. Follow these steps for each new card, in order.

## Where things live

| Piece | File |
|---|---|
| Metric calculations (pure functions, no React, no Supabase) | `src/lib/dashboard.js` |
| Page and card components | `src/pages/DashboardPage.jsx`, `src/components/DashboardCards.jsx` |
| Data loading (already done, reuse it) | `fetchAllUseCases()` and `fetchDepartments()` in `src/lib/api.js` |
| Unit and page tests, with the shared sample | `tests/frontend/dashboard.test.jsx` |
| SQL cross-checks for every card | the "Cross-check queries" section at the end of this file |

The page loads all use cases once (RLS returns every row only to managers) and every
card is calculated in the browser from those rows. Don't add a new query per card.

## Project conventions (apply to every card)

1. **Hours count only `In use` use cases.** Ideas, tests and rejected use cases
   save no time yet. Counts of use cases may include other statuses, but the label
   must say which ones.
2. **Say the rule in the label.** For example "Hours saved per week · In use only"
   or "Use cases per tool · excluding Rejected".
3. **Show every bucket, including zeros.** Breakdowns list all statuses
   (`STATUSES`), all AI tools (`AI_TOOLS`) or all departments (from
   `fetchDepartments()`), not only the ones that have data.
4. **Order:** breakdowns by value, highest first, ties alphabetical by name.
   Status breakdowns keep the fixed workflow order Idea → Testing → In use → Rejected.
5. **Rounding:** add hours with `sumHours()` (it works in hundredths to avoid
   floating-point noise) and display them with `formatHours()`: at most one decimal,
   no trailing `.0`.
6. **Bad data never crashes the page:** a missing department or an unknown tool
   goes to no bucket rather than throwing.
7. **Reuse the card components:** a single number uses `StatCard`; a breakdown uses
   `BreakdownCard` (a table with a simple proportional bar). Don't invent new card
   styles.

## Steps

1. **Write down the rule** in one sentence: what is counted or summed, which
   statuses, how it is ordered. Put that sentence in the card label and in the
   JSDoc comment of the metric function.
2. **Add the metric** to `src/lib/dashboard.js` as a pure function that takes the
   use-case rows (and departments if it needs them) and returns plain data: a
   number, or an array of `{ key, label, value }` rows. Use the shared helpers
   (`sumHours`, `byValueThenName`, `isInUse`).
3. **Test it** in `tests/frontend/dashboard.test.jsx` against the shared `sample`
   rows. Check the exact expected numbers, a zero bucket, the ordering, and that
   statuses outside the rule are ignored. Work the expected numbers out by hand
   from the sample, not by calling the function.
4. **Show it** in `DashboardPage.jsx` with `StatCard` or `BreakdownCard`, passing
   the label from step 1. Add a page-test assertion that the card's title and one
   number appear.
5. **Cross-check against the database.** Add the card's SQL query to the
   "Cross-check queries" section below, run it on the Supabase project (MCP
   `execute_sql` or the SQL editor), and compare it with what the dashboard shows in
   the browser for the same data. They must be equal.
6. **Run the checks:** `npm test`, `npm run lint` and `npm run build` must all pass.
   Then mention the new card in the pull request description.

## Cross-check queries

Run these as the database owner (SQL editor or MCP). Each must match its card.

**Total hours per week (In use only)**
```sql
select coalesce(sum(hours_saved_per_week), 0) as hours, count(*) as in_use
from public.use_cases where status = 'In use';
```

**Use cases per status**
```sql
select s.status, count(u.id) as use_cases
from unnest(array['Idea','Testing','In use','Rejected']) with ordinality as s(status, ord)
left join public.use_cases u on u.status = s.status
group by s.status, s.ord order by s.ord;
```

**Hours by department (In use only)**
```sql
select d.name, coalesce(sum(u.hours_saved_per_week) filter (where u.status = 'In use'), 0) as hours
from public.departments d left join public.use_cases u on u.department_id = d.id
group by d.name order by hours desc, d.name;
```

**Most used AI tools (excluding Rejected), with In use hours**
```sql
select t.tool,
       count(u.id) filter (where u.status <> 'Rejected') as use_cases,
       coalesce(sum(u.hours_saved_per_week) filter (where u.status = 'In use'), 0) as in_use_hours
from unnest(array['ChatGPT','Claude','Copilot','Gemini','Other']) as t(tool)
left join public.use_cases u on u.ai_tool = t.tool
group by t.tool order by use_cases desc, t.tool;
```

**Use cases per category (all statuses; Uncategorized only if any)**
```sql
select coalesce(c.category, 'Uncategorized') as category, count(u.id) as use_cases
from (select unnest(array['Writing','Analysis','Customer support','Coding','Research','Automation','Other']) as category
      union all select null) c
left join public.use_cases u
  on u.category = c.category
  or (c.category is null and (u.category is null or u.category not in
      ('Writing','Analysis','Customer support','Coding','Research','Automation','Other')))
group by c.category
having c.category is not null or count(u.id) > 0
order by (c.category is null), use_cases desc, category;
```
