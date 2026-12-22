'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import NorthstarLogo from '@/components/NorthstarLogo'
import { DEFAULT_SHIPPING_COUNTRY } from '@/lib/shipping'
import { getCart, getShipping, getUserEmail, setShipping } from '@/lib/session'
import { useRequireEmail } from '@/lib/use-require-email'
import type { ShippingInfo } from '@/types'

export default function ShippingPage() {
  const router = useRouter()
  const { email, ready } = useRequireEmail()
  const [form, setForm] = useState<ShippingInfo>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    address2: '',
    city: '',
    state: '',
    zip: '',
    country: DEFAULT_SHIPPING_COUNTRY,
    addressType: 'home',
    vatEori: '',
  })

  useEffect(() => {
    if (!ready) return
    if (getCart().length === 0) {
      router.replace('/products')
      return
    }
    const existing = getShipping()
    if (existing) {
      // All shipments are USA residential-style fields; keep DB defaults.
      setForm({
        ...existing,
        country: DEFAULT_SHIPPING_COUNTRY,
        addressType: 'home',
        vatEori: '',
      })
    } else {
      const sessionEmail = getUserEmail() || email || ''
      setForm((f) => ({ ...f, email: sessionEmail, country: DEFAULT_SHIPPING_COUNTRY, addressType: 'home' }))
    }
  }, [ready, email, router])

  function update<K extends keyof ShippingInfo>(key: K, value: ShippingInfo[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.state.trim()) {
      alert('State is required.')
      return
    }
    setShipping({
      ...form,
      country: DEFAULT_SHIPPING_COUNTRY,
      addressType: 'home',
      vatEori: '',
    })
    router.push('/review')
  }

  if (!ready) {
    return <main className="flex min-h-screen items-center justify-center text-[#435A7E]">Loading…</main>
  }

  return (
    <main className="min-h-screen px-4 py-8" style={{ background: '#F4F7FA' }}>
      <div className="mx-auto max-w-xl">
        <NorthstarLogo size={48} showWordmark className="mb-6" />
        <div className="rounded-2xl bg-white p-6 shadow-xl">
          <h1 className="font-display text-2xl font-bold text-slate-900">Shipping</h1>
          <p className="mb-4 text-sm text-slate-500">Where should we send your order?</p>
          <form onSubmit={onSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="First name"
                value={form.firstName}
                onChange={(e) => update('firstName', e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                required
                placeholder="Last name"
                value={form.lastName}
                onChange={(e) => update('lastName', e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              required
              type="tel"
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              required
              placeholder="Address"
              value={form.address}
              onChange={(e) => update('address', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="Address line 2"
              value={form.address2}
              onChange={(e) => update('address2', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="City"
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
              <input
                required
                placeholder="State"
                value={form.state}
                onChange={(e) => update('state', e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <input
              required
              placeholder="ZIP"
              value={form.zip}
              onChange={(e) => update('zip', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => router.push('/products')}
                className="flex-1 rounded-lg border border-slate-300 py-3 font-semibold text-slate-700"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg py-3 font-semibold text-white"
                style={{ background: '#D97437', color: '#ffffff' }}
              >
                Review order
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}
