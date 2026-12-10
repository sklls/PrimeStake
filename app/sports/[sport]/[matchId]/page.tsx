import { createServerSupabaseClient } from '@/lib/supabase-server'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import Link from 'next/link'
import MarketsSection from '@/components/betting/MarketsSection'
import LiveScoreboard from '@/components/live/LiveScoreboard'
import type { Scoreboard } from '@/lib/scoring/types'
import { SPORTS, SportType } from '@/lib/sports'
import { formatCredits } from '@/lib/credits'
import SportIcon from '@/components/ui/SportIcon'
import { LiveDot } from '@/components/ui/live-dot'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

export default async function MatchPage({ params: paramsPromise }: { params: Promise<{ sport: string; matchId: string }> }) {
  const params = await paramsPromise
  const sport = params.sport as SportType
  if (!SPORTS[sport]) notFound()

  const supabase = await createServerSupabaseClient()
  const [{ data: match }, { data: { user } }, { data: scoreRow }] = await Promise.all([
    supabase
      .from('matches')
      .select('*, markets(*, bet_options(id, label, total_amount_bet, seed_amount))')
      .eq('id', params.matchId)
      .eq('sport', sport)
      .single(),
    supabase.auth.getUser(),
    // Readable by anyone, so watching a match needs no account.
    supabase.from('match_scores').select('state').eq('match_id', params.matchId).maybeSingle(),
  ])

  if (!match) notFound()

  let userBalance: number | null = null
  let isReferee = false
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('wallet_balance, role')
      .eq('id', user.id)
      .single()
    userBalance = profile?.wallet_balance ?? null
    isReferee = profile?.role === 'umpire'
  }

  const isLive = match.status === 'live'

  return (
    <div className="space-y-6">
      <Link href={`/sports/${sport}/betting`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        ← <SportIcon sport={sport} className="h-4 w-4" /> {SPORTS[sport].label}
      </Link>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {isLive ? (
            <Badge variant="live"><LiveDot className="h-1.5 w-1.5" /> Live</Badge>
          ) : (
            <Badge variant={match.status === 'upcoming' ? 'info' : 'secondary'}>
              {match.status.charAt(0).toUpperCase() + match.status.slice(1)}
            </Badge>
          )}
          <span className="tabular-nums">{format(new Date(match.match_date), 'EEE d MMM yyyy, h:mm a')}</span>
          {match.venue && <><span aria-hidden="true">·</span><span>{match.venue}</span></>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {match.team_a} <span className="font-normal text-muted-foreground">vs</span> {match.team_b}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-6">
          <LiveScoreboard
            matchId={match.id}
            teams={{ a: match.team_a, b: match.team_b }}
            initial={(scoreRow?.state as Scoreboard | undefined) ?? null}
          />

          <section className="space-y-3">
            <h2 className="text-base font-semibold">Markets</h2>
            <MarketsSection
              initialMarkets={match.markets ?? []}
              matchId={match.id}
              userBalance={userBalance}
            />
          </section>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          {!user && (
            <Card className="p-5">
              <p className="font-medium">Make a prediction</p>
              <p className="mt-1 text-sm text-muted-foreground">Log in to back an outcome in any open market.</p>
              <div className="mt-4 flex gap-2">
                <Button asChild className="flex-1"><Link href="/login?mode=signup">Sign up</Link></Button>
                <Button asChild variant="outline" className="flex-1"><Link href="/login">Log in</Link></Button>
              </div>
            </Card>
          )}

          {isReferee && (
            <Card className="p-5 text-sm text-muted-foreground">
              Referee accounts score matches and cannot place predictions.
            </Card>
          )}

          {user && !isReferee && userBalance !== null && (
            <Card className="p-5">
              <p className="text-xs text-muted-foreground">Available balance</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCredits(userBalance)}</p>
              <Link href="/dashboard" className="mt-3 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                View portfolio
              </Link>
            </Card>
          )}

          <Card className="p-5 text-sm">
            <p className="font-medium">How payouts work</p>
            <p className="mt-1 text-muted-foreground">
              Every prediction goes into a shared pool. When the market settles, the people who backed the
              winning outcome split it in proportion to their stake. Chance is each outcome&apos;s share of the pool.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
