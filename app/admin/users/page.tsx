'use client'

import { useEffect, useState } from 'react'
import { formatCredits } from '@/lib/credits'

type User = {
  id: string
  display_name: string
  wallet_balance: number
  role: string
  approved: boolean
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<User | null>(null)
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [msg, setMsg] = useState('')
  const [msgType, setMsgType] = useState<'success' | 'error'>('success')
  // Shown once, then dropped from memory when dismissed — there is no second copy.
  const [tempPw, setTempPw] = useState<{ name: string; email: string | null; password: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function loadUsers() {
    const res = await fetch('/api/admin/users')
    if (res.ok) {
      const list: User[] = await res.json()
      // Players waiting for approval first, so new sign-ups are not missed.
      list.sort((a, b) => Number(isPending(a)) === Number(isPending(b)) ? 0 : isPending(a) ? -1 : 1)
      setUsers(list)
    }
    setLoading(false)
  }

  useEffect(() => { loadUsers() }, [])

  async function handleTopup(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    setMsg('')
    const res = await fetch('/api/topup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_user_id: selected.id,
        amount: parseFloat(amount),
        description: description || undefined,
      }),
    })
    if (res.ok) {
      setMsg(`Topped up ${formatCredits(amount)} for ${selected.display_name}`)
      setMsgType('success')
      setAmount('')
      setDescription('')
      setSelected(null)
      loadUsers()
    } else {
      const d = await res.json()
      setMsg(d.error ?? 'Error')
      setMsgType('error')
    }
  }

  async function handleReset(user: User) {
    if (!confirm(`Reset ${user.display_name}'s wallet to 0 CR? This cannot be undone.`)) return
    setMsg('')
    const res = await fetch(`/api/admin/users?id=${user.id}`, { method: 'DELETE' })
    if (res.ok) {
      setMsg(`Wallet reset to 0 CR for ${user.display_name}`)
      setMsgType('success')
      loadUsers()
    } else {
      const d = await res.json()
      setMsg(d.error ?? 'Error resetting wallet')
      setMsgType('error')
    }
  }

  async function handleRole(user: User) {
    const toReferee = user.role !== 'umpire'
    if (!confirm(toReferee
      ? `Make ${user.display_name} a referee?\n\nThey will be able to score matches live, and will no longer be able to bet or enter fantasy contests.`
      : `Return ${user.display_name} to a normal player account?`)) return
    setMsg('')
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: user.id, role: toReferee ? 'umpire' : 'user' }),
    })
    const d = await res.json().catch(() => ({}))
    if (res.ok) {
      setMsg(toReferee ? `${user.display_name} is now a referee` : `${user.display_name} is a player again`)
      setMsgType('success')
      loadUsers()
    } else {
      setMsg(d.error ?? 'Could not change that role')
      setMsgType('error')
    }
  }

  async function handleApproval(user: User) {
    const approve = !user.approved
    if (!approve && !confirm(`Remove ${user.display_name}'s approval?\n\nThey will stop receiving the weekly stipend.`)) return
    setMsg('')
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: user.id, approved: approve }),
    })
    const d = await res.json().catch(() => ({}))
    if (res.ok) {
      setMsg(approve
        ? `${user.display_name} is approved and will get the weekly stipend`
        : `${user.display_name} will no longer get the weekly stipend`)
      setMsgType('success')
      loadUsers()
    } else {
      setMsg(d.error ?? 'Could not change approval')
      setMsgType('error')
    }
  }

  async function handlePasswordReset(user: User) {
    if (!confirm(
      `Set a new temporary password for ${user.display_name}?\n\n` +
      `Their current password stops working immediately. You will see the new one once, ` +
      `so be ready to pass it on.`
    )) return
    setMsg('')
    setCopied(false)
    const res = await fetch('/api/admin/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id }),
    })
    if (res.ok) {
      const d = await res.json()
      setTempPw({ name: user.display_name, email: d.email, password: d.password })
    } else {
      const d = await res.json().catch(() => ({}))
      setMsg(d.error ?? 'Could not reset that password')
      setMsgType('error')
    }
  }

  if (loading) return <div className="text-muted-foreground py-10 text-center">Loading...</div>

  const pendingCount = users.filter(isPending).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">User Wallets</h1>
        <p className="text-muted-foreground text-sm mt-1">Issue in-game credits to a player</p>
      </div>

      {pendingCount > 0 && (
        <div className="rounded-lg px-4 py-2 text-sm border bg-warning/10 border-warning/30 text-warning">
          {pendingCount === 1 ? '1 player is' : `${pendingCount} players are`} waiting for approval.
          Only approved players receive the weekly stipend.
        </div>
      )}

      {msg && (
        <div className={`rounded-lg px-4 py-2 text-sm border ${
          msgType === 'success'
            ? 'bg-success/10 border-success/30 text-success'
            : 'bg-destructive/10 border-destructive/30 text-destructive'
        }`}>{msg}</div>
      )}

      {/* New temporary password — the only time it is ever shown */}
      {tempPw && (
        <div className="bg-card border border-primary/40 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-foreground">
            New password for <span className="text-primary">{tempPw.name}</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            Give this to {tempPw.email ?? 'them'} now. It is shown only once and cannot be
            retrieved again — their old password already stops working.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 bg-accent rounded-lg text-primary font-mono text-base select-all">
              {tempPw.password}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(tempPw.password)
                setCopied(true)
              }}
              className="px-3 py-2 bg-muted hover:bg-accent text-foreground rounded-lg text-sm whitespace-nowrap"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="text-xs text-muted-foreground/80">
            Ask them to sign in with it and then change it from the reset link on the sign-in page.
          </p>
          <button
            type="button"
            onClick={() => { setTempPw(null); setCopied(false) }}
            className="px-4 py-2 bg-muted hover:bg-accent text-foreground rounded-lg text-sm"
          >
            Done
          </button>
        </div>
      )}

      {/* Top-up form */}
      {selected && (
        <form onSubmit={handleTopup} className="bg-card border border-success/30 rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-foreground">
            Top up: <span className="text-success">{selected.display_name}</span>
          </h2>
          <p className="text-sm text-muted-foreground">Current balance: {formatCredits(Number(selected.wallet_balance))}</p>
          <input
            required
            type="number"
            min="1"
            placeholder="Amount (CR)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 bg-accent rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-success"
          />
          <input
            placeholder="Note (e.g. Season credit grant)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 bg-accent rounded-lg text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-success"
          />
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 bg-success hover:bg-success/90 text-white rounded-lg text-sm font-medium">
              Add {formatCredits(amount || '0')} to Wallet
            </button>
            <button type="button" onClick={() => setSelected(null)} className="px-4 py-2 bg-muted text-foreground rounded-lg text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Users table */}
      <div className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-border text-muted-foreground text-xs">
              <th className="text-left px-4 py-3">User</th>
              <th className="text-right px-4 py-3">Balance</th>
              <th className="text-right px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border/50 flex flex-wrap items-start sm:table-row">
                <td className="px-4 pt-3 pb-1 sm:py-3 flex-1 min-w-0 sm:table-cell">
                  <p className="font-medium text-foreground">{u.display_name}</p>
                  <p className={`text-xs capitalize ${u.role === 'umpire' ? 'text-warning' : 'text-muted-foreground'}`}>
                    {u.role === 'umpire' ? 'referee' : u.role}
                    {isPending(u) && <span className="ml-2 normal-case text-warning">· awaiting approval</span>}
                  </p>
                </td>
                <td className="px-4 pt-3 pb-1 sm:py-3 text-right font-semibold text-success whitespace-nowrap sm:table-cell">
                  {formatCredits(Number(u.wallet_balance))}
                </td>
                <td className="px-4 pt-1 pb-3 sm:py-3 w-full sm:w-auto sm:text-right sm:table-cell">
                  <div className="flex flex-wrap items-center sm:justify-end gap-2">
                    {u.role === 'user' && (
                      <button
                        onClick={() => handleApproval(u)}
                        className={`px-3 py-1.5 sm:py-1 rounded text-xs font-medium ${
                          u.approved
                            ? 'bg-muted hover:bg-accent text-muted-foreground'
                            : 'bg-success hover:bg-success/90 text-white'
                        }`}
                      >
                        {u.approved ? 'Unapprove' : 'Approve'}
                      </button>
                    )}
                    <button
                      onClick={() => { setSelected(u); setAmount(''); setDescription('') }}
                      className="px-3 py-1.5 sm:py-1 bg-info hover:bg-info/90 text-white rounded text-xs font-medium"
                    >
                      Top Up
                    </button>
                    {u.role !== 'admin' && (
                      <button
                        onClick={() => handleRole(u)}
                        className={`px-3 py-1.5 sm:py-1 rounded text-xs font-medium ${
                          u.role === 'umpire'
                            ? 'bg-warning/20 hover:bg-warning/30 text-warning'
                            : 'bg-muted hover:bg-accent text-muted-foreground'
                        }`}
                      >
                        {u.role === 'umpire' ? 'Unmake referee' : 'Make referee'}
                      </button>
                    )}
                    <button
                      onClick={() => handlePasswordReset(u)}
                      className="px-3 py-1.5 sm:py-1 bg-primary/20 hover:bg-primary/40 text-primary rounded text-xs font-medium"
                    >
                      Password
                    </button>
                    <button
                      onClick={() => handleReset(u)}
                      className="px-3 py-1.5 sm:py-1 bg-destructive/20 hover:bg-destructive/40 text-destructive rounded text-xs font-medium"
                    >
                      Reset
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && (
          <p className="text-center text-muted-foreground py-10">No users registered yet.</p>
        )}
      </div>
    </div>
  )
}

/** A player account an admin has not approved for the weekly stipend yet. */
function isPending(u: User) {
  return u.role === 'user' && !u.approved
}
