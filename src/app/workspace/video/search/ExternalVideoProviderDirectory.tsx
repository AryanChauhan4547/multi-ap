'use client'

import {
  linkOnlyVideoProviders,
  providerSearchUrl,
  validateProviderUrl,
} from '@/lib/media-providers/external-video-providers'

export function ExternalVideoProviderDirectory({ query }: { query: string }) {
  const hasQuery = Boolean(query.trim())

  return (
    <section className="space-y-3" aria-labelledby="external-video-websites-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="external-video-websites-title" className="text-lg font-semibold text-[var(--omni-text)]">
            Explore External Video Websites
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--omni-text-muted)]">
            Link-only directory. OmniAI does not search these websites or import their videos, thumbnails, or metadata.
            Opening a link leaves OmniAI; each provider controls its own age checks, sign-in, subscriptions, and regional access.
          </p>
        </div>
        <span className="rounded-full border border-[var(--omni-border)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--omni-text-muted)]">
          External links only
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {linkOnlyVideoProviders.map((provider) => {
          const websiteUrl = validateProviderUrl(provider, provider.websiteUrl)
          const searchUrl = hasQuery ? providerSearchUrl(provider, query) : null
          if (!websiteUrl) return null

          return (
            <li key={provider.id} className="omni-card flex min-w-0 flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[var(--omni-text)]">{provider.name}</h3>
                  <p className="mt-1 text-xs text-[var(--omni-text-muted)]">{provider.category}</p>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--omni-accent)]/10 px-2 py-1 text-[10px] font-semibold text-[var(--omni-accent)]">
                  Link Only
                </span>
              </div>

              <p className="min-h-10 text-[11px] leading-relaxed text-[var(--omni-text-muted)]">
                {provider.regionAvailability}
              </p>

              <div className="mt-auto flex flex-wrap gap-2">
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${provider.name} website in a new tab; you will leave OmniAI`}
                  className="omni-btn-secondary text-xs"
                >
                  Open Website <span aria-hidden="true">↗</span>
                </a>
                {searchUrl && (
                  <a
                    href={searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Search ${provider.name} for ${query}; you will leave OmniAI`}
                    className="omni-btn-primary text-xs"
                  >
                    Search on Website <span aria-hidden="true">↗</span>
                  </a>
                )}
                {hasQuery && !searchUrl && (
                  <span className="self-center text-[10px] text-[var(--omni-text-muted)]">
                    No verified search link; use the homepage search.
                  </span>
                )}
              </div>
              {provider.attribution && (
                <p className="text-[10px] text-[var(--omni-text-muted)]">{provider.attribution}</p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
