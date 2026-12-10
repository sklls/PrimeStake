'use client'

import { useState, useEffect } from 'react'
import { projectedOdds, projectedReturn, formatOdds } from '@/lib/parimutuel'
import { formatCredits } from '@/lib/credits'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type BetOption = {
  id: string
  label: string
  total_amount_bet: number
  seed_amount: number
}

type Market = {
  id: string
  house_edge_pct: number
  bet_options: BetOption[]
}

export default function BetSlip({
  market,
  selectedOption,
  userBalance,
  marketCreatedAt,
  onClose,
  onSuccess,
}: {
  market: Market
  selectedOption: BetOption
  userBalance: number | null
  marketCreatedAt?: string
  onClose: () => void
  onSuccess: () => void
}) {
  const [amount, setAmount] = useState('')
  const [previewOdds, setPreviewOdds] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  const isEarlyBird = marketCreatedAt
    ? new Date() < new Date(new Date(marketCreatedAt).getTime() + 30 * 60 * 1000)
    : false

  useEffect(() => {
    const num = parseFloat(amount)
    if (!isNaN(num) && num > 0) {
      setPreviewOdds(projectedOdds(market.bet_options, selectedOption.id, market.house_edge_pct, num))
    } else {
      setPreviewOdds(null)
    }
  }, [amount, market.bet_options, selectedOption.id, market.house_edge_pct])

  async function handlePlaceBet() {
    const num = parseFloat(amount)
    if (isNaN(num) || num <= 0) return setError('Enter a valid amount')
    if (userBalance !== null && num > userBalance) return setError('Insufficient balance')

    setError('')
    setLoading(true)

    const res = await fetch('/api/bets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        market_id: market.id,
        bet_option_id: selectedOption.id,
        amount: num,
      }),
    })

    const data = await res.json()
    setLoading(false)

    if (!res.ok) {
      setError(data.error ?? 'Failed to place bet')
    } else {
      setConfirmed(true)
      setTimeout(() => {
        onSuccess()
        window.location.reload()
      }, 1500)
    }
  }

  if (confirmed) {
    return (
      <div className="flex items-center gap-2 py-2 text-sm font-medium text-primary">
        <Check className="h-4 w-4" /> Prediction placed on {selectedOption.label}
      </div>
    )
  }

  const quickAmounts = [50, 100, 200, 500]
  const stake = parseFloat(amount)
  const hasStake = !isNaN(stake) && stake > 0

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <p className="text-muted-foreground">
          Backing <span className="font-medium text-foreground">{selectedOption.label}</span>
        </p>
        {userBalance !== null && (
          <p className="text-xs text-muted-foreground tabular-nums">Balance {formatCredits(userBalance)}</p>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Input
            type="number"
            min="1"
            inputMode="numeric"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="pr-10 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            autoFocus
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">CR</span>
        </div>
        <div className="flex gap-1.5">
          {quickAmounts.map((q) => (
            <Button
              key={q}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAmount(String(q))}
              className="h-10 flex-1 tabular-nums sm:flex-none"
            >
              {q}
            </Button>
          ))}
        </div>
      </div>

      {isEarlyBird && (
        <p className="text-xs text-warning">
          Early bird: predictions in the first 30 minutes count up to 1.1× when the pool is shared out.
        </p>
      )}

      {previewOdds !== null && hasStake && (
        <dl className="space-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Projected odds</dt>
            <dd className="font-medium tabular-nums">{formatOdds(previewOdds)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Stake</dt>
            <dd className="tabular-nums">{formatCredits(stake)}</dd>
          </div>
          <div className="flex justify-between border-t pt-1.5 font-semibold">
            <dt>To win</dt>
            <dd className="text-primary tabular-nums">~{formatCredits(projectedReturn(stake, previewOdds))}</dd>
          </div>
          <p className="pt-0.5 text-xs leading-snug text-muted-foreground">
            Winners share the pool, so this moves until the market closes.
          </p>
        </dl>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-2">
        <Button variant="ghost" onClick={onClose} className="flex-1 sm:flex-none">
          Cancel
        </Button>
        <Button
          onClick={handlePlaceBet}
          disabled={loading || !hasStake}
          className="flex-1"
        >
          {loading ? 'Placing…' : hasStake ? `Place ${formatCredits(stake)}` : 'Place prediction'}
        </Button>
      </div>
    </div>
  )
}
