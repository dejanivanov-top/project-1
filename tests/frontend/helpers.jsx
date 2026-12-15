import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthContext } from '../../src/auth/AuthContext'
import { AppRoutes } from '../../src/App'

export const employee = { id: 'user-1', email: 'emp@example.com' }
export const employeeProfile = { id: 'user-1', full_name: 'Emp One', role: 'employee', department_id: 'd-sales' }

// Renders the real routes at a path, with a fake logged-in (or logged-out) user.
export function renderApp(path, { user = employee, profile = employeeProfile } = {}) {
  const auth = {
    session: user ? { user } : null,
    user,
    profile: user ? profile : null,
    isManager: profile?.role === 'manager',
    loading: false,
    signOut: async () => {},
  }
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
