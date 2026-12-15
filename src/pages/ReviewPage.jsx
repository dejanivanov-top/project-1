import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { fetchAllUseCases, fetchDepartments, reviewUseCase, screenshotUrl } from '../lib/api'
import { STATUSES } from '../lib/constants'
import { friendlyError } from '../lib/errors'
import { buildReviewPayload, filterUseCases, readFilters } from '../lib/review'
import { Alert, Button, CategoryBadge, ScreenshotViewer, Select, Spinner, StatusBadge, Textarea } from '../components/ui'

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function formatHours(h) {
  const n = Number(h)
  return `${Number.isInteger(n) ? n : n.toFixed(1)} h/week`
}

function ReviewRow({ useCase, onSaved }) {
  const saved = { status: useCase.status, manager_comment: useCase.manager_comment ?? '' }
  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [justSaved, setJustSaved] = useState(false)

  const dirty = draft.status !== saved.status || draft.manager_comment.trim() !== saved.manager_comment.trim()
  const idBase = `review-${useCase.id}`

  async function handleSave(e) {
    e.preventDefault()
    if (saving || !dirty) return
    setSaving(true)
    setError('')
    try {
      const result = await reviewUseCase(useCase.id, buildReviewPayload(draft))
      onSaved(useCase.id, result)
      setDraft({ status: result.status, manager_comment: result.manager_comment ?? '' })
      setJustSaved(true)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  function handleCancel() {
    setDraft(saved)
    setError('')
  }

  const change = (key) => (e) => {
    setJustSaved(false)
    setDraft((d) => ({ ...d, [key]: e.target.value }))
  }

  return (
    <li className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-medium text-stone-900">{useCase.title}</h2>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-stone-500">
            <span className="font-medium text-stone-700">{useCase.author?.full_name || 'Unknown author'}</span>
            <span aria-hidden>·</span>
            <span>{useCase.departments?.name ?? 'No department'}</span>
            <span aria-hidden>·</span>
            <span>{useCase.ai_tool}</span>
            <span aria-hidden>·</span>
            <span>{formatHours(useCase.hours_saved_per_week)}</span>
            <span aria-hidden>·</span>
            <span>{dateFormat.format(new Date(useCase.created_at))}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CategoryBadge category={useCase.category} />
          <StatusBadge status={useCase.status} />
        </div>
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-stone-600 hover:text-stone-900">Problem</summary>
        <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{useCase.problem}</p>
      </details>
      {useCase.screenshot_path && <ScreenshotViewer path={useCase.screenshot_path} getUrl={screenshotUrl} />}

      <form onSubmit={handleSave} className="mt-3 grid gap-3 border-t border-stone-100 pt-3 sm:grid-cols-[10rem_1fr]">
        <div>
          <label htmlFor={`${idBase}-status`} className="block text-xs font-medium text-stone-600">
            Status
          </label>
          <Select id={`${idBase}-status`} value={draft.status} onChange={change('status')} disabled={saving}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor={`${idBase}-comment`} className="block text-xs font-medium text-stone-600">
            Manager comment
          </label>
          <Textarea
            id={`${idBase}-comment`}
            rows={2}
            maxLength={2000}
            placeholder="Optional feedback for the author"
            value={draft.manager_comment}
            onChange={change('manager_comment')}
            disabled={saving}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <Button type="submit" disabled={!dirty || saving}>
            {saving ? 'Saving…' : 'Save review'}
          </Button>
          {dirty && !saving && (
            <Button type="button" variant="ghost" onClick={handleCancel}>
              Cancel
            </Button>
          )}
          {justSaved && !dirty && (
            <span role="status" className="text-sm text-teal-800">
              Saved
            </span>
          )}
        </div>
        {error && (
          <div className="sm:col-span-2">
            <Alert>{error}</Alert>
          </div>
        )}
      </form>
    </li>
  )
}

export function ReviewPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [useCases, setUseCases] = useState(null)
  const [departments, setDepartments] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([fetchAllUseCases(), fetchDepartments()])
      .then(([rows, depts]) => {
        if (!active) return
        setUseCases(rows)
        setDepartments(depts)
      })
      .catch((err) => {
        if (!active) return
        setError(friendlyError(err))
        setUseCases([])
      })
    return () => {
      active = false
    }
  }, [])

  // Rows reviewed since the filters last changed stay visible even if their
  // new status no longer matches, so the manager sees the "Saved" note.
  const [justReviewed, setJustReviewed] = useState(() => new Set())

  const filters = useMemo(() => readFilters(searchParams, departments), [searchParams, departments])
  const visible = useMemo(() => {
    const matching = new Set(filterUseCases(useCases ?? [], filters).map((uc) => uc.id))
    return (useCases ?? []).filter((uc) => matching.has(uc.id) || justReviewed.has(uc.id))
  }, [useCases, filters, justReviewed])
  const filtered = Boolean(filters.status || filters.department)

  function applyFilters(next) {
    setJustReviewed(new Set())
    setSearchParams(next, { replace: true })
  }

  function setFilter(key, value) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    applyFilters(next)
  }

  function handleSaved(id, result) {
    setUseCases((list) => list.map((uc) => (uc.id === id ? { ...uc, ...result } : uc)))
    setJustReviewed((ids) => new Set(ids).add(id))
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Review use cases</h1>
        <p className="mt-1 text-sm text-stone-600">Every use case in the company, newest first.</p>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4">
        <div className="w-44">
          <label htmlFor="filter-status" className="block text-xs font-medium text-stone-600">
            Status
          </label>
          <Select id="filter-status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <label htmlFor="filter-department" className="block text-xs font-medium text-stone-600">
            Department
          </label>
          <Select
            id="filter-department"
            value={filters.department}
            onChange={(e) => setFilter('department', e.target.value)}
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>
        {filtered && (
          <Button variant="ghost" onClick={() => applyFilters({})}>
            Clear filters
          </Button>
        )}
        {useCases && (
          <p className="ml-auto text-sm text-stone-600" aria-live="polite">
            {visible.length} of {useCases.length} use cases
          </p>
        )}
      </div>

      <Alert>{error}</Alert>

      {useCases === null ? (
        <Spinner />
      ) : visible.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <h2 className="font-medium">{filtered ? 'No use cases match these filters' : 'No use cases yet'}</h2>
          {filtered && (
            <Button variant="secondary" className="mt-4" onClick={() => applyFilters({})}>
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <ul className="space-y-3" aria-label="All use cases">
          {visible.map((uc) => (
            <ReviewRow key={uc.id} useCase={uc} onSaved={handleSaved} />
          ))}
        </ul>
      )}
    </div>
  )
}
