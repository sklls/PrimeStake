import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase-server'

const PatchSchema = z.object({
  id: z.string().uuid(),
  // Only between player and referee. Admin is never granted or removed here.
  role: z.enum(['user', 'umpire']).optional(),
  // Approved players receive the weekly stipend; new sign-ups start unapproved.
  approved: z.boolean().optional(),
}).refine(b => b.role !== undefined || b.approved !== undefined, { message: 'Nothing to change' })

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

  // Fetch all auth users (source of truth — includes users whose profile trigger may have failed)
  const { data: authUsers, error: authError } = await admin.auth.admin.listUsers()
  if (authError) return NextResponse.json({ error: authError.message }, { status: 500 })

  // Fetch existing profiles
  const { data: profiles, error: profileError } = await admin
    .from('profiles')
    .select('id, display_name, wallet_balance, role, approved')
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 })

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))

  // For any auth user missing a profile row, create it now
  const missing = (authUsers?.users ?? []).filter((u) => !profileMap.has(u.id))
  for (const u of missing) {
    const display_name =
      u.user_metadata?.full_name ||
      u.user_metadata?.name ||
      u.email?.split('@')[0] ||
      'User'
    const { data: newProfile } = await admin
      .from('profiles')
      .insert({ id: u.id, display_name, role: 'user', wallet_balance: 0 })
      .select('id, display_name, wallet_balance, role, approved')
      .single()
    if (newProfile) profileMap.set(newProfile.id, newProfile)
  }

  const result = Array.from(profileMap.values()).sort((a, b) =>
    a.display_name.localeCompare(b.display_name)
  )

  return NextResponse.json(result)
}

// PATCH /api/admin/users  { id, role?: 'user' | 'umpire', approved?: boolean }
// Make an account a referee or a player again, and approve or unapprove it
// for the weekly stipend.
export async function PATCH(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const parsed = PatchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { id, role, approved } = parsed.data

  const admin = createAdminClient()
  const { data: target } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  if (target.role === 'admin') {
    return NextResponse.json({ error: 'Admin accounts cannot be changed here' }, { status: 400 })
  }

  const updates: { role?: string; approved?: boolean } = {}
  if (role !== undefined) updates.role = role
  if (approved !== undefined) updates.approved = approved

  const { error } = await admin.from('profiles').update(updates).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, ...updates })
}

// DELETE /api/admin/users?id=<user_id>  — resets wallet to 0
export async function DELETE(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('id')
  if (!userId) return NextResponse.json({ error: 'Missing user id' }, { status: 400 })

  const admin = createAdminClient()
  const { error } = await admin.rpc('reset_wallet', {
    p_user_id: userId,
    p_description: 'Wallet reset by admin',
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
