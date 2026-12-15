import { useEffect, useMemo, useState } from 'react'
import { BreakdownCard, StatCard } from '../components/DashboardCards'
import { Alert, Spinner } from '../components/ui'
import { fetchAllUseCases, fetchDepartments } from '../lib/api'
import { countByCategory, countByStatus, formatHours, hoursByDepartment, toolUsage, totalHoursInUse } from '../lib/dashboard'
import { friendlyError } from '../lib/errors'

// Each card follows the new-dashboard-card skill: its rule is in the label,
// the number comes from a tested function in src/lib/dashboard.js, and a SQL
// cross-check for it is in .claude/skills/new-dashboard-card/SKILL.md.
export function DashboardPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([fetchAllUseCases(), fetchDepartments()])
      .then(([useCases, departments]) => active && setData({ useCases, departments }))
      .catch((err) => {
        if (!active) return
        setError(friendlyError(err))
        setData({ useCases: [], departments: [] })
      })
    return () => {
      active = false
    }
  }, [])

  const metrics = useMemo(() => {
    if (!data) return null
    const { useCases, departments } = data
    return {
      total: totalHoursInUse(useCases),
      statuses: countByStatus(useCases),
      departments: hoursByDepartment(useCases, departments),
      tools: toolUsage(useCases),
      categories: countByCategory(useCases),
      count: useCases.length,
    }
  }, [data])

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-stone-600">How much time AI saves the company each week, and where.</p>
      </div>

      <Alert>{error}</Alert>

      {!metrics ? (
        <Spinner />
      ) : (
        <>
          {metrics.count === 0 && !error && (
            <div className="mb-4">
              <Alert kind="info">No use cases yet. The numbers fill in as employees add use cases.</Alert>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <StatCard
              title="Hours saved per week"
              rule="In use only"
              value={formatHours(metrics.total.hours)}
              unit="h / week"
              note={`From ${metrics.total.count} use ${metrics.total.count === 1 ? 'case' : 'cases'} in use`}
            />
            <BreakdownCard
              title="Use cases per status"
              rule="All use cases"
              valueHeader="Use cases"
              rows={metrics.statuses}
              footer={{ label: 'Total', value: metrics.count }}
            />
            <BreakdownCard
              title="Hours by department"
              rule="Hours saved per week · In use only"
              valueHeader="h / week"
              rows={metrics.departments}
              format={formatHours}
            />
            <BreakdownCard
              title="Most used AI tools"
              rule="Use cases per tool, excluding Rejected · hours from In use"
              valueHeader="Use cases"
              detailHeader="In use"
              rows={metrics.tools.map((t) => ({ ...t, detail: `${formatHours(t.hours)} h` }))}
            />
            <BreakdownCard
              title="Use cases per category"
              rule="All use cases · category set by AI"
              valueHeader="Use cases"
              rows={metrics.categories}
              footer={{ label: 'Total', value: metrics.count }}
            />
          </div>
        </>
      )}
    </div>
  )
}
