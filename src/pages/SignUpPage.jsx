import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { buildSignUpMetadata, validateSignUp } from '../lib/validation'
import { MIN_PASSWORD_LENGTH } from '../lib/constants'
import { Alert, Button, Field, Input } from '../components/ui'
import { AuthCard } from './AuthCard'

export function SignUpPage() {
  const navigate = useNavigate()
  const [values, setValues] = useState({ fullName: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [confirmSent, setConfirmSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setError('')
    const found = validateSignUp(values)
    setErrors(found)
    if (Object.keys(found).length) return

    setSubmitting(true)
    const { data, error: err } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: { data: buildSignUpMetadata(values) },
    })
    setSubmitting(false)

    if (err) {
      setError(friendlyError(err))
      return
    }
    // With email confirmation on, an existing address comes back with no identities.
    if (data.user && data.user.identities?.length === 0) {
      setError('An account with this email already exists. Try logging in.')
      return
    }
    if (data.session) {
      navigate('/my-use-cases', { replace: true })
    } else {
      setConfirmSent(true)
    }
  }

  if (confirmSent) {
    return (
      <AuthCard title="Check your inbox">
        <p className="text-sm text-stone-700">
          We sent a confirmation link to <strong>{values.email.trim()}</strong>. Open it, then{' '}
          <Link to="/login" className="font-medium text-teal-800 hover:underline">
            log in
          </Link>
          .
        </p>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Log the ways you use AI at work."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-teal-800 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Alert>{error}</Alert>
        <Field label="Full name" id="fullName" error={errors.fullName}>
          <Input id="fullName" autoComplete="name" value={values.fullName} onChange={set('fullName')} error={errors.fullName} />
        </Field>
        <Field label="Email" id="email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email} />
        </Field>
        <Field label="Password" id="password" error={errors.password} hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={set('password')}
            error={errors.password}
          />
        </Field>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Sign up'}
        </Button>
      </form>
    </AuthCard>
  )
}
