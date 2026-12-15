import { useId } from 'react'

function CardShell({ title, rule, children, className = '' }) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border border-stone-200 bg-white p-5 shadow-sm ${className}`}
    >
      <h2 id={id} className="text-sm font-semibold text-stone-800">
        {title}
      </h2>
      {rule && <p className="mt-0.5 text-xs text-stone-500">{rule}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

// A single headline number.
export function StatCard({ title, rule, value, unit, note }) {
  return (
    <CardShell title={title} rule={rule}>
      <p className="flex items-baseline gap-2">
        <span className="text-5xl font-semibold tracking-tight text-teal-800 tabular-nums">{value}</span>
        {unit && <span className="text-lg text-stone-600">{unit}</span>}
      </p>
      {note && <p className="mt-2 text-sm text-stone-600">{note}</p>}
    </CardShell>
  )
}

// A breakdown table with a proportional bar per row.
// rows: [{ key, label, value, detail? }]; format turns a value into text.
export function BreakdownCard({ title, rule, rows, valueHeader, format = String, detailHeader, footer }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  return (
    <CardShell title={title} rule={rule}>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-stone-500">
            <th scope="col" className="pb-2 font-medium">
              Name
            </th>
            <th scope="col" className="w-2/5 pb-2 font-medium">
              <span className="sr-only">Share</span>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {valueHeader}
            </th>
            {detailHeader && (
              <th scope="col" className="pb-2 pl-3 text-right font-medium">
                {detailHeader}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-stone-100">
              <th scope="row" className="py-2 pr-3 text-left font-medium text-stone-800">
                {r.label}
              </th>
              <td className="py-2 pr-3" aria-hidden="true">
                <div className="h-2 rounded-full bg-stone-100">
                  <div
                    className="h-2 rounded-full bg-teal-600"
                    style={{ width: max > 0 ? `${(r.value / max) * 100}%` : '0%' }}
                  />
                </div>
              </td>
              <td className="py-2 text-right tabular-nums text-stone-900">{format(r.value)}</td>
              {detailHeader && <td className="py-2 pl-3 text-right tabular-nums text-stone-600">{r.detail}</td>}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="border-t border-stone-200">
              <th scope="row" className="pt-2 text-left font-medium text-stone-600">
                {footer.label}
              </th>
              <td />
              <td className="pt-2 text-right font-medium tabular-nums">{footer.value}</td>
              {detailHeader && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    </CardShell>
  )
}
