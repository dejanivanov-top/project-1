import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../src/lib/api'
import { renderApp } from './helpers'

vi.mock('../../src/lib/api', () => ({
  fetchMyUseCases: vi.fn(),
  fetchDepartments: vi.fn(),
  fetchMyUseCase: vi.fn(),
  createUseCase: vi.fn(),
  updateUseCase: vi.fn(),
  deleteUseCase: vi.fn(),
  categorizeUseCase: vi.fn(),
  pendingCategory: vi.fn(() => null),
}))

const rows = [
  { id: 'u2', title: 'Newest case', ai_tool: 'Claude', hours_saved_per_week: 2, status: 'Idea', manager_comment: null, created_at: '2026-12-15' },
  { id: 'u1', title: 'Older case', ai_tool: 'ChatGPT', hours_saved_per_week: 1.5, status: 'In use', manager_comment: 'Great, keep going', created_at: '2026-12-01' },
]

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchMyUseCases.mockResolvedValue(rows)
  api.fetchDepartments.mockResolvedValue([
    { id: 'd-it', name: 'IT' },
    { id: 'd-sales', name: 'Sales' },
  ])
  api.deleteUseCase.mockResolvedValue()
  api.createUseCase.mockResolvedValue({ id: 'new' })
  api.categorizeUseCase.mockResolvedValue('Analysis')
  api.pendingCategory.mockReturnValue(null)
})

describe('My use cases', () => {
  it('loads only the current user\'s use cases and shows them in the order given (newest first)', async () => {
    renderApp('/my-use-cases')
    const list = await screen.findByRole('list', { name: 'My use cases' })
    expect(api.fetchMyUseCases).toHaveBeenCalledWith('user-1')
    const titles = within(list).getAllByRole('heading').map((h) => h.textContent)
    expect(titles).toEqual(['Newest case', 'Older case'])
    expect(within(list).getByText('In use')).toBeInTheDocument()
    expect(within(list).getByText(/Great, keep going/)).toBeInTheDocument()
  })

  it('shows an empty state when there are no use cases', async () => {
    api.fetchMyUseCases.mockResolvedValue([])
    renderApp('/my-use-cases')
    expect(await screen.findByText('No use cases yet')).toBeInTheDocument()
  })

  it('asks for confirmation before deleting', async () => {
    const user = userEvent.setup()
    renderApp('/my-use-cases')
    const list = await screen.findByRole('list', { name: 'My use cases' })
    const first = within(list).getAllByRole('listitem')[0]

    await user.click(within(first).getByRole('button', { name: 'Delete' }))
    expect(api.deleteUseCase).not.toHaveBeenCalled()

    await user.click(within(first).getByRole('button', { name: 'Yes, delete' }))
    expect(api.deleteUseCase).toHaveBeenCalledWith('u2', null)
    await waitFor(() => expect(screen.queryByText('Newest case')).not.toBeInTheDocument())
  })
})

describe('Use case form', () => {
  it('loads departments from the database and defaults to the profile department', async () => {
    renderApp('/my-use-cases/new')
    const dept = await screen.findByLabelText('Department')
    expect(within(dept).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose…', 'IT', 'Sales'])
    expect(dept).toHaveValue('d-sales')
  })

  it('shows errors and does not save an invalid form', async () => {
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await user.click(await screen.findByRole('button', { name: 'Add use case' }))
    expect(screen.getByText('Title is required.')).toBeInTheDocument()
    expect(screen.getByText('Choose an AI tool.')).toBeInTheDocument()
    expect(api.createUseCase).not.toHaveBeenCalled()
  })

  it('creates a use case without sending status or manager comment', async () => {
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await user.type(await screen.findByLabelText('Title'), 'Summarise tickets')
    await user.type(screen.getByLabelText('Problem it solves'), 'Too many tickets to read')
    await user.selectOptions(screen.getByLabelText('AI tool'), 'Gemini')
    await user.type(screen.getByLabelText('Hours saved per week'), '2.5')
    await user.click(screen.getByRole('button', { name: 'Add use case' }))

    await waitFor(() => expect(api.createUseCase).toHaveBeenCalledTimes(1))
    const payload = api.createUseCase.mock.calls[0][0]
    expect(payload).toEqual({
      title: 'Summarise tickets',
      problem: 'Too many tickets to read',
      ai_tool: 'Gemini',
      department_id: 'd-sales',
      hours_saved_per_week: 2.5,
    })
    expect(await screen.findByRole('heading', { name: 'My use cases' })).toBeInTheDocument()
  })

  it('asks the Edge Function to categorize the new use case after creating it', async () => {
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await user.type(await screen.findByLabelText('Title'), 'Summarise tickets')
    await user.type(screen.getByLabelText('Problem it solves'), 'Too many tickets to read')
    await user.selectOptions(screen.getByLabelText('AI tool'), 'Claude')
    await user.type(screen.getByLabelText('Hours saved per week'), '1')
    await user.click(screen.getByRole('button', { name: 'Add use case' }))

    await waitFor(() =>
      expect(api.categorizeUseCase).toHaveBeenCalledWith({ id: 'new' }),
    )
    // The payload sent to the database never carries a category.
    expect(api.createUseCase.mock.calls[0][0]).not.toHaveProperty('category')
  })

  it('still adds the use case when categorization fails', async () => {
    api.categorizeUseCase.mockResolvedValue(null)
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await user.type(await screen.findByLabelText('Title'), 'Summarise tickets')
    await user.type(screen.getByLabelText('Problem it solves'), 'Too many tickets to read')
    await user.selectOptions(screen.getByLabelText('AI tool'), 'Claude')
    await user.type(screen.getByLabelText('Hours saved per week'), '1')
    await user.click(screen.getByRole('button', { name: 'Add use case' }))
    expect(await screen.findByText('Use case added.')).toBeInTheDocument()
  })

  it('shows each use case\'s category, or Uncategorized', async () => {
    api.fetchMyUseCases.mockResolvedValue([{ ...rows[0], category: 'Writing' }, rows[1]])
    renderApp('/my-use-cases')
    const list = await screen.findByRole('list', { name: 'My use cases' })
    const [first, second] = within(list).getAllByRole('listitem')
    expect(within(first).getByText('Writing')).toBeInTheDocument()
    expect(within(second).getByText('Uncategorized')).toBeInTheDocument()
  })

  it('shows "Categorizing…" instead of the old category while an edit is re-categorized', async () => {
    api.fetchMyUseCases.mockResolvedValue([{ ...rows[0], category: 'Writing' }])
    let finish
    const request = new Promise((resolve) => (finish = resolve))
    api.pendingCategory.mockImplementation((id) => (id === 'u2' ? request : null))
    renderApp('/my-use-cases')
    const item = within(await screen.findByRole('list', { name: 'My use cases' })).getAllByRole('listitem')[0]
    expect(within(item).getByText('Categorizing…')).toBeInTheDocument()
    expect(within(item).queryByText('Writing')).not.toBeInTheDocument()
    finish('Coding')
    expect(await within(item).findByText('Coding')).toBeInTheDocument()
  })

  it('shows "Categorizing…" for a new use case, then its category when it arrives', async () => {
    let finish
    const request = new Promise((resolve) => (finish = resolve))
    api.pendingCategory.mockImplementation((id) => (id === 'u2' ? request : null))
    renderApp('/my-use-cases')
    const list = await screen.findByRole('list', { name: 'My use cases' })
    const first = within(list).getAllByRole('listitem')[0]
    expect(within(first).getByText('Categorizing…')).toBeInTheDocument()
    finish('Automation')
    expect(await within(first).findByText('Automation')).toBeInTheDocument()
  })

  it('shows "not found" when editing a use case that is not yours', async () => {
    api.fetchMyUseCase.mockResolvedValue(null)
    renderApp('/my-use-cases/someone-else/edit')
    expect(await screen.findByRole('heading', { name: 'Use case not found' })).toBeInTheDocument()
  })

  describe('re-categorizing after an edit', () => {
    beforeEach(() => {
      api.updateUseCase.mockResolvedValue({ id: 'u1' })
      api.fetchMyUseCase.mockResolvedValue({
        id: 'u1', title: 'Draft follow-up emails', problem: 'Writing emails takes long', ai_tool: 'ChatGPT',
        department_id: 'd-it', hours_saved_per_week: '1', status: 'Idea', manager_comment: null,
      })
    })

    it('categorizes again when the title changes', async () => {
      const user = userEvent.setup()
      renderApp('/my-use-cases/u1/edit')
      const title = await screen.findByLabelText('Title')
      await user.clear(title)
      await user.type(title, 'Python script to reconcile invoices')
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(api.updateUseCase).toHaveBeenCalledTimes(1))
      expect(api.categorizeUseCase).toHaveBeenCalledWith({ id: 'u1' })
    })

    it('keeps the category when only the hours change', async () => {
      const user = userEvent.setup()
      renderApp('/my-use-cases/u1/edit')
      const hours = await screen.findByLabelText('Hours saved per week')
      await user.clear(hours)
      await user.type(hours, '3')
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(api.updateUseCase).toHaveBeenCalledTimes(1))
      expect(api.categorizeUseCase).not.toHaveBeenCalled()
    })
  })

  it('shows status and manager comment read-only when editing', async () => {
    api.fetchMyUseCase.mockResolvedValue({
      id: 'u1', title: 'Older case', problem: 'p', ai_tool: 'ChatGPT', department_id: 'd-it',
      hours_saved_per_week: '1.50', status: 'Testing', manager_comment: 'Try it for a month',
    })
    renderApp('/my-use-cases/u1/edit')
    expect(await screen.findByText(/Try it for a month/)).toBeInTheDocument()
    expect(screen.getByText('Testing')).toBeInTheDocument()
    expect(screen.queryByLabelText(/status/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Hours saved per week')).toHaveValue(1.5)
  })
})
