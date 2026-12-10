import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import { format } from 'date-fns'
import { formatCredits, formatCreditsSigned } from '@/lib/credits'
import DataError from '@/components/ui/DataError'
import { sentenceCase } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const STATUS_COLORS: Record<string, string> = {
  pending: 'text-warning bg-warning/10',
  won:     'text-success bg-success/10',
  lost:    'text-destructive bg-destructive/10',
  void:    'text-muted-foreground bg-muted',
}

export default async function LedgerPage() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') redirect('/')

  const admin = createAdminClient()

  // Fetch all bets with full context
  const { data: bets, error: betsErr } = await admin
    .from('bets')
    .select(`
      id, amount, odds_at_placement, status, payout, placed_at, settled_at,
      profiles(display_name),
      markets(market_type, title, result, matches(team_a, team_b, match_date)),
      bet_options(label)
    `)
    .order('placed_at', { ascending: false })

  // An empty ledger and a broken one look identical, and this is the page an
  // admin uses to check the books. It must never quietly show zero.
  if (betsErr) {
    console.error('[admin/ledger] bets query failed:', betsErr)
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Ledger</h1>
        <DataError what="the ledger" />
      </div>
    )
  }

  // Aggregate stats per user
  const userMap: Record<string, {
    name: string
    totalStaked: number
    totalPayout: number
    won: number
    lost: number
    pending: number
  }> = {}

  for (const bet of bets ?? []) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b = bet as any
    const name = b.profiles?.display_name ?? 'Unknown'
    if (!userMap[name]) {
      userMap[name] = { name, totalStaked: 0, totalPayout: 0, won: 0, lost: 0, pending: 0 }
    }
    userMap[name].totalStaked += Number(b.amount)
    if (b.status === 'won')     { userMap[name].totalPayout += Number(b.payout ?? 0); userMap[name].won++ }
    if (b.status === 'lost')    { userMap[name].lost++ }
    if (b.status === 'pending') { userMap[name].pending++ }
  }

  const userSummaries = Object.values(userMap).sort((a, b) => b.totalStaked - a.totalStaked)

  const totalStaked  = (bets ?? []).reduce((s, b) => s + Number(b.amount), 0)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const totalPaidOut = (bets ?? []).filter((b: any) => b.status === 'won').reduce((s, b) => s + Number((b as any).payout ?? 0), 0)
  const houseEdge    = totalStaked - totalPaidOut

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ledger</h1>
        <p className="text-muted-foreground text-sm mt-1">All bets placed across all users and matches</p>
      </div>

      {/* Totals banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl shadow-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Total Bets</p>
          <p className="text-2xl font-semibold tracking-tight">{(bets ?? []).length}</p>
        </div>
        <div className="bg-card border border-border rounded-xl shadow-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Total Staked</p>
          <p className="text-2xl font-semibold tracking-tight">{formatCredits(totalStaked)}</p>
        </div>
        <div className="bg-card border border-border rounded-xl shadow-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Total Paid Out</p>
          <p className="text-2xl font-semibold tracking-tight text-success">{formatCredits(totalPaidOut)}</p>
        </div>
        <div className="bg-card border border-border rounded-xl shadow-card p-4">
          <p className="text-xs text-muted-foreground mb-1">House Edge</p>
          <p className="text-2xl font-semibold tracking-tight text-warning">{formatCredits(houseEdge)}</p>
        </div>
      </div>

      {/* Per-user summary */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Per-User Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground border-b border-border">
                <th className="text-left py-2 pr-4">User</th>
                <th className="text-right py-2 pr-4">Staked</th>
                <th className="text-right py-2 pr-4">Paid Out</th>
                <th className="text-right py-2 pr-4">Net P&L</th>
                <th className="text-right py-2 pr-4">Won</th>
                <th className="text-right py-2 pr-4">Lost</th>
                <th className="text-right py-2">Pending</th>
              </tr>
            </thead>
            <tbody>
              {userSummaries.map((u) => {
                const net = u.totalPayout - u.totalStaked
                return (
                  <tr key={u.name} className="border-b border-border/50 hover:bg-card/50">
                    <td className="py-2 pr-4 font-medium text-foreground">{u.name}</td>
                    <td className="py-2 pr-4 text-right text-foreground">{formatCredits(u.totalStaked)}</td>
                    <td className="py-2 pr-4 text-right text-success">{formatCredits(u.totalPayout)}</td>
                    <td className={`py-2 pr-4 text-right font-semibold ${net >= 0 ? 'text-success' : 'text-destructive'}`}>
                      {formatCreditsSigned(net)}
                    </td>
                    <td className="py-2 pr-4 text-right text-success">{u.won}</td>
                    <td className="py-2 pr-4 text-right text-destructive">{u.lost}</td>
                    <td className="py-2 text-right text-warning">{u.pending}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full bet log */}
      <div>
        <h2 className="text-lg font-semibold mb-3">All Bets (newest first)</h2>
        <div className="space-y-1">
          {(bets ?? []).length === 0 && (
            <p className="text-muted-foreground text-sm">No bets placed yet.</p>
          )}
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {(bets ?? []).map((bet: any) => (
            <div
              key={bet.id}
              className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border rounded-lg px-4 py-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground">
                    {bet.profiles?.display_name ?? '—'}
                  </span>
                  <span className="text-xs text-muted-foreground">→</span>
                  <span className="text-xs text-foreground">
                    {bet.markets?.matches?.team_a} vs {bet.markets?.matches?.team_b}
                  </span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground capitalize">
                    {bet.markets?.market_type === 'custom' && bet.markets?.title ? bet.markets.title : bet.markets?.market_type?.replace('_', ' ')}
                  </span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs font-medium text-info">{bet.bet_options?.label}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {format(new Date(bet.placed_at), 'dd MMM yyyy, h:mm a')}
                  {bet.settled_at && ` · settled ${format(new Date(bet.settled_at), 'dd MMM, h:mm a')}`}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm text-foreground">
                  {formatCredits(Number(bet.amount))}
                  <span className="text-xs text-muted-foreground ml-1">
                    {bet.odds_at_placement == null ? 'pari-mutuel' : `@ ${Number(bet.odds_at_placement).toFixed(2)}x`}
                  </span>
                </p>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_COLORS[bet.status] ?? 'text-muted-foreground'}`}>
                  {bet.status === 'won'
                    ? formatCreditsSigned(Number(bet.payout))
                    : sentenceCase(bet.status)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
