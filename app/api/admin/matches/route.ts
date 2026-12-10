import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase-server'

const MatchSchema = z.object({
  team_a: z.string().min(1),
  team_b: z.string().min(1),
  match_date: z.string(),
  venue: z.string().optional(),
  sport: z.enum(['cricket', 'football', 'table_tennis', 'volleyball', 'pool', 'basketball']),
})

async function verifyAdmin() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()
  return profile?.role === 'admin' ? user : null
}

export async function GET() {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('matches')
    .select('*, markets(id, market_type, title, status, result, bet_options(id, label, total_amount_bet, bets(id, user_id, amount, status, placed_at, profiles(display_name))))')
    .order('match_date', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json()
  const parsed = MatchSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 })

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('matches')
    .insert(parsed.data)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const matchId = searchParams.get('id')
  if (!matchId) return NextResponse.json({ error: 'Missing match id' }, { status: 400 })

  const admin = createAdminClient()

  const { data: pendingBets, error: pendingErr } = await admin
    .from('bets')
    .select('id, user_id, amount, market_id, markets!inner(match_id)')
    .eq('markets.match_id', matchId)
    .eq('status', 'pending')

  // Deleting without knowing which stakes to return would keep players' money.
  if (pendingErr) return NextResponse.json({ error: pendingErr.message }, { status: 500 })

  // Refund through void_bet: it locks the bet and its market, refuses a bet
  // that is no longer pending, and logs a 'refund' (not a 'topup'). Two admins
  // deleting at once can no longer both refund the same stake.
  for (const bet of pendingBets ?? []) {
    const { error: voidErr } = await admin.rpc('void_bet', {
      p_bet_id: bet.id,
      p_description: 'Refund: match deleted by admin',
    })
    if (voidErr && !/Only pending bets/.test(voidErr.message)) {
      return NextResponse.json({ error: `Refund failed, so the match was not deleted: ${voidErr.message}` }, { status: 500 })
    }
  }

  const { error } = await admin.from('matches').delete().eq('id', matchId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true, refunded: pendingBets?.length ?? 0 })
}
