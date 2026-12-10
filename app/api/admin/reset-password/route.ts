import { NextResponse } from 'next/server'
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase-server'
import { generateTempPassword } from '@/lib/password'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function verifyAdmin() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()
  return profile?.role === 'admin' ? user : null
}

// POST /api/admin/reset-password  { user_id }
// Sets a fresh temporary password and returns it exactly once, for an admin to
// pass on when the player cannot receive the reset email. The password is never
// logged and never stored anywhere in readable form — Supabase keeps only its
// hash, and this response is the single copy.
export async function POST(request: Request) {
  const admin_user = await verifyAdmin()
  if (!admin_user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => null)
  const userId = body?.user_id
  if (typeof userId !== 'string' || !UUID.test(userId)) {
    return NextResponse.json({ error: 'Missing user_id' }, { status: 400 })
  }

  const admin = createAdminClient()

  // A temporary password is a way into the account. Handing one out for an
  // admin account would let any admin (or anyone holding one admin session)
  // take over every other admin, so admins reset their own through email.
  const { data: target } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle()
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  if (target.role === 'admin') {
    return NextResponse.json({ error: 'Admin passwords cannot be reset here. Use the forgot-password email.' }, { status: 403 })
  }
  const password = generateTempPassword()

  const { data, error } = await admin.auth.admin.updateUserById(userId, { password })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ password, email: data.user?.email ?? null })
}
