import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { isNsrUserRole, normalizeEmail, toNsrUser } from '@/lib/users'

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Request failed'
}

/** Create or update a roster user; optional star_balance set with ledger. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const email = normalizeEmail(String(body.email || ''))
    const name = body.name != null ? String(body.name).trim() || null : null
    const active = body.active !== false
    const starBalance =
      body.star_balance != null && body.star_balance !== ''
        ? Math.max(0, Math.floor(Number(body.star_balance)))
        : null
    const note = body.note ? String(body.note) : null
    const role = isNsrUserRole(body.role) ? body.role : null

    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email required' }, { status: 400 })
    }

    const { data: existing, error: findErr } = await supabase
      .from('nsr_users')
      .select('*')
      .eq('email', email)
      .maybeSingle()
    if (findErr) throw findErr

    if (!existing) {
      const initial = starBalance ?? 0
      const { data: created, error } = await supabase
        .from('nsr_users')
        .insert({
          email,
          name,
          star_balance: initial,
          role: role || 'employee',
          active,
        })
        .select()
        .single()
      if (error) throw error

      if (initial > 0) {
        await supabase.from('nsr_star_ledger').insert({
          user_id: created.id,
          delta: initial,
          reason: 'admin_adjust',
          note: note || 'Initial balance',
        })
      }

      return NextResponse.json({ user: toNsrUser(created as Record<string, unknown>) })
    }

    const user = toNsrUser(existing as Record<string, unknown>)
    const updates: Record<string, unknown> = {
      name: name !== null ? name : user.name,
      active,
      updated_at: new Date().toISOString(),
    }
    if (role) updates.role = role

    let delta = 0
    if (starBalance != null && starBalance !== user.star_balance) {
      delta = starBalance - user.star_balance
      updates.star_balance = starBalance
    }

    const { data: updated, error: updErr } = await supabase
      .from('nsr_users')
      .update(updates)
      .eq('id', user.id)
      .select()
      .single()
    if (updErr) throw updErr

    if (delta !== 0) {
      await supabase.from('nsr_star_ledger').insert({
        user_id: user.id,
        delta,
        reason: 'admin_adjust',
        note: note || 'Admin balance update',
      })
    }

    return NextResponse.json({ user: toNsrUser(updated as Record<string, unknown>) })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}

/** Soft-deactivate or hard-delete a user. */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    const hard = searchParams.get('hard') === '1'
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

    if (hard) {
      const { error } = await supabase.from('nsr_users').delete().eq('id', id)
      if (error) throw error
    } else {
      const { error } = await supabase
        .from('nsr_users')
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
    }
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}
