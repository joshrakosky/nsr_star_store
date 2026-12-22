import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { isNsrUserRole, toNsrUser } from '@/lib/users'

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Request failed'
}

/**
 * Update stars, role, and/or active status for the checked roster users.
 * Omitted fields stay unchanged. Star changes write a ledger row per user.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const ids = Array.isArray(body.ids) ? body.ids.map((id: unknown) => String(id)).filter(Boolean) : []
    if (ids.length < 2) {
      return NextResponse.json({ error: 'Select at least 2 users.' }, { status: 400 })
    }

    const starBalance =
      body.star_balance != null && body.star_balance !== ''
        ? Math.max(0, Math.floor(Number(body.star_balance)))
        : null
    if (starBalance != null && !Number.isFinite(starBalance)) {
      return NextResponse.json({ error: 'Stars must be a whole number.' }, { status: 400 })
    }

    const role = isNsrUserRole(body.role) ? body.role : null
    const active = typeof body.active === 'boolean' ? body.active : null
    if (starBalance == null && role == null && active == null) {
      return NextResponse.json({ error: 'Choose stars, a role, or active status to update.' }, { status: 400 })
    }

    const { data: rows, error: findErr } = await supabase.from('nsr_users').select('*').in('id', ids)
    if (findErr) throw findErr
    const users = (rows || []).map((row) => toNsrUser(row as Record<string, unknown>))
    if (users.length < 2) {
      return NextResponse.json({ error: 'Select at least 2 users.' }, { status: 400 })
    }

    let updated = 0
    for (const user of users) {
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
      let delta = 0
      if (starBalance != null && starBalance !== user.star_balance) {
        delta = starBalance - user.star_balance
        updates.star_balance = starBalance
      }
      if (role && role !== user.role) updates.role = role
      if (active != null && active !== user.active) updates.active = active

      if (Object.keys(updates).length === 1) {
        updated += 1
        continue
      }

      const { error: updErr } = await supabase.from('nsr_users').update(updates).eq('id', user.id)
      if (updErr) throw updErr

      if (delta !== 0) {
        await supabase.from('nsr_star_ledger').insert({
          user_id: user.id,
          delta,
          reason: 'admin_adjust',
          note: 'Bulk user edit',
        })
      }
      updated += 1
    }

    return NextResponse.json({ success: true, users_updated: updated })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}
