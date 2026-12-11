import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

function msg(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  return 'Request failed'
}

const ALLOWED = new Set(['Pending', 'Fulfillment', 'Delivered', 'Cancelled'])

/** Update order status; cancelling refunds stars once. */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const orderId = String(body.orderId || '')
    const status = String(body.status || '')
    if (!orderId || !ALLOWED.has(status)) {
      return NextResponse.json({ error: 'orderId and valid status required' }, { status: 400 })
    }

    const { data: order, error: findErr } = await supabase
      .from('nsr_orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle()
    if (findErr) throw findErr
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    if (order.status === 'Cancelled' && status !== 'Cancelled') {
      return NextResponse.json({ error: 'Cancelled orders cannot be reopened' }, { status: 400 })
    }

    // Refund stars when moving to Cancelled from a non-cancelled state.
    if (status === 'Cancelled' && order.status !== 'Cancelled') {
      const stars = Number(order.stars_spent) || 0
      if (order.user_id && stars > 0) {
        const { data: user, error: userErr } = await supabase
          .from('nsr_users')
          .select('*')
          .eq('id', order.user_id)
          .maybeSingle()
        if (userErr) throw userErr
        if (user) {
          const newBal = Number(user.star_balance) + stars
          const { error: balErr } = await supabase
            .from('nsr_users')
            .update({ star_balance: newBal, updated_at: new Date().toISOString() })
            .eq('id', user.id)
          if (balErr) throw balErr

          await supabase.from('nsr_star_ledger').insert({
            user_id: user.id,
            delta: stars,
            reason: 'order_cancel',
            order_id: order.id,
            note: `Cancelled ${order.order_number}`,
          })
        }
      }
    }

    const { data: updated, error: updErr } = await supabase
      .from('nsr_orders')
      .update({ status })
      .eq('id', orderId)
      .select()
      .single()
    if (updErr) throw updErr

    return NextResponse.json({ order: updated })
  } catch (error: unknown) {
    return NextResponse.json({ error: msg(error) }, { status: 500 })
  }
}
