import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { deleteUseCase, fetchMyUseCases, pendingCategory } from '../lib/api'
import { friendlyError } from '../lib/errors'
import { Alert, Button, CategoryBadge, Spinner, StatusBadge } from '../components/ui'

function formatHours(h) {
  const n = Number(h)
  return `${Number.isInteger(n) ? n : n.toFixed(1)} h/week`
}

function UseCaseRow({ useCase, onDeleted }) {
  // A use case created moments ago may still be waiting for its category.
  const [pending, setPending] = useState(() => !useCase.category && pendingCategory(useCase.id) !== null)
  const [category, setCategory] = useState(useCase.category)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const request = pendingCategory(useCase.id)
    if (!request) return
    let active = true
    request.then((result) => {
      if (!active) return
      if (result) setCategory(result)
      setPending(false)
    })
    return () => {
      active = false
    }
  }, [useCase.id])

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      await deleteUseCase(useCase.id, useCase.screenshot_path ?? null)
      onDeleted(useCase.id)
    } catch (err) {
      setError(friendlyError(err))
      setDeleting(false)
    }
  }

  return (
    <li className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-medium text-stone-900">{useCase.title}</h2>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-stone-500">
            <span>{useCase.ai_tool}</span>
            {useCase.screenshot_path && (
              <>
                <span aria-hidden>·</span>
                <span className="text-stone-600">Screenshot attached</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span>{formatHours(useCase.hours_saved_per_week)}</span>
            {useCase.departments?.name && (
              <>
                <span aria-hidden>·</span>
                <span>{useCase.departments.name}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CategoryBadge category={category} pending={pending} />
          <StatusBadge status={useCase.status} />
        </div>
      </div>

      {useCase.manager_comment && (
        <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-700">
          <span className="font-medium">Manager comment:</span> {useCase.manager_comment}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-sm text-stone-700">Delete this use case?</span>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete'}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={deleting}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Link
              to={`/my-use-cases/${useCase.id}/edit`}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
            >
              Edit
            </Link>
            <Button variant="ghost" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
      {error && <div className="mt-2"><Alert>{error}</Alert></div>}
    </li>
  )
}

export function MyUseCasesPage() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [useCases, setUseCases] = useState(null)
  const [error, setError] = useState('')
  // A one-off "added/updated" message passed by the form page. It is cleared
  // from history so a refresh doesn't show it again, and hidden after a delete.
  const [notice, setNotice] = useState(location.state?.notice ?? '')

  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  const load = useCallback(async () => {
    try {
      setUseCases(await fetchMyUseCases(user.id))
      setError('')
    } catch (err) {
      setError(friendlyError(err))
      setUseCases([])
    }
  }, [user.id])

  useEffect(() => {
    // Loading data on mount is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const removeFromList = (id) => {
    setNotice('')
    setUseCases((list) => list.filter((u) => u.id !== id))
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My use cases</h1>
          <p className="mt-1 text-sm text-stone-600">How you use AI at work, newest first.</p>
        </div>
        <Link
          to="/my-use-cases/new"
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Add use case
        </Link>
      </div>

      {notice && (
        <div className="mb-4">
          <Alert kind="info">{notice}</Alert>
        </div>
      )}
      <Alert>{error}</Alert>

      {useCases === null ? (
        <Spinner />
      ) : useCases.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <h2 className="font-medium">No use cases yet</h2>
          <p className="mt-1 text-sm text-stone-600">Add the first way AI saves you time.</p>
          <Link
            to="/my-use-cases/new"
            className="mt-4 inline-block rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Add your first use case
          </Link>
        </div>
      ) : (
        <ul className="space-y-3" aria-label="My use cases">
          {useCases.map((uc) => (
            <UseCaseRow key={uc.id} useCase={uc} onDeleted={removeFromList} />
          ))}
        </ul>
      )}
    </div>
  )
}
