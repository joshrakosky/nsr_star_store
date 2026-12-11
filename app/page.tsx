'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import NorthstarLogo from '@/components/NorthstarLogo'
import { setAdminSession, setCachedStarBalance, setUserEmail, setUserName } from '@/lib/session'
import { normalizeEmail } from '@/lib/users'

const ADMIN_GATE = 'admin'

export default function HomePage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const normalized = normalizeEmail(email)

    // Admin shortcut — opens /admin without a roster row.
    if (normalized === ADMIN_GATE || normalized === 'admin@northstar') {
      setAdminSession(true)
      router.push('/admin')
      return
    }

    setLoading(true)
    try {
      // Server lookup (more reliable than browser→Supabase on first paint).
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Could not verify your email.')
        setLoading(false)
        return
      }
      setUserEmail(data.email)
      setUserName(data.name)
      setCachedStarBalance(Number(data.star_balance) || 0)
      setAdminSession(false)
      // Hard navigation so sessionStorage is definitely set before products gate runs.
      window.location.assign('/products')
    } catch (err) {
      console.error(err)
      setError('Could not verify your email. Please try again.')
      setLoading(false)
    }
  }

  return (
    <main
      className="relative min-h-screen overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at 20% 0%, #2a3548 0%, transparent 50%), radial-gradient(ellipse at 80% 100%, #3d2a1c 0%, transparent 45%), #0c1118',
      }}
    >
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 py-16">
        {/* Hero: brand first — official horizontal logo */}
        <NorthstarLogo size={72} className="mb-10" />

        <p className="mb-8 max-w-sm text-center text-base text-slate-300">
          Redeem your stars for Northstar apparel and gear.
        </p>

        <form
          onSubmit={onSubmit}
          className="w-full rounded-2xl bg-white p-6 shadow-xl"
        >
          <label className="mb-2 block text-sm font-semibold text-slate-700" htmlFor="email">
            Work email
          </label>
          <input
            id="email"
            type="text"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-[#4A5D79] focus:ring-2 focus:ring-[#4A5D79]/40"
          />
          {error && (
            <p className="mb-3 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg px-4 py-3 font-display font-semibold text-white transition"
            style={{ background: '#D97E41' }}
          >
            {loading ? 'Checking…' : 'Enter store'}
          </button>
        </form>
      </div>
    </main>
  )
}
