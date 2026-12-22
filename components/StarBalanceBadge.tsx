/** Remaining stars: gold star + count (replaces the "N left" pill). */
export default function StarBalanceBadge({ count }: { count: number }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C518]/20 px-3 py-1 font-semibold text-[#8A6A00]"
      title={`${count} stars left`}
      aria-label={`${count} stars left`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#F5C518"
          stroke="#C9A227"
          strokeWidth="1"
          d="M12 2.5l2.7 5.47 6.04.88-4.37 4.26 1.03 6.01L12 16.9l-5.4 2.84 1.03-6.01L3.26 8.85l6.04-.88L12 2.5z"
        />
      </svg>
      <span>{count}</span>
    </span>
  )
}
