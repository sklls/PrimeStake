import { createServerSupabaseClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import { format } from 'date-fns'
import Link from 'next/link'
import { formatCredits, formatCreditsSigned } from '@/lib/credits'
import { sentenceCase } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const dynamic = 'force-dynamic'

const TX_COLORS: Record<string, string> = {
  bet: 'text-destructive',
  win: 'text-primary',
  topup: 'text-foreground',
  refund: 'text-warning',
}

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: bets }, { data: transactions }, { data: estimates }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase
      .from('bets')
      .select(`
        id, amount, odds_at_placement, status, payout, placed_at,
        markets(market_type, title, result, matches(team_a, team_b)),
        bet_options(label)
      `)
      .eq('user_id', user.id)
      .order('placed_at', { ascending: false }),
    supabase
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase.rpc('get_bet_estimates', { p_user_id: user.id }),
  ])

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const estimateMap = new Map<string, number>((estimates ?? []).map((e: any) => [e.bet_id, Number(e.expected_payout)]))

  const settledBets = (bets ?? []).filter((b: { status: string }) => ['won', 'lost'].includes(b.status))
  const totalWon = (bets ?? []).filter((b: { status: string }) => b.status === 'won').length
  const totalBets = (bets ?? []).length
  const winRate = settledBets.length > 0 ? ((totalWon / settledBets.length) * 100).toFixed(0) : null

  const totalStaked = settledBets.reduce((s: number, b: { amount: number }) => s + Number(b.amount), 0)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const totalPayouts = settledBets.filter((b: any) => b.status === 'won').reduce((s: number, b: { payout: number }) => s + Number(b.payout ?? 0), 0)
  const netProfit = totalPayouts - totalStaked
  const roi = totalStaked > 0 ? ((netProfit / totalStaked) * 100).toFixed(1) : null

  const pending = (bets ?? []).filter((b: { status: string }) => b.status === 'pending')
  const atStake = pending.reduce((s: number, b: { amount: number }) => s + Number(b.amount), 0)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio</h1>
        {profile?.display_name && <p className="mt-1 text-sm text-muted-foreground">{profile.display_name}</p>}
      </div>

      {profile?.role === 'user' && profile?.approved === false && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-2 text-sm text-warning">
          Your account is waiting for an admin to approve it. Once approved, you&apos;ll receive the weekly stipend.
        </p>
      )}

      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-border sm:grid-cols-4">
        <Stat label="Balance" value={formatCredits(Number(profile?.wallet_balance ?? 0))} sub={atStake > 0 ? `${formatCredits(atStake)} in open positions` : undefined} />
        <Stat
          label="Net profit"
          value={formatCreditsSigned(netProfit)}
          tone={settledBets.length === 0 ? undefined : netProfit >= 0 ? 'up' : 'down'}
          sub={roi !== null ? `${roi}% return on stake` : undefined}
        />
        <Stat
          label="Win rate"
          value={winRate !== null ? `${winRate}%` : '—'}
          sub={settledBets.length > 0 ? `${totalWon} of ${settledBets.length} settled` : 'Nothing settled yet'}
        />
        <Stat
          label="Predictions"
          value={String(totalBets)}
          sub={pending.length > 0 ? `${pending.length} open` : undefined}
        />
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Positions</h2>
        {(bets ?? []).length === 0 ? (
          <Card className="px-5 py-10 text-center text-sm text-muted-foreground">
            No predictions yet. <Link href="/" className="font-medium text-foreground underline underline-offset-4">Browse markets</Link>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Market</TableHead>
                  <TableHead className="text-right">Stake</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Odds</TableHead>
                  <TableHead className="pr-5 text-right">Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {(bets ?? []).map((bet: any) => {
                  const expectedPayout = bet.status === 'pending' ? estimateMap.get(bet.id) ?? null : null
                  const marketName = bet.markets?.market_type === 'custom' && bet.markets?.title
                    ? bet.markets.title
                    : sentenceCase(bet.markets?.market_type)
                  return (
                    <TableRow key={bet.id}>
                      <TableCell className="pl-5">
                        <p className="font-medium">{bet.bet_options?.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {marketName} · {bet.markets?.matches?.team_a} vs {bet.markets?.matches?.team_b}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">{format(new Date(bet.placed_at), 'd MMM, h:mm a')}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCredits(Number(bet.amount))}</TableCell>
                      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                        {bet.odds_at_placement == null ? 'Pool' : `${Number(bet.odds_at_placement).toFixed(2)}x`}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        {bet.status === 'pending' ? (
                          <div className="flex flex-col items-end gap-0.5">
                            <Badge variant="warning">Open</Badge>
                            {expectedPayout !== null && (
                              <span className="text-xs text-muted-foreground tabular-nums">Est. {formatCredits(expectedPayout)}</span>
                            )}
                          </div>
                        ) : bet.status === 'won' ? (
                          <span className="font-semibold text-primary tabular-nums">{formatCreditsSigned(Number(bet.payout))}</span>
                        ) : (
                          <Badge variant={bet.status === 'lost' ? 'destructive' : 'secondary'}>{sentenceCase(bet.status)}</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Activity</h2>
        {(transactions ?? []).length === 0 ? (
          <Card className="px-5 py-10 text-center text-sm text-muted-foreground">No transactions yet.</Card>
        ) : (
          <Card className="divide-y">
            {(transactions ?? []).map((tx: { id: string; type: string; amount: number; description: string | null; created_at: string }) => (
              <div key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm">{tx.description ?? sentenceCase(tx.type)}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">{format(new Date(tx.created_at), 'd MMM yyyy, h:mm a')}</p>
                </div>
                <p className={`shrink-0 text-sm font-medium tabular-nums ${TX_COLORS[tx.type] ?? 'text-foreground'}`}>
                  {formatCreditsSigned(Number(tx.amount))}
                </p>
              </div>
            ))}
          </Card>
        )}
      </section>
    </div>
  )
}

function Stat({
  label, value, sub, tone, className,
}: { label: string; value: string; sub?: string; tone?: 'up' | 'down'; className?: string }) {
  return (
    <div className={`bg-card p-5 ${className ?? ''}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone === 'up' ? 'text-primary' : tone === 'down' ? 'text-destructive' : 'text-foreground'}`}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}
