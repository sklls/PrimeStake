import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase-server'
import { MarketSchema } from '@/lib/markets'

// Creation rules live in lib/markets.ts so a test can hold them to the admin form.

const UpdateMarketSchema = z.object({
  market_id: z.string().uuid(),
  status: z.enum(['open', 'closed']).optional(),
  title: z.string().min(1).max(80).optional(),
})

async function verifyAdmin() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()
  return profile?.role === 'admin' ? user : null
}

export async function POST(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const parsed = MarketSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 })

  const { match_id, market_type, title, house_edge_pct, seed_amount, options } = parsed.data
  if (market_type === 'custom' && !title?.trim()) {
    return NextResponse.json({ error: 'Title is required for custom markets' }, { status: 400 })
  }
  const admin = createAdminClient()

  const seed = seed_amount ?? 1000

  // Create market
  const { data: market, error: marketErr } = await admin
    .from('markets')
    .insert({
      match_id,
      market_type,
      title: title?.trim() ?? null,
      house_edge_pct: house_edge_pct ?? 5,
      seed_amount: seed,
    })
    .select()
    .single()

  if (marketErr) return NextResponse.json({ error: marketErr.message }, { status: 500 })

  // Split the house seed equally across the options. Seeding each option rather
  // than the pool as a whole is what keeps opening prices sane — an unseeded
  // option makes the first bet on it show absurd odds.
  const perOption = Math.round((seed / options.length) * 100) / 100
  const optionRows = options.map((label) => ({
    market_id: market.id,
    label,
    seed_amount: perOption,
  }))
  const { error: optErr } = await admin.from('bet_options').insert(optionRows)
  if (optErr) return NextResponse.json({ error: optErr.message }, { status: 500 })

  return NextResponse.json({ success: true, market_id: market.id })
}

export async function PATCH(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const parsed = UpdateMarketSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const { market_id, status, title } = parsed.data
  const admin = createAdminClient()

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (status !== undefined) updates.status = status
  if (title !== undefined) updates.title = title.trim()

  const { error } = await admin
    .from('markets')
    .update(updates)
    .eq('id', market_id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}

// DELETE /api/admin/markets?id=<market_id>
// Voids all pending bets (refunds users), then deletes the market + its bet_options + bets
export async function DELETE(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const marketId = searchParams.get('id')
  if (!marketId) return NextResponse.json({ error: 'Missing market id' }, { status: 400 })

  const admin = createAdminClient()

  // Refund all pending bets for this market
  const { data: pendingBets, error: pendingErr } = await admin
    .from('bets')
    .select('id, user_id, amount')
    .eq('market_id', marketId)
    .eq('status', 'pending')

  // Deleting without knowing which stakes to return would keep players' money.
  if (pendingErr) return NextResponse.json({ error: pendingErr.message }, { status: 500 })

  // Refund through void_bet: it locks the bet and its market, refuses a bet
  // that is no longer pending, and logs a 'refund' (not a 'topup'). Two admins
  // deleting at once can no longer both refund the same stake.
  for (const bet of pendingBets ?? []) {
    const { error: voidErr } = await admin.rpc('void_bet', {
      p_bet_id: bet.id,
      p_description: 'Refund: market deleted by admin',
    })
    if (voidErr && !/Only pending bets/.test(voidErr.message)) {
      return NextResponse.json({ error: `Refund failed, so the market was not deleted: ${voidErr.message}` }, { status: 500 })
    }
  }

  // Delete market (cascades to bet_options; bets have market_id FK but no cascade — void already)
  const { error } = await admin.from('markets').delete().eq('id', marketId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true, refunded: pendingBets?.length ?? 0 })
}
