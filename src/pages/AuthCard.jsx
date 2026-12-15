export function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="mx-auto max-w-md py-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-stone-600">{subtitle}</p>}
      </div>
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">{children}</div>
      {footer && <p className="mt-4 text-center text-sm text-stone-600">{footer}</p>}
    </div>
  )
}
