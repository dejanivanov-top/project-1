// Turns Supabase errors into plain words for the user.
export function friendlyError(error) {
  if (!error) return ''
  const msg = (error.message || String(error)).toLowerCase()
  const code = error.code

  if (msg.includes('invalid login credentials')) return 'Wrong email or password.'
  if (msg.includes('email not confirmed'))
    return 'Please confirm your email first. Check your inbox for the link.'
  if (msg.includes('already registered') || code === 'user_already_exists')
    return 'An account with this email already exists. Try logging in.'
  if (code === 'weak_password' || msg.includes('password should'))
    return 'That password is too weak. Use a longer one.'
  if (msg.includes('rate limit')) return 'Too many attempts. Wait a minute and try again.'
  if (code === '42501' || msg.includes('row-level security'))
    return 'You are not allowed to do that.'
  if (code === '23514') return 'Some values are not allowed. Check the form and try again.'
  if (code === 'PGRST116') return 'This use case was not found.'
  if (msg.includes('jwt') || msg.includes('session')) return 'Your session has expired. Please log in again.'
  if (msg.includes('failed to fetch') || msg.includes('network'))
    return 'Could not reach the server. Check your connection.'
  return error.message || 'Something went wrong. Please try again.'
}
