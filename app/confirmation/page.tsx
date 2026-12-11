'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import NorthstarLogo from '@/components/NorthstarLogo'
import { getCachedStarBalance, getOrderNumber } from '@/lib/session'
import { useRequireEmail } from '@/lib/use-require-email'
import { formatStars } from '@/lib/products'

export default function ConfirmationPage() {
  const router = useRouter()
  const { ready } = useRequireEmail()
  const [orderNumber, setOrder] = useState<string | null>(null)
  const [balance, setBalance] = useState<number | null>(null)

  useEffect(() => {
    if (!ready) return
    const n = getOrderNumber()
    if (!n) {
      router.replace('/products')
      return
    }
    setOrder(n)
    setBalance(getCachedStarBalance())
  }, [ready, router])

  if (!ready || !orderNumber) {
    return <main className="flex min-h-screen items-center justify-center text-[#435A7E]">Loading…</main>
  }

  return (
    <main className="min-h-screen px-4 py-8" style={{ background: '#F4F7FA' }}>
      <div className="mx-auto max-w-lg text-center">
        <NorthstarLogo size={64} className="mb-8" />
        <div className="rounded-2xl bg-white p-8 shadow-xl">
          <h1 className="font-display text-2xl font-bold text-slate-900">Order placed</h1>
          <p className="mt-2 text-slate-600">
            Your order number is{' '}
            <span className="font-semibold text-[#435A7E]">{orderNumber}</span>
          </p>
          {balance != null && (
            <p className="mt-2 text-sm text-slate-500">
              Remaining balance: {formatStars(balance)}
            </p>
          )}
          <button
            type="button"
            onClick={() => router.push('/products')}
            className="mt-6 w-full rounded-lg py-3 font-semibold text-white"
            style={{ background: '#D97437' }}
          >
            Keep shopping
          </button>
        </div>
      </div>
    </main>
  )
}
