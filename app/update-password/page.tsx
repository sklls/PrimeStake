'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { validateNewPassword, MIN_PASSWORD_LENGTH } from '@/lib/password'

export default function UpdatePasswordPage() {
  const router = useRouter()
  const supabase = createClient()

  // The recovery link gives the visitor a real session via /auth/callback.
  // Without one there is nothing to update, so say so plainly instead of
  // letting the form fail on submit.
  const [status, setStatus] = useState<'checking' | 'ready' | 'no-session'>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [reveal, setReveal] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setStatus(data.session ? 'ready' : 'no-session')
    })
    return () => { active = false }
  }, [supabase])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const check = validateNewPassword(password, confirm)
    if (!check.ok) {
      setError(check.error)
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)

    if (error) {
      setError(
        /different from the old password/i.test(error.message)
          ? 'That is already your current password. Please choose a new one.'
          : error.message
      )
      return
    }

    // The recovery session is a real session, so they are signed in already.
    router.push('/')
  }

  if (status === 'checking') {
    return (
      <div className="flex min-h-[calc(100vh-9rem)] items-center justify-center">
        <p className="text-muted-foreground text-sm">Checking your link…</p>
      </div>
    )
  }

  return (
    <div className="flex min-h-[calc(100vh-9rem)] items-center justify-center">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-card">

        {status === 'no-session' ? (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">This link has expired</h2>
            <p className="text-muted-foreground text-sm">
              Reset links last about an hour and work only once. Request a fresh one and it will
              work straight away.
            </p>
            <Link
              href="/forgot-password"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              Send a new link
            </Link>
            <Link
              href="/login"
              className="block text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Back to log in
            </Link>
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold tracking-tight mb-2">
              Choose a new password
            </h2>
            {/* The rule is stated before they type, not after they submit. */}
            <p className="text-muted-foreground text-sm mb-6">
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type={reveal ? 'text' : 'password'}
                placeholder="New password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
                autoComplete="new-password"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring"
              />
              <input
                type={reveal ? 'text' : 'password'}
                placeholder="Confirm new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                autoComplete="new-password"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring"
              />

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={reveal}
                  onChange={(e) => setReveal(e.target.checked)}
                  className="accent-primary"
                />
                Show passwords
              </label>

              {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? 'Saving…' : 'Save new password'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
