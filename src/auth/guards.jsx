import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthContext'
import { Spinner } from '../components/ui'

// Pages behind login: logged-out visitors go to /login and come back after.
export function RequireAuth() {
  const { user, loading, signedOut } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace state={signedOut ? null : { from: location }} />
  return <Outlet />
}

// Login and sign-up: logged-in users go straight to their use cases.
export function PublicOnly() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  if (user) return <Navigate to="/my-use-cases" replace />
  return <Outlet />
}

// Manager pages. The database enforces this too; this only avoids showing
// employees a page they cannot use.
export function RequireManager() {
  const { isManager } = useAuth()
  if (!isManager)
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-xl font-semibold">Not allowed</h1>
        <p className="mt-2 text-stone-600">This page is only for managers.</p>
      </div>
    )
  return <Outlet />
}
