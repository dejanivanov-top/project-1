import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { GITHUB_URL } from '../lib/constants'

function navClass({ isActive }) {
  return `rounded-md px-3 py-1.5 text-sm font-medium transition ${
    isActive ? 'bg-teal-50 text-teal-800' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
  }`
}

export function Layout() {
  const { user, profile, isManager, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to={user ? '/my-use-cases' : '/login'} className="flex items-center gap-2 font-semibold">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            AI Use-Case Tracker
          </Link>
          {user && (
            <>
              <nav className="flex gap-1" aria-label="Main">
                <NavLink to="/my-use-cases" className={navClass}>
                  My use cases
                </NavLink>
                {isManager && (
                  <>
                    <NavLink to="/review" className={navClass}>
                      Review
                    </NavLink>
                    <NavLink to="/dashboard" className={navClass}>
                      Dashboard
                    </NavLink>
                  </>
                )}
              </nav>
              <div className="ml-auto flex items-center gap-3 text-sm">
                <span className="text-stone-600">
                  {profile?.full_name || user.email}
                  {isManager && (
                    <span className="ml-2 rounded bg-stone-800 px-1.5 py-0.5 text-xs text-white">Manager</span>
                  )}
                </span>
                <button
                  onClick={handleSignOut}
                  className="rounded-md px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-100"
                >
                  Log out
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 text-sm text-stone-500">
          <span>AI Use-Case Tracker</span>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="font-medium text-teal-800 hover:underline">
            Source on GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
