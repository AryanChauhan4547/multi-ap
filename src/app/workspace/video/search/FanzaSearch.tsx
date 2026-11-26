'use client'

import { useState, type FormEvent } from 'react'

type CatalogItem = { id: string; title: string; url: string | null; preview: string | null }

export function FanzaSearch({ source = 'FANZA' }: { source?: 'FANZA' | 'DUGA' | 'EPORNER' }) {
  const playsFullVideos = source === 'EPORNER'
  const label = { FANZA: 'FANZA', DUGA: 'DUGA', EPORNER: 'Eporner' }[source]
  const supportsPreview = source === 'FANZA'
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [selected, setSelected] = useState<CatalogItem | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const urls = [...new Set(items?.flatMap((item) => item.url ? [item.url] : []))].join('\n')

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    setCopyStatus('')
    setItems(null)
    setSelected(null)
    try {
      const response = await fetch('/api/media/' + source.toLowerCase() + '?' + new URLSearchParams({ q: query.trim() }))
      const body = await response.json()
      if (response.ok) setItems(body.items)
      else setError(body.error ?? source + ' search failed.')
    } catch {
      setError(source + ' search failed. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-4 border-b border-border pb-4">
      <form onSubmit={search} className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-medium">
          {label} video name
          <input
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={120}
            required
          />
        </label>
        <button className="btn-primary" disabled={pending || !query.trim()}>
          {pending ? 'Searching…' : playsFullVideos ? 'Search videos' : 'Generate video URLs'}
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-error">{error}</p>}
      {items?.length === 0 && <p role="status" className="mt-2 text-sm">No results found.</p>}
      {urls && !playsFullVideos && (
        <div className="mt-3">
          <label className="block text-sm">
            Fetched {source} video URLs
            <textarea
              readOnly
              rows={4}
              value={urls}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1 block w-full rounded border border-border bg-background px-2 py-1"
            />
          </label>
          <button type="button" className="mt-2 text-sm underline" onClick={async () => {
            try {
              await navigator.clipboard.writeText(urls)
              setCopyStatus('Copied all video URLs.')
            } catch {
              setCopyStatus('Select the URLs above and copy them manually.')
            }
          }}>
            Copy all {source} URLs
          </button>
          <p role="status" className="text-sm">{copyStatus}</p>
        </div>
      )}
      {selected?.preview && (
        <iframe
          className="mt-3 aspect-video w-full max-w-4xl rounded-lg bg-black"
          title={selected.title}
          src={selected.preview}
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allowFullScreen
        />
      )}
      {playsFullVideos && selected?.url && (
        <a className="mt-2 inline-block text-sm underline" href={selected.url} target="_blank" rel="noopener noreferrer">
          View on {label}
        </a>
      )}
      {!!items?.length && (
        <ul className="mt-3 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{item.title}</span>
              {item.preview ? (
                <button type="button" className="underline" onClick={() => setSelected(item)}>
                  {playsFullVideos ? 'Play video' : 'Play preview'}
                </button>
              ) : supportsPreview ? <span>No supported preview</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
