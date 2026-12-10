import Link from 'next/link'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { notFound } from 'next/navigation'
import { SPORTS, SportType, hasFantasy } from '@/lib/sports'
import AdBanner from '@/components/ui/AdBanner'
import SportIcon from '@/components/ui/SportIcon'
import { LiveDot } from '@/components/ui/live-dot'
import MatchCard, { type CardMarket } from '@/components/markets/MatchCard'

export const dynamic = 'force-dynamic'

type Match = {
  id: string
  team_a: string
  team_b: string
  match_date: string
  venue: string | null
  status: string
  sport: SportType
  markets: CardMarket[]
  /** One row, or an array of one, depending on how the embed is resolved. */
  match_scores?: ScoreEmbed | ScoreEmbed[] | null
}

type ScoreEmbed = { state: { score?: { a: string; b: string }; status?: string; result?: string | null } | null }

function scoreOf(m: Match) {
  const row = Array.isArray(m.match_scores) ? m.match_scores[0] : m.match_scores
  return row?.state ?? null
}

export default async function SportBettingPage({ params }: { params: Promise<{ sport: string }> }) {
  const sport = (await params).sport as SportType
  if (!SPORTS[sport]) notFound()

  const supabase = await createServerSupabaseClient()
  const { data: matches } = await supabase
    .from('matches')
    .select('*, markets(id, market_type, status, title, bet_options(id, label, total_amount_bet, seed_amount))')
    .eq('sport', sport)
    .order('match_date', { ascending: true })

  // Fetched separately rather than embedded: if live scoring is not set up in
  // the database yet, this query fails on its own and the list still loads.
  const ids = (matches ?? []).map((m: Match) => m.id)
  if (ids.length) {
    const { data: scores } = await supabase.from('match_scores').select('match_id, state').in('match_id', ids)
    const byId = new Map((scores ?? []).map(s => [s.match_id as string, { state: s.state }]))
    for (const m of (matches ?? []) as Match[]) m.match_scores = byId.get(m.id) ?? null
  }

  const now = new Date()
  const live      = (matches ?? []).filter((m: Match) => m.status === 'live')
  const upcoming  = (matches ?? []).filter((m: Match) => m.status === 'upcoming' && new Date(m.match_date) > now)
  const completed = (matches ?? [])
    .filter((m: Match) => m.status === 'completed' || (m.status === 'upcoming' && new Date(m.match_date) <= now))
    .sort((a, b) => new Date(b.match_date).getTime() - new Date(a.match_date).getTime())

  // Fantasy sports get a mode chooser above this page; the rest come from home.
  const backHref  = hasFantasy(sport) ? `/sports/${sport}` : '/'
  const backLabel = hasFantasy(sport) ? `← ${SPORTS[sport].label}` : '← Markets'

  const card = (m: Match) => <MatchCard key={m.id} match={m} score={scoreOf(m)} showSport={false} />

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link href={backHref} className="text-sm text-muted-foreground transition-colors hover:text-foreground">{backLabel}</Link>
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
          <SportIcon sport={sport} className="h-6 w-6 text-muted-foreground" />
          {SPORTS[sport].label}
        </h1>
      </div>

      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold"><LiveDot /> Live now</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{live.map(card)}</div>
        </section>
      )}

      <AdBanner />

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Upcoming</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map(card)}</div>
        </section>
      )}

      <AdBanner />

      {completed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-muted-foreground">Completed</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{completed.map(card)}</div>
        </section>
      )}

      {(matches ?? []).length === 0 && (
        <p className="rounded-xl border border-dashed px-5 py-16 text-center text-sm text-muted-foreground">
          No {SPORTS[sport].label.toLowerCase()} matches scheduled yet.
        </p>
      )}
    </div>
  )
}
