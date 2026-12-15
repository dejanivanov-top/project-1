import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../../src/lib/supabase'
import { renderApp } from './helpers'

vi.mock('../../src/lib/supabase', () => ({
  supabase: { auth: { signUp: vi.fn(), signInWithPassword: vi.fn() } },
}))
vi.mock('../../src/lib/api', () => ({ fetchMyUseCases: vi.fn(async () => []), pendingCategory: vi.fn(() => null) }))

beforeEach(() => vi.clearAllMocks())

describe('Sign up', () => {
  it('requires name, email and password before calling Supabase', async () => {
    const user = userEvent.setup()
    renderApp('/signup', { user: null })
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.getByText('Enter your full name.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(supabase.auth.signUp).not.toHaveBeenCalled()
  })

  it('sends the full name as sign-up data and never a role', async () => {
    supabase.auth.signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null })
    const user = userEvent.setup()
    renderApp('/signup', { user: null })
    await user.type(screen.getByLabelText('Full name'), 'Grader Person')
    await user.type(screen.getByLabelText('Email'), 'grader@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(supabase.auth.signUp).toHaveBeenCalledWith({
      email: 'grader@example.com',
      password: 'secret123',
      options: { data: { full_name: 'Grader Person' } },
    })
    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument()
  })
})

describe('Log in', () => {
  it('shows a clear message for a wrong password', async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    const user = userEvent.setup()
    renderApp('/login', { user: null })
    await user.type(screen.getByLabelText('Email'), 'a@b.co')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Wrong email or password.')).toBeInTheDocument()
  })
})
