import { AI_TOOLS, MAX_SCREENSHOT_BYTES, MIN_PASSWORD_LENGTH, SCREENSHOT_TYPES } from './constants'

// Mirrors the database checks so users get feedback before saving.
// The database still enforces every rule.
export function validateUseCase(values) {
  const errors = {}
  if (!values.title?.trim()) errors.title = 'Title is required.'
  if (!values.problem?.trim()) errors.problem = 'Describe the problem this solves.'
  if (!AI_TOOLS.includes(values.ai_tool)) errors.ai_tool = 'Choose an AI tool.'
  if (!values.department_id) errors.department_id = 'Choose a department.'

  const hours = String(values.hours_saved_per_week ?? '').trim()
  if (hours === '') {
    errors.hours_saved_per_week = 'Enter the hours saved per week (0 or more).'
  } else if (!/^\d+(\.\d+)?$/.test(hours)) {
    errors.hours_saved_per_week = 'Hours must be a number, 0 or more.'
  } else if (Number(hours) > 9999) {
    errors.hours_saved_per_week = 'That is more hours than fit in the database.'
  }
  return errors
}

// Only the fields an author may set. status and manager_comment are never
// sent from this form: the database rejects them from employees anyway.
export function buildUseCasePayload(values) {
  return {
    title: values.title.trim(),
    problem: values.problem.trim(),
    ai_tool: values.ai_tool,
    department_id: values.department_id,
    hours_saved_per_week: Number(values.hours_saved_per_week),
  }
}

export function validateSignUp(values) {
  const errors = {}
  if (!values.fullName?.trim()) errors.fullName = 'Enter your full name.'
  if (!/^\S+@\S+\.\S+$/.test(values.email?.trim() ?? '')) errors.email = 'Enter a valid email address.'
  if ((values.password ?? '').length < MIN_PASSWORD_LENGTH)
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  return errors
}

// Sign-up data stored on the user and copied to the profile by the database
// trigger. A role is never sent: every new user is an employee.
// No department here: departments are readable only after login (RLS), so
// the department is chosen on each use case instead.
export function buildSignUpMetadata(values) {
  return { full_name: values.fullName.trim() }
}

// A screenshot must be one image of an allowed type, at most 5 MB. Returns an
// error message, or '' when the file is fine (or there is no file).
export function validateScreenshot(file) {
  if (!file) return ''
  if (!SCREENSHOT_TYPES.includes(file.type)) return 'Choose a PNG, JPEG, WebP or GIF image.'
  if (file.size > MAX_SCREENSHOT_BYTES) return 'The image is larger than 5 MB. Choose a smaller one.'
  return ''
}
