import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { Alert, Button, Field, Input } from '../components/ui'
import { AuthCard } from './AuthCard'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const notice = location.state?.notice
  const from = location.state?.from?.pathname || '/my-use-cases'

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setError('')
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setSubmitting(true)
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setSubmitting(false)
    if (err) {
      setError(friendlyError(err))
      return
    }
    navigate(from, { replace: true })
  }

  return (
    <AuthCard
      title="Log in"
      subtitle="Track how AI saves time in your team."
      footer={
        <>
          No account yet?{' '}
          <Link to="/signup" className="font-medium text-teal-800 hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Alert kind="info">{notice}</Alert>
        <Alert>{error}</Alert>
        <Field label="Email" id="email">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" id="password">
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthCard>
  )
}
