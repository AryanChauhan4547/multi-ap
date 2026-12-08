'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type SearchEntry = { query: string; href: string }

function readEntries(key: string): SearchEntry[] {
  const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(saved)) return []
  return saved.filter((item): item is SearchEntry => Boolean(item && typeof item.query === 'string'
    && typeof item.href === 'string' && item.href.startsWith('?')))
}

export function VideoSearchLibrary({ storageKey, query, searchHref }: { storageKey: string; query: string; searchHref: string }) {
  const recentKey = storageKey + ':recent'
  const savedKey = storageKey + ':saved'
  const [recent, setRecent] = useState<SearchEntry[]>([])
  const [saved, setSaved] = useState<SearchEntry[]>([])
  const [error, setError] = useState('')
  const isSaved = saved.some(item => item.href === searchHref)

  useEffect(() => {
    try {
      const previous = readEntries(recentKey)
      const next = query ? [{ query, href: searchHref }, ...previous.filter(item => item.href !== searchHref)].slice(0, 25) : previous
      if (query) localStorage.setItem(recentKey, JSON.stringify(next))
      // Browser storage is read after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecent(next)
      setSaved(readEntries(savedKey))
    } catch {
      setError('This browser could not load your searches.')
    }
  }, [query, recentKey, savedKey, searchHref])

  function store(key: string, entries: SearchEntry[], update: (value: SearchEntry[]) => void) {
    try {
      localStorage.setItem(key, JSON.stringify(entries))
      update(entries)
      setError('')
    } catch {
      setError('This browser could not update your searches.')
    }
  }

  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer font-medium">Saved searches and search history</summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-text-secondary">Saved to this browser for the signed-in account.</p>
        {error && <p role="status" className="text-error">{error}</p>}
        {query && <button type="button" className="btn-outline btn-xs" onClick={() => {
          const next = isSaved ? saved.filter(item => item.href !== searchHref) : [{ query, href: searchHref }, ...saved].slice(0, 50)
          store(savedKey, next, setSaved)
        }}>{isSaved ? 'Remove saved search' : 'Save this search'}</button>}
        <div className="grid gap-3 sm:grid-cols-2">
          <section aria-label="Saved searches">
            <h3 className="font-medium">Saved searches</h3>
            {saved.length ? <ul className="mt-1 space-y-1">{saved.map(item => (
              <li key={item.href} className="flex max-w-full justify-between gap-2">
                <Link prefetch={false} href={item.href} className="truncate underline">{item.query}</Link>
                <button type="button" onClick={() => store(savedKey, saved.filter(entry => entry.href !== item.href), setSaved)} aria-label={`Remove saved search ${item.query}`}>Remove</button>
              </li>
            ))}</ul> : <p className="text-text-secondary">No saved searches.</p>}
          </section>
          <section aria-label="Search history">
            <div className="flex justify-between gap-2">
              <h3 className="font-medium">Search history</h3>
              {recent.length > 0 && <button type="button" className="underline" onClick={() => store(recentKey, [], setRecent)}>Clear search history</button>}
            </div>
            {recent.length ? <ul className="mt-1 space-y-1">{recent.map(item => (
              <li key={item.href}><Link prefetch={false} href={item.href} className="block truncate underline">{item.query}</Link></li>
            ))}</ul> : <p className="text-text-secondary">No recent searches.</p>}
          </section>
        </div>
      </div>
    </details>
  )
}
