import Link from 'next/link'
import { format } from 'date-fns'
import { SPORTS, type SportType } from '@/lib/sports'
import { impliedChance, poolTotal } from '@/lib/parimutuel'
import { formatCredits } from '@/lib/credits'
import { cn } from '@/lib/utils'
import SportIcon from '@/components/ui/SportIcon'
import { LiveDot } from '@/components/ui/live-dot'

export type CardOption = { id: string; label: string; total_amount_bet: number | string; seed_amount: number | string }
export type CardMarket = {
  id: string
  market_type: string
  status: string
  title?: string | null
  bet_options?: CardOption[] | null
}
export type CardScore = { score?: { a: string; b: string }; status?: string; result?: string | null } | null

export type CardMatch = {
  id: string
  sport: SportType
  team_a: string
  team_b: string
  status: string
  match_date?: string | null
  venue?: string | null
  markets?: CardMarket[] | null
}

/** The market a card leads with: the open match-winner market if there is one. */
function featuredMarket(markets: CardMarket[]): CardMarket | null {
  const withOptions = markets.filter(m => (m.bet_options?.length ?? 0) > 0)
  return (
    withOptions.find(m => m.market_type === 'winner' && m.status === 'open') ??
    withOptions.find(m => m.status === 'open') ??
    withOptions.find(m => m.market_type === 'winner') ??
    null
  )
}

export default function MatchCard({ match, score, showSport = true }: { match: CardMatch; score?: CardScore; showSport?: boolean }) {
  const markets = match.markets ?? []
  const openMarkets = markets.filter(m => m.status === 'open').length
  const featured = featuredMarket(markets)
  const options = featured?.bet_options ?? []
  const volume = markets.reduce((n, m) => n + poolTotal(m.bet_options ?? []), 0)
  const isLive = match.status === 'live'
  const finished = match.status === 'completed' || match.status === 'cancelled'

  return (
    <Link
      href={`/sports/${match.sport}/${match.id}`}
      className="group flex flex-col rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          {showSport && <SportIcon sport={match.sport} className="h-3.5 w-3.5 shrink-0" />}
          <span className="truncate">
            {showSport ? SPORTS[match.sport]?.label : match.venue ?? SPORTS[match.sport]?.label}
          </span>
        </span>
        {isLive ? (
          <span className="flex shrink-0 items-center gap-1.5 font-medium text-destructive">
            <LiveDot /> Live{score?.status ? ` · ${score.status}` : ''}
          </span>
        ) : match.match_date ? (
          <span className="shrink-0 tabular-nums">
            {finished ? cap(match.status) + ' · ' : ''}{format(new Date(match.match_date), 'd MMM, h:mm a')}
          </span>
        ) : null}
      </div>

      <h3 className="mt-2 text-[15px] font-semibold leading-snug text-foreground group-hover:underline group-hover:underline-offset-2">
        {match.team_a} vs {match.team_b}
      </h3>

      {score?.score && (
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <span className="truncate">{match.team_a}</span>
          <span className="text-right font-semibold tabular-nums">{score.score.a || '–'}</span>
          <span className="truncate">{match.team_b}</span>
          <span className="text-right font-semibold tabular-nums">{score.score.b || '–'}</span>
          {score.result && <span className="col-span-2 mt-1 text-xs text-muted-foreground">{score.result}</span>}
        </div>
      )}

      {score?.score && options.length > 0 && (
        <p className="mt-2 truncate text-xs text-muted-foreground tabular-nums">
          {options.slice(0, 3).map(o => `${o.label} ${impliedChance(options, o.id)}%`).join(' · ')}
        </p>
      )}

      {!score?.score && options.length > 0 && (
        <ul className="mt-3 space-y-2">
          {options.slice(0, 3).map(o => {
            const chance = impliedChance(options, o.id)
            const empty = poolTotal(options) <= 0
            return (
              <li key={o.id} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                <span className="w-10 text-right font-semibold tabular-nums">{empty ? '—' : `${chance}%`}</span>
                <span
                  className={cn(
                    'w-14 rounded-md py-1 text-center text-xs font-medium',
                    featured?.status === 'open' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                  )}
                >
                  {featured?.status === 'open' ? 'Back' : 'Closed'}
                </span>
              </li>
            )
          })}
          {options.length > 3 && (
            <li className="text-xs text-muted-foreground">+{options.length - 3} more outcomes</li>
          )}
        </ul>
      )}

      <div className="mt-auto flex items-center justify-between pt-4 text-xs text-muted-foreground">
        <span className="tabular-nums">{volume > 0 ? `${formatCredits(volume)} pool` : 'No predictions yet'}</span>
        <span>
          {openMarkets > 0 ? `${openMarkets} market${openMarkets > 1 ? 's' : ''} open` : finished ? 'Closed' : 'No open markets'}
        </span>
      </div>
    </Link>
  )
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
