import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fetchProfile } from '../lib/api'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [profileUserId, setProfileUserId] = useState(null)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setSessionLoading(false)
    })
    // Keep this callback synchronous: calling Supabase inside it can deadlock.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setSessionLoading(false)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user?.id ?? null

  // The role always comes from the profiles table, never from user metadata.
  useEffect(() => {
    if (!userId) return
    let active = true
    fetchProfile(userId)
      .then((p) => active && (setProfile(p), setProfileUserId(userId)))
      .catch(() => active && (setProfile(null), setProfileUserId(userId)))
    return () => {
      active = false
    }
  }, [userId])

  // After a deliberate log-out, the next login should start fresh instead of
  // returning to the page the previous user was on.
  const [signedOut, setSignedOut] = useState(false)
  const signOut = useCallback(async () => {
    setSignedOut(true)
    await supabase.auth.signOut()
  }, [])
  const [lastUserId, setLastUserId] = useState(userId)
  if (userId !== lastUserId) {
    setLastUserId(userId)
    if (userId) setSignedOut(false)
  }

  const value = useMemo(() => {
    const currentProfile = userId && profileUserId === userId ? profile : null
    return {
      session,
      user: session?.user ?? null,
      profile: currentProfile,
      isManager: currentProfile?.role === 'manager',
      loading: sessionLoading || (Boolean(userId) && profileUserId !== userId),
      signedOut,
      signOut,
    }
  }, [session, sessionLoading, userId, profile, profileUserId, signedOut, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
