import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../src/lib/api'
import { buildReviewPayload, filterUseCases, readFilters } from '../../src/lib/review'
import { renderApp } from './helpers'

vi.mock('../../src/lib/api', () => ({
  fetchAllUseCases: vi.fn(),
  fetchDepartments: vi.fn(),
  reviewUseCase: vi.fn(),
  fetchMyUseCases: vi.fn(async () => []),
}))

const manager = { id: 'mgr-1', email: 'mgr@example.com' }
const managerProfile = { id: 'mgr-1', full_name: 'Mia Manager', role: 'manager', department_id: null }
const asManager = { user: manager, profile: managerProfile }

const departments = [
  { id: 'd-it', name: 'IT' },
  { id: 'd-sales', name: 'Sales' },
]

const rows = [
  {
    id: 'u3', title: 'Helpdesk answers', problem: 'Same questions every day', ai_tool: 'Gemini',
    hours_saved_per_week: '6.00', status: 'Testing', manager_comment: null, created_at: '2026-12-14T10:00:00Z',
    department_id: 'd-it', author: { full_name: 'Tom Berger' }, departments: { name: 'IT' },
  },
  {
    id: 'u2', title: 'Follow-up emails', problem: 'Slow to write', ai_tool: 'ChatGPT',
    hours_saved_per_week: '3.00', status: 'In use', manager_comment: 'Great', created_at: '2026-12-10T10:00:00Z',
    department_id: 'd-sales', author: { full_name: 'Ana Petrova' }, departments: { name: 'Sales' },
  },
  {
    id: 'u1', title: 'Onboarding scripts', problem: 'Manual account setup', ai_tool: 'Claude',
    hours_saved_per_week: '4.50', status: 'In use', manager_comment: null, created_at: '2026-12-01T10:00:00Z',
    department_id: 'd-it', author: null, departments: { name: 'IT' },
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchAllUseCases.mockResolvedValue(rows)
  api.fetchDepartments.mockResolvedValue(departments)
})

function titles(list) {
  return within(list).getAllByRole('heading').map((h) => h.textContent)
}

describe('review helpers', () => {
  it('sends only status and comment, and a blank comment as null', () => {
    expect(buildReviewPayload({ status: 'Rejected', manager_comment: '  ', title: 'x' })).toEqual({
      status: 'Rejected',
      manager_comment: null,
    })
    expect(buildReviewPayload({ status: 'In use', manager_comment: ' Good ' })).toEqual({
      status: 'In use',
      manager_comment: 'Good',
    })
    expect(() => buildReviewPayload({ status: 'Done', manager_comment: '' })).toThrow()
  })

  it('reads filters from the address and ignores unknown values', () => {
    const params = new URLSearchParams('status=In+use&department=d-it')
    expect(readFilters(params, departments)).toEqual({ status: 'In use', department: 'd-it' })
    expect(readFilters(new URLSearchParams('status=Bogus&department=nope'), departments)).toEqual({
      status: '',
      department: '',
    })
  })

  it('combines status and department filters', () => {
    expect(filterUseCases(rows, { status: 'In use', department: 'd-it' }).map((r) => r.id)).toEqual(['u1'])
    expect(filterUseCases(rows, { status: '', department: '' })).toHaveLength(3)
  })
})

describe('Review page', () => {
  it('lists every use case with its author, newest first', async () => {
    renderApp('/review', asManager)
    const list = await screen.findByRole('list', { name: 'All use cases' })
    expect(titles(list)).toEqual(['Helpdesk answers', 'Follow-up emails', 'Onboarding scripts'])
    expect(within(list).getByText('Tom Berger')).toBeInTheDocument()
    expect(within(list).getByText('Unknown author')).toBeInTheDocument()
    expect(screen.getByText('3 of 3 use cases')).toBeInTheDocument()
  })

  it('filters by status and department together, and clears them', async () => {
    const user = userEvent.setup()
    renderApp('/review', asManager)
    await screen.findByRole('list', { name: 'All use cases' })

    await user.selectOptions(screen.getByLabelText('Status', { selector: '#filter-status' }), 'In use')
    expect(titles(screen.getByRole('list', { name: 'All use cases' }))).toEqual(['Follow-up emails', 'Onboarding scripts'])

    await user.selectOptions(screen.getByLabelText('Department', { selector: '#filter-department' }), 'IT')
    expect(titles(screen.getByRole('list', { name: 'All use cases' }))).toEqual(['Onboarding scripts'])
    expect(screen.getByText('1 of 3 use cases')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(titles(screen.getByRole('list', { name: 'All use cases' }))).toHaveLength(3)
  })

  it('applies filters from the address on load and shows an empty message', async () => {
    renderApp('/review?status=Rejected&department=d-sales', asManager)
    expect(await screen.findByText('No use cases match these filters')).toBeInTheDocument()
    expect(screen.getByLabelText('Status', { selector: '#filter-status' })).toHaveValue('Rejected')
  })

  it('saves a status change and comment, sending only those two fields', async () => {
    api.reviewUseCase.mockResolvedValue({ id: 'u3', status: 'In use', manager_comment: 'Approved' })
    const user = userEvent.setup()
    renderApp('/review', asManager)
    const list = await screen.findByRole('list', { name: 'All use cases' })
    const row = within(list).getAllByRole('listitem')[0]

    const save = within(row).getByRole('button', { name: 'Save review' })
    expect(save).toBeDisabled()

    await user.selectOptions(within(row).getByLabelText('Status'), 'In use')
    await user.type(within(row).getByLabelText('Manager comment'), 'Approved')
    await user.click(save)

    expect(api.reviewUseCase).toHaveBeenCalledWith('u3', { status: 'In use', manager_comment: 'Approved' })
    expect(await within(row).findByText('Saved')).toBeInTheDocument()
    expect(within(row).getAllByText('In use').length).toBeGreaterThan(0)
  })

  it('keeps a just-reviewed row visible under a filter it no longer matches, until filters change', async () => {
    api.reviewUseCase.mockResolvedValue({ id: 'u3', status: 'Rejected', manager_comment: null })
    const user = userEvent.setup()
    renderApp('/review?status=Testing', asManager)
    const list = await screen.findByRole('list', { name: 'All use cases' })
    const row = within(list).getAllByRole('listitem')[0]

    await user.selectOptions(within(row).getByLabelText('Status'), 'Rejected')
    await user.click(within(row).getByRole('button', { name: 'Save review' }))
    expect(await within(row).findByText('Saved')).toBeInTheDocument()
    expect(screen.getByText('Helpdesk answers')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Department', { selector: '#filter-department' }), 'IT')
    expect(await screen.findByText('No use cases match these filters')).toBeInTheDocument()
  })

  it('shows an error and keeps the edit when saving fails', async () => {
    api.reviewUseCase.mockRejectedValue({ code: '42501', message: 'not allowed' })
    const user = userEvent.setup()
    renderApp('/review', asManager)
    const list = await screen.findByRole('list', { name: 'All use cases' })
    const row = within(list).getAllByRole('listitem')[0]

    await user.selectOptions(within(row).getByLabelText('Status'), 'Rejected')
    await user.click(within(row).getByRole('button', { name: 'Save review' }))

    expect(await within(row).findByText('You are not allowed to do that.')).toBeInTheDocument()
    expect(within(row).getByLabelText('Status')).toHaveValue('Rejected')
    // The saved status badge is unchanged.
    expect(within(row).getByText('Testing', { selector: 'span' })).toBeInTheDocument()

    await user.click(within(row).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(within(row).getByLabelText('Status')).toHaveValue('Testing'))
  })

  it('shows "Not allowed" to an employee', async () => {
    renderApp('/review')
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument()
    expect(api.fetchAllUseCases).not.toHaveBeenCalled()
  })
})
