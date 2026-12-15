import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { categorizeUseCase, createUseCase, fetchDepartments, fetchMyUseCase, updateUseCase } from '../lib/api'
import { AI_TOOLS } from '../lib/constants'
import { friendlyError } from '../lib/errors'
import { buildUseCasePayload, validateUseCase } from '../lib/validation'
import { Alert, Button, Field, Input, Select, Spinner, StatusBadge, Textarea } from '../components/ui'

const EMPTY = { title: '', problem: '', ai_tool: '', department_id: '', hours_saved_per_week: '' }

export function UseCaseFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const { user, profile } = useAuth()
  const navigate = useNavigate()

  const [departments, setDepartments] = useState(null)
  const [values, setValues] = useState(null)
  const [review, setReview] = useState(null) // status + manager_comment, read-only
  const [notFound, setNotFound] = useState(false)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [depts, existing] = await Promise.all([
          fetchDepartments(),
          isEdit ? fetchMyUseCase(id, user.id) : Promise.resolve(null),
        ])
        if (!active) return
        setDepartments(depts)
        if (isEdit) {
          if (!existing) {
            setNotFound(true)
            return
          }
          setValues({
            title: existing.title,
            problem: existing.problem,
            ai_tool: existing.ai_tool,
            department_id: existing.department_id,
            hours_saved_per_week: String(Number(existing.hours_saved_per_week)),
          })
          setReview({ status: existing.status, manager_comment: existing.manager_comment })
        } else {
          setValues({ ...EMPTY, department_id: profile?.department_id ?? '' })
        }
      } catch (err) {
        if (!active) return
        setError(friendlyError(err))
        setDepartments((d) => d ?? [])
        setValues((v) => v ?? { ...EMPTY })
      }
    }
    load()
    return () => {
      active = false
    }
  }, [id, isEdit, user.id, profile?.department_id])

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setError('')
    const found = validateUseCase(values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSubmitting(true)
    try {
      const payload = buildUseCasePayload(values)
      if (isEdit) await updateUseCase(id, payload)
      else {
        const created = await createUseCase(payload)
        // Runs in the background; My use cases shows the category when it lands.
        categorizeUseCase({ id: created.id, title: payload.title, problem: payload.problem })
      }
      navigate('/my-use-cases', { state: { notice: isEdit ? 'Use case updated.' : 'Use case added.' } })
    } catch (err) {
      setError(friendlyError(err))
      setSubmitting(false)
    }
  }

  if (notFound)
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-xl font-semibold">Use case not found</h1>
        <p className="mt-2 text-stone-600">It may have been deleted, or it belongs to someone else.</p>
        <Link to="/my-use-cases" className="mt-4 inline-block font-medium text-teal-800 hover:underline">
          Back to my use cases
        </Link>
      </div>
    )

  if (!values || !departments) return <Spinner />

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/my-use-cases" className="text-sm text-stone-600 hover:text-stone-900">
        ← My use cases
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{isEdit ? 'Edit use case' : 'Add a use case'}</h1>

      {review && (
        <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="font-medium text-stone-700">Status:</span> <StatusBadge status={review.status} />
            <span className="text-stone-500">Set by a manager</span>
          </div>
          {review.manager_comment && (
            <p className="mt-2 text-stone-700">
              <span className="font-medium">Manager comment:</span> {review.manager_comment}
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <Alert>{error}</Alert>
        {departments.length === 0 && !error && <Alert>No departments could be loaded. Try reloading the page.</Alert>}

        <Field label="Title" id="title" error={errors.title}>
          <Input id="title" maxLength={200} value={values.title} onChange={set('title')} error={errors.title} />
        </Field>

        <Field label="Problem it solves" id="problem" error={errors.problem}>
          <Textarea id="problem" value={values.problem} onChange={set('problem')} error={errors.problem} />
        </Field>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="AI tool" id="ai_tool" error={errors.ai_tool}>
            <Select id="ai_tool" value={values.ai_tool} onChange={set('ai_tool')} error={errors.ai_tool}>
              <option value="">Choose…</option>
              {AI_TOOLS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Department" id="department_id" error={errors.department_id}>
            <Select id="department_id" value={values.department_id} onChange={set('department_id')} error={errors.department_id}>
              <option value="">Choose…</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Hours saved per week" id="hours_saved_per_week" error={errors.hours_saved_per_week}>
            <Input
              id="hours_saved_per_week"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.5"
              value={values.hours_saved_per_week}
              onChange={set('hours_saved_per_week')}
              error={errors.hours_saved_per_week}
            />
          </Field>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Add use case'}
          </Button>
          <Link to="/my-use-cases" className="text-sm font-medium text-stone-600 hover:text-stone-900">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
