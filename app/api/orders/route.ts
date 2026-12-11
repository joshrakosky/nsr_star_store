import { NextRequest, NextResponse } from 'next/server'
import { productRequiresSize, toNsrProduct } from '@/lib/products'
import { DEFAULT_SHIPPING_COUNTRY, stateRequiredForCountry } from '@/lib/shipping'
import { supabase } from '@/lib/supabase'
import { normalizeEmail, toNsrUser } from '@/lib/users'

function supabaseMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message
  }
  if (error instanceof Error) return error.message
  return 'Failed to create order'
}

interface IncomingItem {
  productId?: string
  sku?: string
  size?: string
  quantity?: number
}

async function generateOrderNumber(): Promise<string> {
  const { data: orders, error } = await supabase
    .from('nsr_orders')
    .select('order_number')
    .order('created_at', { ascending: false })
    .limit(1)

  if (error) throw error
  if (!orders || orders.length === 0) return 'NSR-001'

  const match = String(orders[0].order_number).match(/NSR-(\d+)/i)
  if (match) {
    const nextNumber = parseInt(match[1], 10) + 1
    return `NSR-${String(nextNumber).padStart(3, '0')}`
  }
  return 'NSR-001'
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return NextResponse.json(
        { error: 'Supabase is not configured.' },
        { status: 500 }
      )
    }

    const body = await request.json()
    const {
      email,
      firstName,
      lastName,
      phone,
      address,
      address2,
      city,
      state,
      zip,
      country,
      addressType,
      vatEori,
      items,
    } = body as {
      email?: string
      firstName?: string
      lastName?: string
      phone?: string
      address?: string
      address2?: string
      city?: string
      state?: string
      zip?: string
      country?: string
      addressType?: string
      vatEori?: string
      items?: IncomingItem[]
    }

    if (!email || !firstName || !lastName || !phone || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (!address?.trim() || !city?.trim() || !zip?.trim()) {
      return NextResponse.json({ error: 'Missing shipping address fields' }, { status: 400 })
    }

    const shipCountry = String(country || DEFAULT_SHIPPING_COUNTRY).trim() || DEFAULT_SHIPPING_COUNTRY
    if (stateRequiredForCountry(shipCountry) && !state?.trim()) {
      return NextResponse.json({ error: 'State is required for this country' }, { status: 400 })
    }

    const normalizedType = addressType === 'business' ? 'business' : addressType === 'home' ? 'home' : null
    if (!normalizedType) {
      return NextResponse.json({ error: 'Address type must be home or business' }, { status: 400 })
    }
    if (normalizedType === 'business' && !String(vatEori || '').trim()) {
      return NextResponse.json({ error: 'VAT/EORI is required for business addresses' }, { status: 400 })
    }

    const normalizedEmail = normalizeEmail(email)

    // Must be an active roster user with a star wallet.
    const { data: userRow, error: userError } = await supabase
      .from('nsr_users')
      .select('*')
      .eq('email', normalizedEmail)
      .eq('active', true)
      .maybeSingle()

    if (userError) throw userError
    if (!userRow) {
      return NextResponse.json({ error: 'This email is not on the Northstar roster.' }, { status: 403 })
    }
    const user = toNsrUser(userRow as Record<string, unknown>)

    const resolvedLines: {
      product_id: string
      product_name: string
      sku: string
      size: string | null
      unit_stars: number
      quantity: number
      line_stars: number
      unit_cost: number
      line_cost: number
    }[] = []

    let starsSpent = 0

    for (const item of items) {
      const productId = item.productId
      const sku = item.sku
      const qty = Number(item.quantity)
      if (!productId || !sku || !Number.isInteger(qty) || qty < 1) {
        return NextResponse.json({ error: 'Invalid cart line' }, { status: 400 })
      }

      const { data: productRow, error: productError } = await supabase
        .from('nsr_products')
        .select('*')
        .eq('id', productId)
        .eq('active', true)
        .maybeSingle()

      if (productError) throw productError
      if (!productRow) {
        return NextResponse.json({ error: 'Invalid product selection' }, { status: 400 })
      }

      const product = toNsrProduct(productRow as Record<string, unknown>)
      if (sku !== product.sku) {
        return NextResponse.json({ error: 'Invalid product SKU' }, { status: 400 })
      }
      if (productRequiresSize(product)) {
        if (typeof item.size !== 'string' || !product.available_sizes?.includes(item.size)) {
          return NextResponse.json({ error: 'Invalid size' }, { status: 400 })
        }
      }

      const unitStars = product.star_cost
      const lineStars = unitStars * qty
      const unitCost = Number(product.unit_cost) || 0
      const lineCost = Math.round(unitCost * qty * 100) / 100
      starsSpent += lineStars

      resolvedLines.push({
        product_id: product.id,
        product_name: product.name,
        sku,
        size: productRequiresSize(product) ? String(item.size) : null,
        unit_stars: unitStars,
        quantity: qty,
        line_stars: lineStars,
        unit_cost: unitCost,
        line_cost: lineCost,
      })
    }

    if (starsSpent > user.star_balance) {
      return NextResponse.json(
        {
          error: `Not enough stars. This order needs ${starsSpent}; you have ${user.star_balance}.`,
        },
        { status: 400 }
      )
    }

    const orderNumber = await generateOrderNumber()
    const legalFirst = String(firstName).trim()
    const legalLast = String(lastName).trim()
    const newBalance = user.star_balance - starsSpent

    const { data: order, error: orderError } = await supabase
      .from('nsr_orders')
      .insert({
        order_number: orderNumber,
        email: normalizedEmail,
        user_id: user.id,
        first_name: legalFirst,
        last_name: legalLast,
        shipping_name: `${legalFirst} ${legalLast}`,
        shipping_address: String(address).trim(),
        shipping_address2: address2 ? String(address2).trim() || null : null,
        shipping_city: String(city).trim(),
        shipping_state: state ? String(state).trim() || null : null,
        shipping_zip: String(zip).trim(),
        shipping_country: shipCountry,
        shipping_phone: String(phone).trim(),
        shipping_email: normalizedEmail,
        address_type: normalizedType,
        vat_eori: normalizedType === 'business' ? String(vatEori).trim() : null,
        stars_spent: starsSpent,
        status: 'Pending',
      })
      .select()
      .single()

    if (orderError) throw orderError

    const itemRows = resolvedLines.map((line) => ({
      order_id: order.id,
      ...line,
    }))

    const { error: itemsError } = await supabase.from('nsr_order_items').insert(itemRows)
    if (itemsError) {
      await supabase.from('nsr_orders').delete().eq('id', order.id)
      throw itemsError
    }

    // Decrement wallet with optimistic concurrency (must still hold the expected balance).
    const { data: updatedUser, error: balError } = await supabase
      .from('nsr_users')
      .update({ star_balance: newBalance, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .eq('star_balance', user.star_balance)
      .select('id')
      .maybeSingle()

    if (balError) {
      await supabase.from('nsr_orders').delete().eq('id', order.id)
      throw balError
    }
    if (!updatedUser) {
      await supabase.from('nsr_orders').delete().eq('id', order.id)
      return NextResponse.json(
        { error: 'Star balance changed. Please refresh and try again.' },
        { status: 409 }
      )
    }

    await supabase.from('nsr_star_ledger').insert({
      user_id: user.id,
      delta: -starsSpent,
      reason: 'order',
      order_id: order.id,
      note: `Order ${orderNumber}`,
    })

    return NextResponse.json({
      success: true,
      order_number: orderNumber,
      order_id: order.id,
      stars_spent: starsSpent,
      star_balance: newBalance,
    })
  } catch (error: unknown) {
    console.error('Order creation error:', error)
    return NextResponse.json({ error: supabaseMessage(error) }, { status: 500 })
  }
}
