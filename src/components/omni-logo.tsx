import Link from 'next/link'

export function OmniLogoMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dims =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg'
      : size === 'lg'
        ? 'h-10 w-10 rounded-xl'
        : 'h-8 w-8 rounded-[10px]'

  const iconDims = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'

  return (
    <span
      data-motion-id="MOTION-000353"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-700 text-white shadow-sm ring-1 ring-inset ring-white/20 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 group-hover:rotate-6 ${dims}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={iconDims}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="7.5" className="opacity-95" />
        <circle cx="12" cy="12" r="2.75" fill="currentColor" stroke="none" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" className="opacity-70" />
      </svg>
    </span>
  )
}

export function OmniBrand({
  href = '/',
  compact = false,
  badge,
}: {
  href?: string
  compact?: boolean
  badge?: string
}) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)]"
      aria-label="OmniAI Studio"
    >
      <OmniLogoMark size="md" />
      {!compact && (
        <span className="flex items-center gap-2">
          <span className="text-[15px] font-semibold tracking-[-0.025em] text-[var(--omni-text)]">
            OmniAI <span className="font-normal text-[var(--omni-text-muted)]">Studio</span>
          </span>
          {badge && (
            <span className="rounded-md border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--omni-text-muted)]">
              {badge}
            </span>
          )}
        </span>
      )}
    </Link>
  )
}
