import Link from 'next/link'
import { format } from 'date-fns'
import { notFound } from 'next/navigation'
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase-server'
import { SPORTS, SportType, hasFantasy } from '@/lib/sports'
import { resolveSquad } from '@/lib/fantasy/squad'
import TeamBuilder from '@/components/fantasy/TeamBuilder'
import ContestLeaderboard from '@/components/fantasy/ContestLeaderboard'
import DataError from '@/components/ui/DataError'
import { formatCredits } from '@/lib/credits'

export const dynamic = 'force-dynamic'

export default async function ContestPage({
  params: paramsPromise,
}: {
  params: Promise<{ sport: string; matchId: string }>
}) {
  const params = await paramsPromise
  const sport = params.sport as SportType
  if (!SPORTS[sport] || !hasFantasy(sport)) notFound()

  const admin = createAdminClient()
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: match, error: matchErr } = await admin
    .from('matches')
    .select('id, sport, team_a, team_b, match_date, venue')
    .eq('id', params.matchId)
    .single()

  // A failed read is not a missing fixture. PGRST116 is "no rows", which is a
  // genuine 404; anything else is our problem and must not masquerade as one.
  if (matchErr && matchErr.code !== 'PGRST116') {
    console.error('[fantasy/contest] match query failed:', matchErr)
    return <div className="space-y-6"><DataError what="this fixture" /></div>
  }
  if (!match || match.sport !== sport) notFound()

  const header = (
    <div className="space-y-3">
      <Link href={`/sports/${sport}/fantasy`} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
        ← Contests
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        {match.team_a} <span className="font-normal text-muted-foreground">vs</span> {match.team_b}
      </h1>
    </div>
  )

  const { data: contest, error: contestErr } = await admin
    .from('contests')
    .select('id, entry_fee, status, prize_pool, locks_at')
    .eq('match_id', params.matchId)
    .maybeSingle()

  if (contestErr) {
    console.error('[fantasy/contest] contest query failed:', contestErr)
    return <div className="space-y-6">{header}<DataError what="this contest" /></div>
  }

  if (!contest) {
    return (
      <div className="space-y-6">
        {header}
        <p className="rounded-xl border border-dashed px-5 py-16 text-center text-sm text-muted-foreground">
          No contest for this match yet.
        </p>
      </div>
    )
  }

  const locked = contest.status !== 'open' || new Date(contest.locks_at) <= new Date()

  if (locked) {
    return (
      <div className="space-y-6">
        {header}
        <ContestLeaderboard contestId={contest.id} />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="space-y-6">
        {header}
        <div className="max-w-sm space-y-3 rounded-xl border bg-card p-5 shadow-card">
          <p className="text-sm text-muted-foreground">Log in to pick your XI.</p>
          <Link href="/login" className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            Log in
          </Link>
        </div>
      </div>
    )
  }

  const squad = await resolveSquad(admin, params.matchId)
  if (!squad.ok) {
    return (
      <div className="space-y-6">
        {header}
        <p className="text-sm text-destructive">{squad.error}</p>
      </div>
    )
  }

  const { data: profile } = await admin
    .from('profiles').select('wallet_balance').eq('id', user.id).single()

  const { data: entry, error: entryErr } = await admin
    .from('contest_entries')
    .select('id, captain_id, vice_captain_id, entry_players(player_id)')
    .eq('contest_id', contest.id)
    .eq('user_id', user.id)
    .maybeSingle()

  // The most damaging one to swallow: a failed lookup would render an empty
  // builder to someone who has already entered, as though their XI were gone.
  // Re-submitting would not double-charge, but it would silently replace a
  // lineup they had already settled on.
  if (entryErr) {
    console.error('[fantasy/contest] entry query failed:', entryErr)
    return <div className="space-y-6">{header}<DataError what="your entry" /></div>
  }

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <span className="tabular-nums">Locks {format(new Date(contest.locks_at), 'd MMM, h:mm a')}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{formatCredits(Number(contest.prize_pool))} prize pool</span>
        {match.venue && <><span aria-hidden="true">·</span><span>{match.venue}</span></>}
      </div>

      <TeamBuilder
        contestId={contest.id}
        entryFee={Number(contest.entry_fee)}
        sport={squad.payload.sport}
        teams={squad.payload.teams}
        players={squad.payload.players}
        balance={profile ? Number(profile.wallet_balance) : null}
        existingEntry={entry ? {
          id: entry.id,
          player_ids: (entry.entry_players ?? []).map((p: { player_id: string }) => p.player_id),
          captain_id: entry.captain_id,
          vice_captain_id: entry.vice_captain_id,
        } : null}
      />
    </div>
  )
}
