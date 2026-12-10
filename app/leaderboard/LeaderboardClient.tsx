'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { formatCredits, formatCreditsSigned } from '@/lib/credits'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Match = {
  id: string
  team_a: string
  team_b: string
  match_date: string
  status: string
}

type OverallPlayer = {
  id: string
  display_name: string
  total_winnings: number
  bets_won: number
  total_bets: number
  wallet_balance: number
}

type MatchPlayer = {
  display_name: string
  total_staked: number
  total_winnings: number
  net_pl: number
  total_bets: number
  bets_won: number
}

function Rank({ idx }: { idx: number }) {
  return (
    <span
      className={cn(
        'inline-grid h-6 min-w-6 place-items-center rounded-md px-1.5 text-xs font-semibold tabular-nums',
        idx < 3 ? 'bg-foreground text-background' : 'text-muted-foreground'
      )}
    >
      {idx + 1}
    </span>
  )
}

function WinLoss({ won, total }: { won: number; total: number }) {
  return (
    <span className="tabular-nums">
      <span className="text-primary">{won}</span>
      <span className="text-muted-foreground"> – </span>
      <span className="text-destructive">{total - won}</span>
    </span>
  )
}

export default function LeaderboardClient({
  matches: initialMatches,
  overall,
}: {
  matches: Match[]
  overall: OverallPlayer[]
}) {
  const [tab, setTab] = useState<'match' | 'overall'>('overall')
  const [liveMatches, setLiveMatches] = useState<Match[]>(initialMatches)
  const [selectedMatchId, setSelectedMatchId] = useState(initialMatches[0]?.id ?? '')
  const [matchPlayers, setMatchPlayers] = useState<MatchPlayer[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (tab !== 'match') return
    fetch('/api/matches')
      .then(r => r.json())
      .then((data: Match[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setLiveMatches(data)
          if (!data.find(m => m.id === selectedMatchId)) {
            setSelectedMatchId(data[0].id)
          }
        }
      })
      .catch(() => {})
  }, [tab])

  useEffect(() => {
    if (tab !== 'match' || !selectedMatchId) return
    setLoading(true)
    setMatchPlayers([])
    fetch(`/api/leaderboard/match?matchId=${selectedMatchId}`)
      .then(r => r.json())
      .then(data => { setMatchPlayers(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [tab, selectedMatchId])

  const selectedMatch = liveMatches.find(m => m.id === selectedMatchId)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leaderboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tab === 'overall' ? 'Ranked by total winnings across every match.' : 'Ranked by net profit on one match.'}
          </p>
        </div>
        <Tabs value={tab} onValueChange={v => setTab(v as 'match' | 'overall')}>
          <TabsList>
            <TabsTrigger value="overall">Overall</TabsTrigger>
            <TabsTrigger value="match">By match</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {tab === 'overall' && (
        <Card className="overflow-hidden">
          {overall.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No predictions placed yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 pl-5">Rank</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead className="text-right">Winnings</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Won – lost</TableHead>
                  <TableHead className="pr-5 text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overall.map((p, idx) => (
                  <TableRow key={p.id}>
                    <TableCell className="pl-5"><Rank idx={idx} /></TableCell>
                    <TableCell className="font-medium">{p.display_name}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatCredits(Number(p.total_winnings))}</TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      <WinLoss won={Number(p.bets_won)} total={Number(p.total_bets)} />
                    </TableCell>
                    <TableCell className="pr-5 text-right text-muted-foreground tabular-nums">{formatCredits(Number(p.wallet_balance))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {tab === 'match' && (
        <div className="space-y-3">
          <select
            value={selectedMatchId}
            onChange={e => setSelectedMatchId(e.target.value)}
            aria-label="Match"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:max-w-md"
          >
            {liveMatches.map(m => (
              <option key={m.id} value={m.id}>
                {m.team_a} vs {m.team_b} · {format(new Date(m.match_date), 'd MMM yyyy')}
                {m.status === 'live' ? ' · Live' : m.status === 'completed' ? ' · Final' : ''}
              </option>
            ))}
          </select>

          <Card className="overflow-hidden">
            <div className="border-b px-5 py-3.5">
              <h2 className="font-medium">
                {selectedMatch ? `${selectedMatch.team_a} vs ${selectedMatch.team_b}` : 'Match'}
              </h2>
            </div>

            {loading ? (
              <div className="space-y-2 p-5">
                {[0, 1, 2].map(i => <Skeleton key={i} className="h-8 w-full" />)}
              </div>
            ) : matchPlayers.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No predictions on this match yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-14 pl-5">Rank</TableHead>
                    <TableHead>Player</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Staked</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Winnings</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                    <TableHead className="pr-5 text-right">Won – lost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matchPlayers.map((p, idx) => (
                    <TableRow key={p.display_name}>
                      <TableCell className="pl-5"><Rank idx={idx} /></TableCell>
                      <TableCell className="font-medium">{p.display_name}</TableCell>
                      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">{formatCredits(Number(p.total_staked))}</TableCell>
                      <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatCredits(Number(p.total_winnings))}</TableCell>
                      <TableCell className={cn('text-right font-semibold tabular-nums', p.net_pl >= 0 ? 'text-primary' : 'text-destructive')}>
                        {formatCreditsSigned(Number(p.net_pl))}
                      </TableCell>
                      <TableCell className="pr-5 text-right"><WinLoss won={p.bets_won} total={p.total_bets} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
