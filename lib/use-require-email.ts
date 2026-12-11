'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { getCachedStarBalance, getUserEmail } from '@/lib/session'

/**
 * Redirect to login unless an email is in sessionStorage.
 * Roster validity is re-checked on order submit; this gate is session-based.
 */
export function useRequireEmail() {
  const router = useRouter()
  const [email, setEmail] = useState<string | null>(null)
  const [starBalance, setStarBalance] = useState<number | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const stored = getUserEmail()
    if (!stored) {
      router.replace('/')
      return
    }
    setEmail(stored)
    setStarBalance(getCachedStarBalance())
    setReady(true)
  }, [router])

  return { email, starBalance, ready }
}
