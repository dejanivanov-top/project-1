import { useRef, useState } from 'react'

const inputBase =
  'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm shadow-sm outline-none transition ' +
  'focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 disabled:bg-stone-100'

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-stone-500" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-teal-700" />
      {label}
    </div>
  )
}

export function Alert({ kind = 'error', children }) {
  if (!children) return null
  const styles =
    kind === 'error'
      ? 'border-red-200 bg-red-50 text-red-800'
      : 'border-teal-200 bg-teal-50 text-teal-900'
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const variants = {
    primary: 'bg-teal-700 text-white hover:bg-teal-800 disabled:bg-teal-700/50',
    secondary: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100',
    danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/50',
    ghost: 'text-stone-600 hover:bg-stone-100 hover:text-stone-900',
  }
  return (
    <button
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  )
}

export function Field({ label, id, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

function fieldProps(id, error) {
  return {
    id,
    name: id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    className: `${inputBase} ${error ? 'border-red-400' : 'border-stone-300'}`,
  }
}

export function Input({ id, error, ...props }) {
  return <input {...fieldProps(id, error)} {...props} />
}

export function Textarea({ id, error, ...props }) {
  return <textarea rows={4} {...fieldProps(id, error)} {...props} />
}

export function Select({ id, error, children, ...props }) {
  return (
    <select {...fieldProps(id, error)} {...props}>
      {children}
    </select>
  )
}

const statusStyles = {
  Idea: 'bg-sky-50 text-sky-800 ring-sky-200',
  Testing: 'bg-amber-50 text-amber-800 ring-amber-200',
  'In use': 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  Rejected: 'bg-stone-100 text-stone-600 ring-stone-300',
}

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyles[status] ?? statusStyles.Idea}`}
    >
      {status}
    </span>
  )
}

export function CategoryBadge({ category, pending = false }) {
  if (pending) {
    return (
      <span className="inline-flex items-center rounded-full border border-dashed border-stone-300 px-2 py-0.5 text-xs text-stone-500">
        Categorizing…
      </span>
    )
  }
  return (
    <span
      className={
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs ' +
        (category ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200' : 'bg-stone-100 text-stone-500')
      }
      title="Set automatically by AI"
    >
      {category ?? 'Uncategorized'}
    </span>
  )
}

// Opens a private screenshot in place. A fresh short-lived link is made each
// time it is opened, so an expired link never shows a broken image.
export function ScreenshotViewer({ path, getUrl }) {
  const [state, setState] = useState({ open: false, url: '', error: '' })
  // Each opening gets a number; a link that arrives after the viewer was
  // closed (or reopened) is ignored, so hiding it while loading keeps it hidden.
  const request = useRef(0)

  async function toggle() {
    const current = ++request.current
    if (state.open) return setState({ open: false, url: '', error: '' })
    setState({ open: true, url: '', error: '' })
    try {
      const url = await getUrl(path)
      if (request.current === current) setState({ open: true, url, error: '' })
    } catch {
      if (request.current === current) setState({ open: true, url: '', error: 'The screenshot could not be loaded.' })
    }
  }

  return (
    <div className="mt-2 text-sm">
      <button type="button" onClick={toggle} aria-expanded={state.open} className="font-medium text-teal-800 hover:underline">
        {state.open ? 'Hide screenshot' : 'View screenshot'}
      </button>
      {state.open && (
        <div className="mt-2">
          {state.error ? (
            <p className="text-red-700">{state.error}</p>
          ) : state.url ? (
            <a href={state.url} target="_blank" rel="noreferrer">
              <img src={state.url} alt="Screenshot attached to this use case" className="max-h-80 max-w-full rounded-lg border border-stone-200 object-contain" />
            </a>
          ) : (
            <p className="text-stone-500">Loading…</p>
          )}
        </div>
      )}
    </div>
  )
}
