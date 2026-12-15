import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../src/lib/api'
import {
  countByStatus,
  formatHours,
  hoursByDepartment,
  sumHours,
  toolUsage,
  totalHoursInUse,
} from '../../src/lib/dashboard'
import { renderApp } from './helpers'

vi.mock('../../src/lib/api', () => ({
  fetchAllUseCases: vi.fn(),
  fetchDepartments: vi.fn(),
  fetchMyUseCases: vi.fn(async () => []),
}))

// Shared sample for every dashboard card (see the new-dashboard-card skill).
// Expected numbers below are worked out by hand from this table:
//
//  # | dept    | tool    | hours | status
//  1 | Sales   | ChatGPT | 3     | In use
//  2 | Sales   | Claude  | 2.5   | Testing
//  3 | IT      | Claude  | 4.5   | In use
//  4 | IT      | Gemini  | 6     | Testing
//  5 | Finance | Copilot | 1.25  | In use
//  6 | Finance | Claude  | 5     | Idea
//  7 | HR      | Other   | 1     | Rejected
//  8 | Sales   | Claude  | 0.15  | In use
export const departments = [
  { id: 'd-fin', name: 'Finance' },
  { id: 'd-hr', name: 'HR' },
  { id: 'd-it', name: 'IT' },
  { id: 'd-sales', name: 'Sales' },
]

const row = (id, department_id, ai_tool, hours, status) => ({
  id, department_id, ai_tool, hours_saved_per_week: String(hours), status,
})

export const sample = [
  row('1', 'd-sales', 'ChatGPT', 3, 'In use'),
  row('2', 'd-sales', 'Claude', 2.5, 'Testing'),
  row('3', 'd-it', 'Claude', 4.5, 'In use'),
  row('4', 'd-it', 'Gemini', 6, 'Testing'),
  row('5', 'd-fin', 'Copilot', 1.25, 'In use'),
  row('6', 'd-fin', 'Claude', 5, 'Idea'),
  row('7', 'd-hr', 'Other', 1, 'Rejected'),
  row('8', 'd-sales', 'Claude', 0.15, 'In use'),
]

describe('helpers', () => {
  it('adds decimal hours without floating-point noise', () => {
    expect(sumHours([{ hours_saved_per_week: '0.1' }, { hours_saved_per_week: '0.2' }])).toBe(0.3)
  })

  it('formats hours with at most one decimal and no trailing .0', () => {
    expect(formatHours(8.9)).toBe('8.9')
    expect(formatHours(4.65)).toBe('4.7')
    expect(formatHours(3)).toBe('3')
    expect(formatHours(0)).toBe('0')
  })
})

describe('card 1: total hours per week (In use only)', () => {
  it('sums only In use hours', () => {
    // 3 + 4.5 + 1.25 + 0.15
    expect(totalHoursInUse(sample)).toEqual({ hours: 8.9, count: 4 })
  })

  it('is zero when nothing is in use', () => {
    expect(totalHoursInUse(sample.filter((r) => r.status !== 'In use'))).toEqual({ hours: 0, count: 0 })
  })
})

describe('card 2: use cases per status', () => {
  it('lists all four statuses in workflow order and adds up to the total', () => {
    const rows = countByStatus(sample)
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ['Idea', 1],
      ['Testing', 2],
      ['In use', 4],
      ['Rejected', 1],
    ])
    expect(rows.reduce((t, r) => t + r.value, 0)).toBe(sample.length)
  })

  it('shows zeros for empty statuses', () => {
    expect(countByStatus([]).map((r) => r.value)).toEqual([0, 0, 0, 0])
  })
})

describe('card 3: hours by department (In use only)', () => {
  it('counts only In use hours, lists every department, highest first', () => {
    expect(hoursByDepartment(sample, departments).map((r) => [r.label, r.value])).toEqual([
      ['IT', 4.5],
      ['Sales', 3.15], // 3 + 0.15; the Testing 2.5 is ignored
      ['Finance', 1.25], // the Idea 5 is ignored
      ['HR', 0], // only a Rejected use case
    ])
  })

  it('orders ties alphabetically', () => {
    const rows = hoursByDepartment([], departments)
    expect(rows.map((r) => r.label)).toEqual(['Finance', 'HR', 'IT', 'Sales'])
  })
})

describe('card 4: most used AI tools (excluding Rejected)', () => {
  it('counts use cases per tool, all five tools, most used first, with In use hours', () => {
    expect(toolUsage(sample).map((r) => [r.label, r.value, r.hours])).toEqual([
      ['Claude', 4, 4.65], // #2, #3, #6, #8; hours from #3 and #8
      ['ChatGPT', 1, 3],
      ['Copilot', 1, 1.25],
      ['Gemini', 1, 0], // only Testing
      ['Other', 0, 0], // only Rejected
    ])
  })
})

describe('bad data (skill convention 6)', () => {
  it('puts a row with a missing department or unknown tool in no bucket, without crashing', () => {
    const odd = [
      { id: 'x1', department_id: null, ai_tool: 'Grok', hours_saved_per_week: '2', status: 'In use' },
      { id: 'x2', department_id: 'gone', ai_tool: null, hours_saved_per_week: null, status: 'In use' },
    ]
    const rows = [...sample, ...odd]
    // The total still counts them: they are real In use use cases.
    expect(totalHoursInUse(rows)).toEqual({ hours: 10.9, count: 6 })
    // But no department or tool bucket picks them up.
    expect(hoursByDepartment(rows, departments).map((r) => r.value)).toEqual([4.5, 3.15, 1.25, 0])
    expect(toolUsage(rows).map((r) => r.value)).toEqual([4, 1, 1, 1, 0])
  })
})

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.fetchAllUseCases.mockResolvedValue(sample)
    api.fetchDepartments.mockResolvedValue(departments)
  })

  const asManager = {
    user: { id: 'mgr-1', email: 'mgr@example.com' },
    profile: { id: 'mgr-1', full_name: 'Mia Manager', role: 'manager' },
  }

  it('shows the four cards with numbers from the data', async () => {
    renderApp('/dashboard', asManager)

    const total = await screen.findByRole('region', { name: /hours saved per week/i })
    expect(within(total).getByText('8.9')).toBeInTheDocument()
    expect(within(total).getByText(/4 use cases in use/)).toBeInTheDocument()

    const status = screen.getByRole('region', { name: /use cases per status/i })
    expect(within(within(status).getByRole('row', { name: /^In use/ })).getByText('4')).toBeInTheDocument()

    const dept = screen.getByRole('region', { name: /hours by department/i })
    const deptRows = within(dept).getAllByRole('row').slice(1)
    expect(deptRows[0]).toHaveTextContent('IT')
    expect(deptRows[0]).toHaveTextContent('4.5')

    const tools = screen.getByRole('region', { name: /most used ai tools/i })
    const toolRows = within(tools).getAllByRole('row').slice(1)
    expect(toolRows[0]).toHaveTextContent('Claude')
    expect(toolRows[0]).toHaveTextContent('4.7 h') // 4.65 hours in use, shown with one decimal
  })

  it('shows an empty-state hint when there are no use cases', async () => {
    api.fetchAllUseCases.mockResolvedValue([])
    renderApp('/dashboard', asManager)
    expect(await screen.findByText(/no use cases yet/i)).toBeInTheDocument()
  })

  it('shows "Not allowed" to an employee', async () => {
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument()
    expect(api.fetchAllUseCases).not.toHaveBeenCalled()
  })
})
