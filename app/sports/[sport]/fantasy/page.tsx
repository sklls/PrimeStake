import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase-server'
import { format } from 'date-fns'
import { notFound } from 'next/navigation'
import { SPORTS, SportType, hasFantasy } from '@/lib/sports'
import { formatCredits } from '@/lib/credits'
import DataError from '@/components/ui/DataError'
import { Badge } from '@/components/ui/badge'
import { sentenceCase } from '@/lib/utils'

export const dynamic = 'force-dynamic'

type ContestRow = {
  id: string
  match_id: string
  entry_fee: string
  prize_pool: string
  status: string
  locks_at: string
  entrants: number
  match: { team_a: string; team_b: string; match_date: string; venue: string | null }
}

function ContestCard({ sport, contest }: { sport: string; contest: ContestRow }) {
  const locksAt = new Date(contest.locks_at)
  const isOpen = contest.status === 'open' && locksAt > new Date()
  const inPlay = !isOpen && (contest.status === 'open' || contest.status === 'locked')

  return (
    <Link
      href={`/sports/${sport}/fantasy/${contest.match_id}`}
      className="group flex flex-col rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <Badge variant={isOpen ? 'success' : inPlay ? 'live' : contest.status === 'void' ? 'warning' : 'secondary'}>
          {isOpen ? 'Open' : inPlay ? 'In play' : sentenceCase(contest.status)}
        </Badge>
        <span className="tabular-nums">
          {isOpen ? `Locks ${format(locksAt, 'd MMM, h:mm a')}` : format(locksAt, 'd MMM, h:mm a')}
        </span>
      </div>

      <h3 className="mt-3 text-[15px] font-semibold group-hover:underline group-hover:underline-offset-2">
        {contest.match.team_a} vs {contest.match.team_b}
      </h3>
      {contest.match.venue && <p className="mt-0.5 text-xs text-muted-foreground">{contest.match.venue}</p>}

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Entry</dt>
          <dd className="font-medium tabular-nums">{formatCredits(Number(contest.entry_fee))}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Entrants</dt>
          <dd className="font-medium tabular-nums">{contest.entrants}</dd>
        </div>
        <div className="text-right">
          <dt className="text-xs text-muted-foreground">Prize pool</dt>
          <dd className="font-semibold tabular-nums">{formatCredits(Number(contest.prize_pool))}</dd>
        </div>
      </dl>
    </Link>
  )
}

function Section({ title, contests, sport }: {
  title: string; contests: ContestRow[]; sport: string
}) {
  if (contests.length === 0) return null
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {contests.map(c => <ContestCard key={c.id} sport={sport} contest={c} />)}
      </div>
    </section>
  )
}

function PageHeader({ sport }: { sport: SportType }) {
  return (
    <div className="space-y-3">
      <Link href={`/sports/${sport}`} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
        ← {SPORTS[sport].label}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{SPORTS[sport].label} fantasy</h1>
    </div>
  )
}

export default async function FantasyContestsPage({ params }: { params: Promise<{ sport: string }> }) {
  const sport = (await params).sport as SportType
  if (!SPORTS[sport]) notFound()
  if (!hasFantasy(sport)) notFound()

  // Entrant counts are an aggregate over contest_entries, which RLS keeps
  // private per user — read them with the admin client. No lineup is exposed.
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('contests')
    .select('id, match_id, entry_fee, prize_pool, status, locks_at, matches!inner(sport, team_a, team_b, match_date, venue), contest_entries(count)')
    .eq('matches.sport', sport)
    .order('locks_at', { ascending: true })

  // Never let a failed read fall through to the empty state — "no contests
  // yet" would be a lie, and an unfalsifiable one.
  if (error) {
    console.error('[fantasy/contests] query failed:', error)
    return (
      <div className="space-y-8">
        <PageHeader sport={sport} />
        <DataError what="the contest list" />
      </div>
    )
  }

  const contests: ContestRow[] = (data ?? []).map(c => {
    const m = c.matches as unknown as { team_a: string; team_b: string; match_date: string; venue: string | null }
    const counts = c.contest_entries as unknown as { count: number }[]
    return {
      id: c.id,
      match_id: c.match_id,
      entry_fee: c.entry_fee,
      prize_pool: c.prize_pool,
      status: c.status,
      locks_at: c.locks_at,
      entrants: counts?.[0]?.count ?? 0,
      match: m,
    }
  })

  const now = new Date()
  const open      = contests.filter(c => c.status === 'open' && new Date(c.locks_at) > now)
  const inPlay    = contests.filter(c => (c.status === 'open' && new Date(c.locks_at) <= now) || c.status === 'locked')
  const completed = contests
    .filter(c => c.status === 'settled' || c.status === 'void')
    .sort((a, b) => new Date(b.locks_at).getTime() - new Date(a.locks_at).getTime())

  return (
    <div className="space-y-8">
      <PageHeader sport={sport} />

      <Section title="Open for entry" contests={open}      sport={sport} />
      <Section title="In play"        contests={inPlay}    sport={sport} />
      <Section title="Completed"      contests={completed} sport={sport} />

      {contests.length === 0 && (
        <p className="rounded-xl border border-dashed px-5 py-16 text-center text-sm text-muted-foreground">
          No fantasy contests yet.
        </p>
      )}
    </div>
  )
}
