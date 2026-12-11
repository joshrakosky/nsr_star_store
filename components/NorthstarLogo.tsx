/**
 * Official Northstar Recycling horizontal logo (static image).
 * Wordmark is baked into the asset — no SVG orbit animation.
 */
export default function NorthstarLogo({
  size = 48,
  className = '',
}: {
  /** Logo height in px; width scales with the asset aspect ratio. */
  size?: number
  /** Kept for call-site compatibility; logo file already includes wordmark. */
  showWordmark?: boolean
  /** Kept for call-site compatibility; animation removed. */
  spin?: boolean
  className?: string
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/nsr-logo-full.png"
      alt="Northstar Recycling"
      height={size}
      className={`h-auto w-auto object-contain ${className}`}
      style={{ height: size }}
    />
  )
}
