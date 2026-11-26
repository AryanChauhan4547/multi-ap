'use client'

import { useState, type FormEvent } from 'react'

type CatalogItem = { title: string; url: string }

export function XhamsterSearch({ onSelect }: { onSelect: (url: string) => void }) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [selectedUrl, setSelectedUrl] = useState('')
  const [copyStatus, setCopyStatus] = useState('')

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    setItems(null)
    setSelectedUrl('')
    setCopyStatus('')
    try {
      const response = await fetch('/api/media/xhamster-search?' + new URLSearchParams({ q: query.trim() }))
      const body = await response.json()
      if (response.ok && Array.isArray(body.items)) setItems(body.items)
      else setError(body.error ?? 'xHamster search failed.')
    } catch {
      setError('xHamster search failed. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-4 border-b border-border pb-4">
      <form onSubmit={search} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-medium">
          xHamster video name
          <input
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={120}
            required
          />
        </label>
        <button className="btn-primary" disabled={pending || !query.trim()}>
          {pending ? 'Fetching URLs…' : 'Generate video URLs'}
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-error">{error}</p>}
      {items?.length === 0 && <p role="status" className="mt-2 text-sm">No results found.</p>}
      {!!items?.length && (
        <div>
          <p role="status" className="mt-2 text-sm">{items.length} video URLs found.</p>
          <label className="mt-2 block text-sm">
            Fetched video URLs
            <textarea
              readOnly
              rows={4}
              value={items.map((item) => item.url).join('\n')}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1 block w-full rounded border border-border bg-background px-2 py-1"
            />
          </label>
          <button
            type="button"
            className="mt-2 text-sm underline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(items.map((item) => item.url).join('\n'))
                setCopyStatus('Copied all video URLs.')
              } catch {
                setCopyStatus('Select the URLs above and copy them manually.')
              }
            }}
          >
            Copy all URLs
          </button>
          <p role="status" className="text-sm">{copyStatus}</p>
          {selectedUrl && (
            <label className="mt-2 block text-sm">
              Selected video URL
              <input
                readOnly
                value={selectedUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="mt-1 block w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
          )}
          <ol className="mt-3 list-decimal space-y-2 pl-6 text-sm">
          {items.map((item) => (
            <li key={item.url}>
              <button type="button" className="text-left underline" onClick={() => {
                setSelectedUrl(item.url)
                onSelect(item.url)
              }}>
                {item.title}
              </button>
            </li>
          ))}
          </ol>
        </div>
      )}
    </div>
  )
}
