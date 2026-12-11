'use client'

import { useState } from 'react'

/** Simple image with placeholder when product photos are not ready yet. */
export default function CatalogImage({
  src,
  alt,
  className = '',
}: {
  src?: string | null
  alt: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const showPlaceholder = !src || failed

  if (showPlaceholder) {
    return (
      <div
        className={`flex items-center justify-center bg-[#E8EEF4] text-[#435A7E] ${className}`}
        aria-label={alt}
      >
        <span className="font-display text-2xl font-bold text-[#D97437]">N</span>
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}
