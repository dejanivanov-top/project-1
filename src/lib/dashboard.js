// Dashboard metrics. Built with the new-dashboard-card skill
// (.claude/skills/new-dashboard-card/SKILL.md): pure functions over the
// use-case rows a manager can read, one per card, each with its rule below.
import { AI_TOOLS, CATEGORIES, STATUSES } from './constants'

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export const isInUse = (uc) => uc.status === 'In use'

// Adds hours in whole hundredths so 1.25 + 0.15 is exactly 1.4.
export function sumHours(rows) {
  const hundredths = rows.reduce((total, uc) => total + Math.round(Number(uc.hours_saved_per_week || 0) * 100), 0)
  return hundredths / 100
}

// At most one decimal, no trailing ".0": 8.9 → "8.9", 4.65 → "4.7", 3 → "3".
export function formatHours(hours) {
  const tenths = Math.round(Math.round(Number(hours) * 100) / 10)
  return String(tenths / 10)
}

// Highest value first; ties in alphabetical order of the label.
export function byValueThenName(a, b) {
  return b.value - a.value || a.label.localeCompare(b.label)
}

// ---------------------------------------------------------------------------
/**
 * Card 1. Total hours saved per week.
 * Rule: sum of hours_saved_per_week over use cases with status "In use" only.
 * @returns {{ hours: number, count: number }} hours and the number of use cases in use
 */
export function totalHoursInUse(useCases) {
  const inUse = useCases.filter(isInUse)
  return { hours: sumHours(inUse), count: inUse.length }
}

// ---------------------------------------------------------------------------
/**
 * Card 2. Use cases per status.
 * Rule: count of use cases per status, all four statuses in workflow order
 * (Idea → Testing → In use → Rejected), zeros included.
 * @returns {{ key: string, label: string, value: number }[]}
 */
export function countByStatus(useCases) {
  return STATUSES.map((status) => ({
    key: status,
    label: status,
    value: useCases.filter((uc) => uc.status === status).length,
  }))
}

// ---------------------------------------------------------------------------
/**
 * Card 3. Hours saved by department.
 * Rule: sum of hours over "In use" use cases per department; every department
 * listed (zero when nothing is in use); highest first, ties alphabetical.
 * @returns {{ key: string, label: string, value: number }[]}
 */
export function hoursByDepartment(useCases, departments) {
  const inUse = useCases.filter(isInUse)
  return departments
    .map((d) => ({
      key: d.id,
      label: d.name,
      value: sumHours(inUse.filter((uc) => uc.department_id === d.id)),
    }))
    .sort(byValueThenName)
}

// ---------------------------------------------------------------------------
/**
 * Card 4. Most used AI tools.
 * Rule: number of use cases per tool over every status except "Rejected";
 * all five tools listed; most used first, ties alphabetical. Each row also
 * carries the tool's hours from "In use" use cases.
 * @returns {{ key: string, label: string, value: number, hours: number }[]}
 */
export function toolUsage(useCases) {
  const active = useCases.filter((uc) => uc.status !== 'Rejected')
  const inUse = useCases.filter(isInUse)
  return AI_TOOLS.map((tool) => ({
    key: tool,
    label: tool,
    value: active.filter((uc) => uc.ai_tool === tool).length,
    hours: sumHours(inUse.filter((uc) => uc.ai_tool === tool)),
  })).sort(byValueThenName)
}

// ---------------------------------------------------------------------------
/**
 * Card 5. Use cases per category.
 * Rule: count of use cases per AI-assigned category over all statuses; all
 * seven categories listed (zeros included), most first, ties alphabetical.
 * Use cases not categorized yet (or with an unknown value) are counted in a
 * final "Uncategorized" row, shown only when there are any.
 * @returns {{ key: string, label: string, value: number }[]}
 */
export function countByCategory(useCases) {
  const rows = CATEGORIES.map((category) => ({
    key: category,
    label: category,
    value: useCases.filter((uc) => uc.category === category).length,
  })).sort(byValueThenName)
  const uncategorized = useCases.filter((uc) => !CATEGORIES.includes(uc.category)).length
  if (uncategorized > 0) rows.push({ key: 'uncategorized', label: 'Uncategorized', value: uncategorized })
  return rows
}
