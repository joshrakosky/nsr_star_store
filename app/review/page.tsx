'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import NorthstarLogo from '@/components/NorthstarLogo'
import { formatStars } from '@/lib/products'
import {
  cartStarTotal,
  clearCheckoutSession,
  getCart,
  getShipping,
  setCachedStarBalance,
  setOrderNumber,
} from '@/lib/session'
import { useRequireEmail } from '@/lib/use-require-email'
import type { CartLine, ShippingInfo } from '@/types'

export default function ReviewPage() {
  const router = useRouter()
  const { email, ready } = useRequireEmail()
  const [cart, setCart] = useState<CartLine[]>([])
  const [shipping, setShip] = useState<ShippingInfo | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!ready) return
    const c = getCart()
    const s = getShipping()
    if (!c.length || !s) {
      router.replace('/products')
      return
    }
    setCart(c)
    setShip(s)
  }, [ready, router])

  async function submitOrder() {
    if (!shipping || !email) return
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          firstName: shipping.firstName,
          lastName: shipping.lastName,
          phone: shipping.phone,
          address: shipping.address,
          address2: shipping.address2,
          city: shipping.city,
          state: shipping.state,
          zip: shipping.zip,
          country: shipping.country,
          addressType: shipping.addressType,
          vatEori: shipping.vatEori,
          items: cart.map((line) => ({
            productId: line.productId,
            sku: line.sku,
            size: line.size,
            logo: line.logo,
            quantity: line.qty,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Order failed')
        setSubmitting(false)
        return
      }
      setOrderNumber(data.order_number)
      if (typeof data.star_balance === 'number') {
        setCachedStarBalance(data.star_balance)
      }
      clearCheckoutSession()
      router.push('/confirmation')
    } catch (err) {
      console.error(err)
      setError('Network error — please try again.')
      setSubmitting(false)
    }
  }

  if (!ready || !shipping) {
    return <main className="flex min-h-screen items-center justify-center text-[#435A7E]">Loading…</main>
  }

  return (
    <main className="min-h-screen px-4 py-8" style={{ background: '#F4F7FA' }}>
      <div className="mx-auto max-w-xl">
        <NorthstarLogo size={48} showWordmark className="mb-6" />
        <div className="rounded-2xl bg-white p-6 shadow-xl">
          <h1 className="font-display text-2xl font-bold text-slate-900">Review</h1>
          <p className="mb-4 text-sm text-slate-500">Confirm items and shipping before placing your order.</p>

          <h2 className="mb-2 font-semibold text-slate-800">Items</h2>
          <ul className="mb-4 space-y-2">
            {cart.map((line) => (
              <li key={`${line.productId}-${line.size}-${line.logo}`} className="flex justify-between text-sm text-slate-700">
                <span>
                  {line.name}
                  {line.size ? ` (${line.size})` : ''}
                  {line.logo ? ` · ${line.logo}` : ''} × {line.qty}
                </span>
                <span className="font-semibold text-[#D97437]">
                  {formatStars(line.unitStars * line.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mb-4 flex justify-between border-t pt-3 font-display text-lg font-bold text-slate-900">
            <span>Total</span>
            <span className="text-[#D97437]">{formatStars(cartStarTotal(cart))}</span>
          </div>

          <h2 className="mb-2 font-semibold text-slate-800">Ship to</h2>
          <p className="mb-4 text-sm text-slate-600">
            {shipping.firstName} {shipping.lastName}
            <br />
            {shipping.address}
            {shipping.address2 ? `, ${shipping.address2}` : ''}
            <br />
            {shipping.city}, {shipping.state} {shipping.zip}
            <br />
            USA · {shipping.phone}
          </p>

          {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => router.push('/shipping')}
              className="flex-1 rounded-lg border border-slate-300 py-3 font-semibold text-slate-700"
            >
              Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={submitOrder}
              className="flex-1 rounded-lg py-3 font-semibold text-white disabled:opacity-50"
              style={{ background: '#D97437' }}
            >
              {submitting ? 'Placing…' : 'Place order'}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
