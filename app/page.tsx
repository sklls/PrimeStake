import Link from 'next/link'
import { createPublicClient } from '@/lib/supabase-server'
import { SPORTS, ALL_SPORTS, SportType } from '@/lib/sports'
import SportIcon from '@/components/ui/SportIcon'
import { LiveDot } from '@/components/ui/live-dot'
import MatchCard, { type CardMatch, type CardScore } from '@/components/markets/MatchCard'

// Public match data only: cache for 30s instead of rendering fresh every hit.
export const revalidate = 30

const MATCH_SELECT =
  'id, sport, status, team_a, team_b, match_date, venue, markets(id, market_type, status, title, bet_options(id, label, total_amount_bet, seed_amount))'

export default async function HomePage() {
  const supabase = createPublicClient()
  let { data: matches } = await supabase
    .from('matches')
    .select(MATCH_SELECT)
    .in('status', ['live', 'upcoming'])
    .order('match_date', { ascending: true })

  // If markets cannot be embedded for an anonymous reader, still list the matches.
  if (!matches) {
    const fallback = await supabase
      .from('matches')
      .select('id, sport, status, team_a, team_b, match_date, venue')
      .in('status', ['live', 'upcoming'])
      .order('match_date', { ascending: true })
    matches = (fallback.data ?? []) as unknown as typeof matches
  }

  const all = (matches ?? []) as unknown as CardMatch[]
  const now = Date.now()
  const live = all.filter(m => m.status === 'live')
  const upcoming = all.filter(m => m.status === 'upcoming' && (!m.match_date || new Date(m.match_date).getTime() > now))

  const scores = new Map<string, CardScore>()
  if (live.length) {
    // Separate query: if live scoring is not set up yet, the home page still renders.
    const { data } = await supabase
      .from('match_scores').select('match_id, state').in('match_id', live.map(m => m.id))
    for (const s of data ?? []) scores.set(s.match_id as string, (s.state ?? null) as CardScore)
  }

  const counts = Object.fromEntries(ALL_SPORTS.map(s => [s, { live: 0, upcoming: 0 }])) as Record<SportType, { live: number; upcoming: number }>
  for (const m of all) {
    if (!counts[m.sport]) continue
    if (m.status === 'live') counts[m.sport].live++
    else counts[m.sport].upcoming++
  }

  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Markets</h1>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {ALL_SPORTS.map(sport => {
            const { live: l, upcoming: u } = counts[sport]
            return (
              <Link
                key={sport}
                href={`/sports/${sport}`}
                className="flex shrink-0 items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-foreground/25 hover:bg-muted/50"
              >
                <SportIcon sport={sport} className="h-4 w-4 text-muted-foreground" />
                {SPORTS[sport].label}
                {l > 0 ? (
                  <span className="flex items-center gap-1 text-xs text-destructive"><LiveDot className="h-1.5 w-1.5" />{l}</span>
                ) : u > 0 ? (
                  <span className="text-xs text-muted-foreground tabular-nums">{u}</span>
                ) : null}
              </Link>
            )
          })}
        </div>
      </section>

      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <LiveDot /> Live now
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {live.map(m => <MatchCard key={m.id} match={m} score={scores.get(m.id)} />)}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Upcoming</h2>
        {upcoming.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.slice(0, 12).map(m => <MatchCard key={m.id} match={m} />)}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">
            Nothing scheduled right now. New matches show up here as soon as they are added.
          </p>
        )}
      </section>
    </div>
  )
}
