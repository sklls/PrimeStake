'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import BetSlip from './BetSlip'
import { projectedOdds, formatOdds, impliedChance, poolTotal } from '@/lib/parimutuel'
import { formatCredits } from '@/lib/credits'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type BetOption = {
  id: string
  label: string
  total_amount_bet: number
  seed_amount: number
}

type Market = {
  id: string
  market_type: string
  title: string | null
  status: string
  house_edge_pct: number
  result: string | null
  created_at: string
  bet_options: BetOption[]
}

type Bettor = { name: string; early: boolean }

const MARKET_LABELS: Record<string, string> = {
  winner: 'Match Winner',
  top_scorer: 'Top Scorer',
  over_under: 'Over / Under',
  live: 'Live Market',
}

function getMarketLabel(market: Market): string {
  if (market.title) return market.title
  return MARKET_LABELS[market.market_type] ?? market.market_type
}

export default function MarketsSection({
  initialMarkets,
  matchId,
  userBalance,
}: {
  initialMarkets: Market[]
  matchId: string
  userBalance: number | null
}) {
  const [markets, setMarkets] = useState<Market[]>(initialMarkets)
  const [selectedOption, setSelectedOption] = useState<{ marketId: string; option: BetOption } | null>(null)
  const [expandedMarkets, setExpandedMarkets] = useState<Set<string>>(
    () => new Set(initialMarkets.filter(m => m.status === 'open').map(m => m.id))
  )
  const [bettors, setBettors] = useState<Record<string, Record<string, Bettor[]>>>({})
  const supabase = createClient()

  function fetchBettors(marketId: string) {
    fetch(`/api/markets/${marketId}/bettors`)
      .then(r => r.json())
      .then(data => setBettors(prev => ({ ...prev, [marketId]: data.bettors ?? {} })))
      .catch(() => {})
  }

  function toggleExpand(marketId: string) {
    setExpandedMarkets(prev => {
      const next = new Set(prev)
      if (next.has(marketId)) {
        next.delete(marketId)
      } else {
        next.add(marketId)
        if (!bettors[marketId]) fetchBettors(marketId)
      }
      return next
    })
  }

  // Open markets start expanded, so load who is backing what straight away.
  useEffect(() => {
    initialMarkets.filter(m => m.status === 'open').forEach(m => fetchBettors(m.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const channel = supabase
      .channel(`markets-${matchId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'bet_options' },
        (payload) => {
          const updated = payload.new as BetOption
          setMarkets((prev) =>
            prev.map((market) => ({
              ...market,
              bet_options: market.bet_options.map((o) =>
                o.id === updated.id
                  ? { ...o, total_amount_bet: updated.total_amount_bet, seed_amount: o.seed_amount }
                  : o
              ),
            }))
          )
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'markets' },
        (payload) => {
          const updated = payload.new as Partial<Market>
          setMarkets((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
          )
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [matchId])

  return (
    <div className="space-y-4">
      {markets.map((market) => {
        const isExpanded = expandedMarkets.has(market.id)
        const marketBettors = bettors[market.id] ?? {}
        const isOpen = market.status === 'open'
        const volume = poolTotal(market.bet_options)

        return (
        <Card key={market.id} className="overflow-hidden">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-muted/40"
            onClick={() => toggleExpand(market.id)}
            aria-expanded={isExpanded}
          >
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-foreground">{getMarketLabel(market)}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatCredits(volume)} pool · {market.bet_options.length} outcomes
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge variant={isOpen ? 'success' : market.status === 'settled' ? 'secondary' : 'warning'}>
                {isOpen ? 'Open' : market.status === 'settled' ? `Settled: ${market.result}` : 'Closed'}
              </Badge>
              <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', isExpanded && 'rotate-180')} />
            </div>
          </button>

          {isExpanded && (
            <div className="border-t">
              <div className="hidden grid-cols-[1fr_7rem_9rem] gap-4 px-5 py-2 text-xs text-muted-foreground sm:grid">
                <span>Outcome</span>
                <span className="text-right">Chance</span>
                <span />
              </div>
              <ul className="divide-y">
                {market.bet_options.map((option) => {
                  const odds = projectedOdds(market.bet_options, option.id, market.house_edge_pct)
                  const chance = impliedChance(market.bet_options, option.id)
                  const isSelected = selectedOption?.option.id === option.id
                  const isWinner = market.status === 'settled' && market.result === option.label
                  const optionBettors = marketBettors[option.id] ?? []

                  return (
                    <li key={option.id} className={cn(isSelected && 'bg-muted/50')}>
                      <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-3 sm:grid-cols-[1fr_7rem_9rem]">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate text-sm font-medium text-foreground">
                            {option.label}
                            {isWinner && <Badge variant="success">Won</Badge>}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {formatCredits(Number(option.total_amount_bet))} backed
                            {optionBettors.length > 0 && (
                              <span>
                                {' · '}
                                {optionBettors.slice(0, 3).map((b, i) => (
                                  <span key={i} className={b.early ? 'text-warning' : undefined} title={b.early ? 'Early bird' : undefined}>
                                    {i > 0 ? ', ' : ''}{b.name.split(' ')[0]}
                                  </span>
                                ))}
                                {optionBettors.length > 3 && ` +${optionBettors.length - 3}`}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center justify-end gap-3 sm:justify-end">
                          <div className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-muted sm:block">
                            <div className="h-full rounded-full bg-foreground/70" style={{ width: `${chance}%` }} />
                          </div>
                          <span className="w-12 text-right text-lg font-semibold tabular-nums text-foreground">
                            {volume > 0 ? `${chance}%` : '—'}
                          </span>
                        </div>

                        <Button
                          variant={isSelected ? 'default' : 'yes'}
                          size="sm"
                          disabled={!isOpen}
                          onClick={() => setSelectedOption(isSelected ? null : { marketId: market.id, option })}
                          className="col-span-2 h-9 justify-between tabular-nums sm:col-span-1"
                        >
                          <span>Back</span>
                          <span className="font-semibold">{formatOdds(odds)}</span>
                        </Button>
                      </div>

                      {isSelected && (
                        <div className="border-t bg-background px-5 py-4">
                          <BetSlip
                            market={market}
                            selectedOption={option}
                            userBalance={userBalance}
                            marketCreatedAt={market.created_at}
                            onClose={() => setSelectedOption(null)}
                            onSuccess={() => {
                              setSelectedOption(null)
                              fetchBettors(market.id)
                            }}
                          />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </Card>
        )
      })}

      {markets.length === 0 && (
        <Card className="px-5 py-10 text-center text-sm text-muted-foreground">
          No markets for this match yet.
        </Card>
      )}
    </div>
  )
}
