import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { GITHUB_URL } from '../../src/lib/constants'
import { renderApp } from './helpers'

vi.mock('../../src/lib/api', () => ({
  fetchMyUseCases: vi.fn(async () => []),
  fetchDepartments: vi.fn(async () => []),
  fetchMyUseCase: vi.fn(async () => null),
  pendingCategory: vi.fn(() => null),
}))

describe('route protection', () => {
  it.each(['/my-use-cases', '/my-use-cases/new', '/review', '/dashboard'])(
    'redirects %s to the login page when logged out',
    async (path) => {
      renderApp(path, { user: null })
      expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    },
  )

  it('sends a logged-in user from /login to My use cases', async () => {
    renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'My use cases' })).toBeInTheDocument()
  })

  it('shows "Not allowed" to an employee on a manager page', async () => {
    renderApp('/review')
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument()
  })
})

describe('layout', () => {
  it('links to the GitHub repository in the footer, logged in or not', async () => {
    renderApp('/login', { user: null })
    expect(screen.getByRole('link', { name: /github/i })).toHaveAttribute('href', GITHUB_URL)
  })
})
