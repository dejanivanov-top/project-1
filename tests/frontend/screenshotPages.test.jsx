import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../src/lib/api'
import { renderApp } from './helpers'

vi.mock('../../src/lib/api', () => ({
  fetchMyUseCases: vi.fn(async () => []),
  fetchDepartments: vi.fn(),
  fetchMyUseCase: vi.fn(),
  createUseCase: vi.fn(),
  updateUseCase: vi.fn(),
  categorizeUseCase: vi.fn(async () => null),
  pendingCategory: vi.fn(() => null),
  attachScreenshot: vi.fn(),
  removeScreenshot: vi.fn(),
  screenshotUrl: vi.fn(async (path) => `https://signed.example/${path}`),
  fetchAllUseCases: vi.fn(),
  reviewUseCase: vi.fn(),
}))

const png = () => new File(['png'], 'shot.png', { type: 'image/png' })

beforeEach(() => {
  vi.clearAllMocks()
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview')
  globalThis.URL.revokeObjectURL = vi.fn()
  api.fetchDepartments.mockResolvedValue([{ id: 'd-sales', name: 'Sales' }])
  api.createUseCase.mockResolvedValue({ id: 'new' })
  api.updateUseCase.mockResolvedValue({ id: 'c1' })
  api.attachScreenshot.mockResolvedValue('user-1/new/1.png')
  api.removeScreenshot.mockResolvedValue()
})

async function fillNewForm(user) {
  await user.type(await screen.findByLabelText('Title'), 'Summarise tickets')
  await user.type(screen.getByLabelText('Problem it solves'), 'Too many tickets')
  await user.selectOptions(screen.getByLabelText('AI tool'), 'Claude')
  await user.type(screen.getByLabelText('Hours saved per week'), '1')
}

describe('Screenshot on the use case form', () => {
  it('uploads the chosen image after the use case is created', async () => {
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await fillNewForm(user)
    const file = png()
    await user.upload(screen.getByLabelText(/Screenshot/), file)
    expect(screen.getByAltText('Preview of the chosen screenshot')).toHaveAttribute('src', 'blob:preview')
    await user.click(screen.getByRole('button', { name: 'Add use case' }))

    await waitFor(() =>
      expect(api.attachScreenshot).toHaveBeenCalledWith({ userId: 'user-1', useCaseId: 'new', file, oldPath: null }),
    )
    expect(await screen.findByText('Use case added.')).toBeInTheDocument()
  })

  it('refuses a file that is not an image and saves nothing', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderApp('/my-use-cases/new')
    await fillNewForm(user)
    await user.upload(screen.getByLabelText(/Screenshot/), new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    expect(screen.getByText('Choose a PNG, JPEG, WebP or GIF image.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add use case' }))
    expect(api.createUseCase).not.toHaveBeenCalled()
  })

  it('still saves the use case when the upload fails, and says so', async () => {
    api.attachScreenshot.mockRejectedValue(new Error('upload failed'))
    const user = userEvent.setup()
    renderApp('/my-use-cases/new')
    await fillNewForm(user)
    await user.upload(screen.getByLabelText(/Screenshot/), png())
    await user.click(screen.getByRole('button', { name: 'Add use case' }))
    expect(await screen.findByText(/Use case added\. The screenshot was not saved/)).toBeInTheDocument()
    expect(api.createUseCase).toHaveBeenCalledTimes(1)
  })

  describe('editing a use case with a screenshot', () => {
    beforeEach(() => {
      api.fetchMyUseCase.mockResolvedValue({
        id: 'c1', title: 'T', problem: 'P', ai_tool: 'Claude', department_id: 'd-sales',
        hours_saved_per_week: 1, status: 'Idea', manager_comment: null, screenshot_path: 'user-1/c1/1.png',
      })
    })

    it('shows the current image and can remove it', async () => {
      const user = userEvent.setup()
      renderApp('/my-use-cases/c1/edit')
      expect(await screen.findByAltText('Current screenshot')).toHaveAttribute('src', 'https://signed.example/user-1/c1/1.png')
      await user.click(screen.getByRole('button', { name: 'Remove screenshot' }))
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(api.removeScreenshot).toHaveBeenCalledWith({ useCaseId: 'c1', path: 'user-1/c1/1.png' }))
      expect(api.attachScreenshot).not.toHaveBeenCalled()
    })

    it('asks for a preview link that lasts an hour', async () => {
      renderApp('/my-use-cases/c1/edit')
      await screen.findByAltText('Current screenshot')
      expect(api.screenshotUrl).toHaveBeenCalledWith('user-1/c1/1.png', 3600)
    })

    it('still offers Remove when the preview cannot be loaded', async () => {
      api.screenshotUrl.mockRejectedValueOnce(new Error('not found'))
      const user = userEvent.setup()
      renderApp('/my-use-cases/c1/edit')
      expect(await screen.findByText(/its preview could not be loaded/)).toBeInTheDocument()
      expect(screen.queryByAltText('Current screenshot')).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Remove screenshot' }))
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(api.removeScreenshot).toHaveBeenCalledWith({ useCaseId: 'c1', path: 'user-1/c1/1.png' }))
    })

    it('replaces it with a new image', async () => {
      const user = userEvent.setup()
      renderApp('/my-use-cases/c1/edit')
      await screen.findByAltText('Current screenshot')
      const file = png()
      await user.upload(screen.getByLabelText(/Screenshot/), file)
      await user.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() =>
        expect(api.attachScreenshot).toHaveBeenCalledWith({ userId: 'user-1', useCaseId: 'c1', file, oldPath: 'user-1/c1/1.png' }),
      )
      expect(api.removeScreenshot).not.toHaveBeenCalled()
    })
  })
})

describe('Screenshot on the review page', () => {
  const asManager = {
    user: { id: 'mgr-1', email: 'mgr@example.com' },
    profile: { id: 'mgr-1', full_name: 'Mia Manager', role: 'manager' },
  }
  const row = (id, title, screenshot_path) => ({
    id, title, problem: 'P', ai_tool: 'Claude', category: null, hours_saved_per_week: 1, status: 'Idea',
    manager_comment: null, screenshot_path, created_at: '2026-12-15', department_id: 'd-sales',
    author: { full_name: 'Emma' }, departments: { name: 'Sales' },
  })

  it('stays closed when hidden before the image has loaded', async () => {
    api.fetchAllUseCases.mockResolvedValue([row('a', 'With image', 'u/a/1.png')])
    let finish
    api.screenshotUrl.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    const user = userEvent.setup()
    renderApp('/review', asManager)
    const item = within(await screen.findByRole('list')).getAllByRole('listitem')[0]
    await user.click(within(item).getByRole('button', { name: 'View screenshot' }))
    await user.click(within(item).getByRole('button', { name: 'Hide screenshot' }))
    finish('https://signed.example/late')
    await waitFor(() => expect(within(item).getByRole('button', { name: 'View screenshot' })).toBeInTheDocument())
    expect(within(item).queryByAltText('Screenshot attached to this use case')).not.toBeInTheDocument()
  })

  it('offers "View screenshot" only where there is one, and opens it', async () => {
    api.fetchAllUseCases.mockResolvedValue([row('a', 'With image', 'u/a/1.png'), row('b', 'Without image', null)])
    const user = userEvent.setup()
    renderApp('/review', asManager)
    const [withImage, without] = within(await screen.findByRole('list')).getAllByRole('listitem')
    expect(within(without).queryByRole('button', { name: 'View screenshot' })).not.toBeInTheDocument()

    await user.click(within(withImage).getByRole('button', { name: 'View screenshot' }))
    expect(await within(withImage).findByAltText('Screenshot attached to this use case')).toHaveAttribute(
      'src',
      'https://signed.example/u/a/1.png',
    )
    expect(api.screenshotUrl).toHaveBeenCalledWith('u/a/1.png')
  })
})
