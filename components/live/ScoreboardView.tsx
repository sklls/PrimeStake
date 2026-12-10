'use client'

import { useEffect, useState } from 'react'
import type { Scoreboard, Side, Teams } from '@/lib/scoring/types'
import type { CricketDetail } from '@/lib/scoring/cricket'
import type { FootballDetail } from '@/lib/scoring/football'
import { clockSeconds } from '@/lib/scoring/football'
import { headline } from '@/lib/scoring/headline'
import type { SetsDetail } from '@/lib/scoring/sets'
import type { BasketballDetail } from '@/lib/scoring/basketball'
import type { PoolDetail } from '@/lib/scoring/pool'
import { Badge } from '@/components/ui/badge'
import { LiveDot } from '@/components/ui/live-dot'

/** Re-render once a second while something on screen is ticking. */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

const FEED_STYLE: Record<string, string> = {
  goal: 'text-primary', boundary: 'text-primary', wicket: 'text-destructive',
  red: 'text-destructive', yellow: 'text-warning', set: 'text-primary', frame: 'text-foreground',
  period: 'text-muted-foreground', info: 'text-muted-foreground', miss: 'text-muted-foreground',
}

export default function ScoreboardView({
  board, teams, showFeed = true, feedLimit = 30,
}: {
  board: Scoreboard
  teams: Teams
  showFeed?: boolean
  feedLimit?: number
}) {
  const ticking = Boolean(board.clock?.running) && board.phase === 'live'
  const now = useNow(ticking)
  const finished = board.phase === 'finished'
  const highlight: Side | null =
    board.sport === 'cricket' ? ((board.detail as unknown as CricketDetail).batting ?? null) : null
  const { big, small } = headline(board)

  return (
    <div className="bg-card border border-border rounded-xl shadow-card overflow-hidden shadow-card">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
        {finished ? (
          <Badge variant="secondary">Final</Badge>
        ) : (
          <Badge variant="live"><LiveDot className="h-1.5 w-1.5" /> Live</Badge>
        )}
        <span className="text-xs text-muted-foreground">{board.status}</span>
        {board.clock ? (
          <span className="text-sm font-mono font-semibold text-foreground" suppressHydrationWarning>
            {mmss(clockSeconds(board.clock, now))}
            {board.sport === 'football' && (board.detail as unknown as FootballDetail).added
              ? <span className="text-warning"> +{(board.detail as unknown as FootballDetail).added}</span>
              : null}
            {!board.clock.running && !finished && <span className="text-muted-foreground text-xs"> ⏸</span>}
          </span>
        ) : <span className="w-10" />}
      </div>

      <div className="grid grid-cols-2 divide-x divide-border">
        {(['a', 'b'] as Side[]).map(side => (
          <div key={side} className={`px-4 py-4 text-center ${highlight === side ? 'bg-muted/60' : ''}`}>
            <p className="text-sm font-medium text-muted-foreground truncate">
              {teams[side]}
              {highlight === side && <span className="ml-1 text-primary" title="Batting">●</span>}
            </p>
            <p className="text-4xl font-semibold tracking-tight text-foreground tabular-nums leading-tight mt-1">
              {big[side] || '–'}
            </p>
            {small[side] && <p className="text-xs text-muted-foreground mt-0.5">{small[side]}</p>}
          </div>
        ))}
      </div>

      <SportDetail board={board} teams={teams} />

      {board.result && (
        <p className="px-4 py-2 text-center text-sm font-semibold text-primary border-t border-border">{board.result}</p>
      )}

      {showFeed && board.feed.length > 0 && (
        <ul className="border-t border-border max-h-80 overflow-y-auto divide-y divide-border/50">
          {board.feed.slice(0, feedLimit).map((line, i) => (
            <li key={`${line.seq}-${i}`} className="px-4 py-2 flex gap-3 text-sm">
              <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums pt-0.5">{line.tag ?? ''}</span>
              <span className={`flex-1 ${FEED_STYLE[line.kind] ?? 'text-foreground'}`}>{line.text}</span>
              <span className="text-xs text-muted-foreground/80 shrink-0 pt-0.5" suppressHydrationWarning>
                {new Date(line.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SportDetail({ board, teams }: { board: Scoreboard; teams: Teams }) {
  const box = 'px-4 py-3 border-t border-border text-sm'

  if (board.sport === 'cricket') {
    const d = board.detail as unknown as CricketDetail
    if (!d.innings) return null
    const bat = (id: string | undefined) => (id ? board.players[id] : undefined)
    const s = bat(d.striker?.id)
    const n = bat(d.non_striker?.id)
    const b = d.bowler ? board.players[d.bowler.id] : undefined
    const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`
    return (
      <div className={`${box} space-y-2`}>
        {d.open && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="space-y-0.5">
              {[s, n].map((p, i) => p && (
                <p key={p.id} className="text-foreground">
                  {p.name}{i === 0 && <span className="text-primary">*</span>}{' '}
                  <span className="text-muted-foreground">{p.stats.runs ?? 0} ({p.stats.balls ?? 0})</span>
                </p>
              ))}
            </div>
            {b && (
              <p className="text-right text-foreground">
                {b.name}{' '}
                <span className="text-muted-foreground">
                  {overs(b.stats.bowl_balls ?? 0)}-{b.stats.bowl_runs ?? 0}-{b.stats.wickets ?? 0}
                </span>
              </p>
            )}
          </div>
        )}
        {d.this_over.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {d.this_over.map((x, i) => (
              <span key={i} className={`min-w-7 px-1.5 h-7 rounded-full grid place-items-center text-xs font-semibold ${
                x === 'W' ? 'bg-destructive text-white' : x === '4' || x === '6' ? 'bg-primary text-white' : 'bg-muted text-foreground'
              }`}>{x}</span>
            ))}
          </div>
        )}
        {d.need && (
          <p className="text-xs text-warning">
            {teams[d.batting as Side]} need {d.need.runs} from {d.need.balls} ball{d.need.balls === 1 ? '' : 's'}
          </p>
        )}
        {!d.open && d.target !== null && !board.complete && (
          <p className="text-xs text-warning">Target {d.target}</p>
        )}
      </div>
    )
  }

  if (board.sport === 'football') {
    const d = board.detail as unknown as FootballDetail
    if (!d.shootout) return null
    return (
      <p className={`${box} text-center text-warning`}>
        Penalties {d.shootout.a}-{d.shootout.b} ({d.shootout.kicks_a} and {d.shootout.kicks_b} taken)
      </p>
    )
  }

  if (board.sport === 'volleyball' || board.sport === 'table_tennis') {
    const d = board.detail as unknown as SetsDetail
    if (!d.sets.length) return <p className={`${box} text-center text-xs text-muted-foreground`}>First to {d.sets_to_win} set{d.sets_to_win === 1 ? '' : 's'} · set to {d.target}</p>
    return (
      <div className={`${box} flex flex-wrap justify-center gap-2`}>
        {d.sets.map((set, i) => (
          <span key={i} className="px-2 py-1 rounded bg-muted text-xs text-foreground tabular-nums">
            <span className="text-muted-foreground">S{i + 1}</span> {set.a}-{set.b}
          </span>
        ))}
      </div>
    )
  }

  if (board.sport === 'basketball') {
    const d = board.detail as unknown as BasketballDetail
    return (
      <div className={`${box} flex items-center justify-between gap-2 text-xs`}>
        <div className="flex flex-wrap gap-1">
          {d.by_period.map((p, i) => (
            <span key={i} className="px-2 py-1 rounded bg-muted text-foreground tabular-nums">
              <span className="text-muted-foreground">{i < d.periods ? (d.periods === 2 ? `H${i + 1}` : `Q${i + 1}`) : `OT${i + 1 - d.periods}`}</span> {p.a}-{p.b}
            </span>
          ))}
        </div>
        <span className="text-muted-foreground shrink-0">Fouls {d.team_fouls.a}-{d.team_fouls.b}</span>
      </div>
    )
  }

  if (board.sport === 'pool') {
    const d = board.detail as unknown as PoolDetail
    return <p className={`${box} text-center text-xs text-muted-foreground`}>Race to {d.race_to}</p>
  }
  return null
}
