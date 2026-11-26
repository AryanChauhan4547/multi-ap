'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AdultVideoSearch, type Video, type VideoSort, type Region, type VideoQuality } from './AdultVideoSearch'

interface VideoSearchStudioClientProps {
  initialQuery: string
  page: number
  sort: VideoSort
  hasMore: boolean
  mediaTab?: boolean
  historyKey: string
  showAdultSources: boolean
  hasAccess: boolean
  ageConfirmed: boolean
  results: Video[]
  unavailable: string[]
  dugaCreditUrl?: string
}

export default function VideoSearchStudioClient({ initialQuery, page, sort, hasMore, mediaTab, historyKey, showAdultSources, hasAccess, ageConfirmed, results, unavailable, dugaCreditUrl }: VideoSearchStudioClientProps) {
  const router = useRouter()
  const [sorting, startSorting] = useTransition()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [regions, setRegions] = useState<Region[]>([])
  const [quality, setQuality] = useState<VideoQuality>('auto')

  function pageHref(number: number, order = sort, activeRegions = regions, activeQuality = quality) {
    const params = new URLSearchParams({ q: initialQuery, page: String(number), sort: order, regions: activeRegions.join(','), quality: activeQuality })
    if (mediaTab) params.set('tab', 'video-search')
    return '?' + params
  }

  async function confirmAge() {
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/media/age-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'personal', confirm: true }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(body?.error ?? 'Age confirmation failed.')
        return
      }
      router.refresh()
    } catch {
      setError('Age confirmation failed. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6" aria-labelledby="video-search-title">
      <h1 id="video-search-title" className="text-2xl font-semibold">18+ Video Search</h1>
      {!showAdultSources ? (
        <p>This search is available to administrators and the workspace owner.</p>
      ) : !hasAccess ? (
        <p>An active subscription is required to use Video Search.</p>
      ) : !ageConfirmed ? (
        <div>
          <button type="button" className="btn-secondary" disabled={pending} onClick={confirmAge}>
            {pending ? 'Confirming…' : 'Confirm you are 18 or older to search'}
          </button>
          {error && <p role="alert" className="mt-2 text-error">{error}</p>}
        </div>
      ) : (
        <>
          <form className="space-y-2" role="search" aria-label="18+ videos" method="get">
            {mediaTab && <input type="hidden" name="tab" value="video-search" />}
            <input type="hidden" name="sort" value={sort} />
            <label htmlFor="adult-video-title" className="block text-sm font-medium">Video title or keyword</label>
            <div className="flex flex-wrap gap-2">
              <input id="adult-video-title" name="q" type="search" defaultValue={initialQuery}
                maxLength={120} required autoComplete="off" className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2" />
              <button type="submit" className="btn-primary">Search</button>
            </div>
          </form>
          {initialQuery && (
          <nav aria-label="Video results pages" className="flex flex-wrap items-center gap-3 text-sm">
            {page > 1 && <Link prefetch={false} className="btn-secondary" href={pageHref(page - 1)}>Previous</Link>}
            <span>Page {page}</span>
            {hasMore && <Link prefetch={false} className="btn-secondary" href={pageHref(page + 1)}>Next results</Link>}
          </nav>
          )}
          <AdultVideoSearch
  results={results}
  unavailable={unavailable}
  historyKey={historyKey}
  showResults={Boolean(initialQuery)}
  sort={sort}
  sorting={sorting}
  onSort={(order) => startSorting(() => router.replace(pageHref(1, order), { scroll: false }))}
  onRegionFilter={(r) => {
    setRegions(r);
    startSorting(() => router.replace(pageHref(1, sort, r, quality), { scroll: false }));
  }}
  onQualityChange={(q) => {
    setQuality(q);
    startSorting(() => router.replace(pageHref(1, sort, regions, q), { scroll: false }));
  }}
/>
          {initialQuery && (
            <>
              {dugaCreditUrl && (
                <a href={dugaCreditUrl} target="_blank" rel="noopener noreferrer sponsored" className="inline-block">
                  <Image unoptimized src="https://ad.duga.jp/img/webservice_88.gif" alt="Powered by DUGA Web Services" width={88} height={31} />
                </a>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
