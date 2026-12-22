import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { fetchAllRows } from '@/lib/fetch-all-rows'
import { toNsrUser } from '@/lib/users'

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Request failed'
}

/** Add the same star amount to every active roster user, with a ledger row each. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const amount = Math.floor(Number(body.amount))
    const note = body.note ? String(body.note).trim() : 'Bulk star add'

    if (!Number.isInteger(amount) || amount < 1) {
      return NextResponse.json({ error: 'Enter a whole number of stars to add (1 or more).' }, { status: 400 })
    }

    const rows = await fetchAllRows<Record<string, unknown>>((from, to) =>
      supabase.from('nsr_users').select('*').eq('active', true).range(from, to)
    )
    const users = rows.map(toNsrUser)

    let updated = 0
    for (const user of users) {
      const nextBalance = user.star_balance + amount
      const { error: updErr } = await supabase
        .from('nsr_users')
        .update({ star_balance: nextBalance, updated_at: new Date().toISOString() })
        .eq('id', user.id)
      if (updErr) throw updErr

      await supabase.from('nsr_star_ledger').insert({
        user_id: user.id,
        delta: amount,
        reason: 'admin_adjust',
        note,
      })
      updated += 1
    }

    return NextResponse.json({
      success: true,
      amount,
      users_updated: updated,
    })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}
