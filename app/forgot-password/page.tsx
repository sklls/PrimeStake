'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

export default function ForgotPasswordPage() {
  const supabase = createClient()

  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    // Land on the existing callback, which exchanges the code for a session
    // and then forwards to the page where the new password is chosen.
    const redirectTo = `${window.location.origin}/auth/callback?next=/update-password`
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })

    if (error) {
      // Supabase never reveals whether an address has an account here, so the
      // only errors worth showing are about sending, not about the account.
      const rateLimited = error.status === 429 || /rate limit/i.test(error.message)
      setError(
        rateLimited
          ? 'Too many requests just now. Please wait a minute and try again.'
          : 'We could not send the email just now. Please try again in a moment.'
      )
    } else {
      setSent(true)
    }

    setLoading(false)
  }

  return (
    <div className="flex min-h-[calc(100vh-9rem)] items-center justify-center">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-card">

        {sent ? (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight">Check your email</h2>
            {/* Deliberately the same wording whether or not the address has an
                account, so this page cannot be used to find out who is signed up. */}
            <p className="text-muted-foreground text-sm">
              If <span className="text-foreground">{email.trim()}</span> has a PrimeStake account, a
              link to set a new password is on its way.
            </p>
            <p className="text-muted-foreground text-xs">
              The link lasts about an hour and can only be used once. If nothing arrives, check
              your spam folder.
            </p>
            <button
              onClick={() => { setSent(false); setError('') }}
              className="inline-flex h-11 w-full items-center justify-center rounded-md border border-input bg-background text-sm font-medium shadow-sm transition-colors hover:bg-muted"
            >
              Use a different email
            </button>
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
              Forgot your password?
            </h2>
            <p className="text-muted-foreground text-sm mb-6">
              Enter your email and we&apos;ll send you a link to set a new one.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                autoComplete="username"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring"
              />

              {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

              <button
                type="submit"
                disabled={loading || !email.trim()}
                className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? 'Sending…' : 'Send reset link'}
              </button>
            </form>

            <Link
              href="/login"
              className="block text-center text-sm text-muted-foreground hover:text-foreground transition-colors mt-4"
            >
              Back to log in
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
