'use client'

import Link from 'next/link'
import { clearFullSession } from '@/lib/session'

/**
 * Official Northstar Recycling horizontal logo (sunrise RGB).
 * Click returns to login and clears the shopper session.
 */
export default function NorthstarLogo({
  size = 48,
  className = '',
}: {
  /** Logo height in px; width scales with the asset aspect ratio. */
  size?: number
  showWordmark?: boolean
  spin?: boolean
  className?: string
}) {
  return (
    <Link
      href="/"
      onClick={() => clearFullSession()}
      className={`inline-block ${className}`}
      aria-label="Northstar Recycling — back to login"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/nsr-logo-sunrise.png"
        alt="Northstar Recycling"
        height={size}
        className="h-auto w-auto object-contain"
        style={{ height: size }}
      />
    </Link>
  )
}
