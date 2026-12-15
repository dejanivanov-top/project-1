import { STATUSES } from './constants'

// Only status and manager_comment; a blank comment is stored as no comment.
export function buildReviewPayload({ status, manager_comment }) {
  if (!STATUSES.includes(status)) throw new Error(`Unknown status: ${status}`)
  const comment = (manager_comment ?? '').trim()
  return { status, manager_comment: comment === '' ? null : comment }
}

// Filters live in the address (?status=In+use&department=<id>), so a refresh
// or a shared link keeps them. Unknown values mean "All".
export function readFilters(searchParams, departments = []) {
  const status = searchParams.get('status')
  const department = searchParams.get('department')
  return {
    status: STATUSES.includes(status) ? status : '',
    department: departments.some((d) => d.id === department) ? department : '',
  }
}

export function filterUseCases(useCases, { status, department }) {
  return useCases.filter(
    (uc) => (!status || uc.status === status) && (!department || uc.department_id === department),
  )
}
