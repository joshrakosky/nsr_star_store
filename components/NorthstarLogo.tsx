'use client'

import Link from 'next/link'
import { clearFullSession } from '@/lib/session'

/**
 * Official Northstar Recycling horizontal logo (static image).
 * Color mark matches the public site; click returns to login.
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
        src="/images/nsr-logo-color.png"
        alt="Northstar Recycling"
        height={size}
        className="h-auto w-auto object-contain"
        style={{ height: size }}
      />
    </Link>
  )
}
