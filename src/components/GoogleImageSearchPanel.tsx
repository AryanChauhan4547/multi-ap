'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'

interface GoogleImageSearchPanelProps {
  query?: string
  autoSearch?: boolean
  onReady?: () => void
  onError?: (error: Error) => void
  className?: string
}

interface GoogleSearchElement {
  execute: (query: string) => void
}

export interface GoogleImageResult {
  [key: string]: unknown
}

interface GoogleCseApi {
  render: (config: {
    div: string
    tag: 'searchresults-only' | 'search'
    gname: string
    attributes: Record<string, string>
  }) => void
  getElement: (gname: string) => GoogleSearchElement | null
}

declare global {
  interface Window {
    __gcse?: {
      parsetags?: 'explicit' | 'onload'
      initializationCallback?: () => void
      searchCallbacks?: {
        image?: {
          starting?: (gname: string, query: string) => void
          ready?: (gname: string, query: string, promos: unknown[], results: GoogleImageResult[], div: HTMLElement) => void
          rendered?: (gname: string, query: string, promoElements: HTMLElement[], resultElements: HTMLElement[]) => void
        }
      }
    }
    google?: { search?: { cse?: { element?: GoogleCseApi } } }
  }
}

const GOOGLE_CSE_SCRIPT_ID = 'omniai-google-cse-script'
const searchStates = new Map<string, (loading: boolean) => void>()
let scriptPromise: Promise<void> | null = null

function setSearchLoading(gname: string, loading: boolean) {
  searchStates.get(gname)?.(loading)
}

function imageUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value, window.location.href)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    url.hash = ''
    return url.href
  } catch {
    return undefined
  }
}

export const googleImagePageHandlers = new Map<string, {
  suppressDefaultResults?: boolean
  ready: (query: string, results: GoogleImageResult[]) => void
  rendered: (query: string) => void
}>()

const imagePages = new Map<string, GoogleImageResult[]>()

function cleanImageResults(gname: string, elements: HTMLElement[]) {
  const results = imagePages.get(gname) ?? []
  const seen = new Set<string>()
  elements.forEach((card, index) => {
    const preview = card.querySelector<HTMLImageElement>('img.gs-image') ?? card.querySelector('img')
    const original = imageUrl(results[index]?.url)
    const thumbnail = imageUrl(preview?.currentSrc || preview?.getAttribute('src'))
    const keys = [original, thumbnail].filter((url): url is string => Boolean(url))
    if (!preview || keys.length === 0 || keys.some((url) => seen.has(url))) {
      card.hidden = true
      return
    }
    keys.forEach((url) => seen.add(url))

    const recoverPreview = () => {
      if (original && original !== thumbnail && preview.src !== original) {
        preview.removeAttribute('srcset')
        preview.src = original
      } else {
        card.hidden = true
      }
    }
    preview.addEventListener('error', recoverPreview)
    if (preview.complete && preview.naturalWidth === 0) recoverPreview()
  })
}

export function ensureGoogleSearchScript(cseId: string): Promise<void> {
  if (window.google?.search?.cse?.element) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(GOOGLE_CSE_SCRIPT_ID) as HTMLScriptElement | null
    const script = existing ?? document.createElement('script')
    const previousInitCallback = window.__gcse?.initializationCallback
    let settled = false
    let pollTimer: number | undefined
    let timeoutTimer: number | undefined

    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      if (pollTimer !== undefined) window.clearInterval(pollTimer)
      if (timeoutTimer !== undefined) window.clearTimeout(timeoutTimer)
      if (error) reject(error)
      else resolve()
    }

    const checkApi = () => {
      if (window.google?.search?.cse?.element) finish()
    }

    // Google invokes this after its Search Element API has initialized. The
    // script's load event can happen before that API becomes available.
    window.__gcse = {
      ...window.__gcse,
      parsetags: 'explicit',
      initializationCallback: () => {
        previousInitCallback?.()
        checkApi()
      },
      searchCallbacks: {
        ...window.__gcse?.searchCallbacks,
        image: {
          ...window.__gcse?.searchCallbacks?.image,
          starting: (gname) => setSearchLoading(gname, true),
          ready: (gname, query, _promos, results) => {
            const handler = googleImagePageHandlers.get(gname)
            handler?.ready(query, results)
            if (handler?.suppressDefaultResults) return true
            if (searchStates.has(gname)) imagePages.set(gname, results)
          },
          rendered: (gname, query, _promos, elements) => {
            googleImagePageHandlers.get(gname)?.rendered(query)
            if (!searchStates.has(gname)) return
            cleanImageResults(gname, elements)
            setSearchLoading(gname, false)
          },
        },
      },
    }

    const onLoad = () => checkApi()
    const onError = () => finish(new Error('Failed to load Google Search Element. Check network access and the Search Engine ID.'))

    // Also handles an existing script element whose load event already fired.
    // Keep polling briefly because Google may expose the API after that event.
    pollTimer = window.setInterval(checkApi, 50)
    timeoutTimer = window.setTimeout(() => {
      finish(new Error('Google Search Element did not initialize its search API in time.'))
    }, 15_000)

    if (existing) {
      script.addEventListener('load', onLoad, { once: true })
      script.addEventListener('error', onError, { once: true })
      return
    }

    script.id = GOOGLE_CSE_SCRIPT_ID
    script.async = true
    script.src = `https://cse.google.com/cse.js?cx=${encodeURIComponent(cseId)}`
    script.addEventListener('load', onLoad, { once: true })
    script.addEventListener('error', onError, { once: true })
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    scriptPromise = null
    throw error
  })

  return scriptPromise
}

/** Embeds Google's official Programmable Search Element in image-first mode. */
export function GoogleImageSearchPanel({
  query = '',
  autoSearch = true,
  onReady,
  onError,
  className = '',
}: GoogleImageSearchPanelProps) {
  const reactId = useId()
  const suffix = reactId.replace(/[^a-zA-Z0-9_-]/g, '')
  const resultId = `omniai-google-image-results-${suffix}`
  const gname = `omniaiGoogleImages${suffix}`
  const elementRef = useRef<GoogleSearchElement | null>(null)
  const lastQueryRef = useRef('')
  const [isLoading, setIsLoading] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const cseId = process.env.NEXT_PUBLIC_GOOGLE_CSE_ID?.trim()

  useEffect(() => {
    searchStates.set(gname, setIsLoading)
    return () => {
      searchStates.delete(gname)
      imagePages.delete(gname)
    }
  }, [gname])

  useEffect(() => {
    if (!cseId) return
    let active = true

    ensureGoogleSearchScript(cseId)
      .then(() => {
        if (!active) return
        const api = window.google?.search?.cse?.element
        const host = document.getElementById(resultId)
        if (!api || !host) throw new Error('Google Image Search could not initialize its results area.')

        api.render({
          div: resultId,
          tag: 'searchresults-only',
          gname,
          attributes: {
            enableImageSearch: 'true',
            defaultToImageSearch: 'true',
            imageSearchLayout: 'column',
            disableWebSearch: 'true',
            mobileLayout: 'enabled',
            safeSearch: 'active',
          },
        })

        const element = api.getElement(gname)
        if (!element) throw new Error('Google did not create the image search element.')
        elementRef.current = element
        setIsReady(true)
        onReady?.()
      })
      .catch((cause: unknown) => {
        if (!active) return
        const nextError = cause instanceof Error ? cause : new Error('Google Image Search failed to initialize.')
        setError(nextError)
        onError?.(nextError)
      })

    return () => {
      active = false
      elementRef.current = null
    }
  }, [cseId, gname, onError, onReady, resultId])

  const executeSearch = useCallback((searchQuery: string) => {
    const cleanQuery = searchQuery.trim()
    const element = elementRef.current
    if (!cleanQuery || !element || lastQueryRef.current === cleanQuery) return

    lastQueryRef.current = cleanQuery
    setError(null)
    setIsLoading(true)
    try {
      element.execute(cleanQuery)
      // The documented rendered callbacks clear loading after Google completes.
      // This timeout prevents a stuck spinner when Google returns no callback.
      window.setTimeout(() => setIsLoading(false), 20_000)
    } catch (cause) {
      const nextError = cause instanceof Error ? cause : new Error('Google Image Search failed.')
      setError(nextError)
      setIsLoading(false)
      onError?.(nextError)
    }
  }, [onError])

  useEffect(() => {
    if (!autoSearch || !isReady || !query.trim()) return
    const timer = window.setTimeout(() => executeSearch(query), 0)
    return () => window.clearTimeout(timer)
  }, [autoSearch, executeSearch, isReady, query])

  if (!cseId) {
    return (
      <div className={`omni-card p-5 text-center ${className}`} role="alert">
        <h3 className="text-sm font-semibold text-[var(--omni-text)]">Google Image Search is not configured</h3>
        <p className="mt-2 text-xs text-[var(--omni-text-muted)]">
          Set <code className="rounded bg-[var(--omni-surface-2)] px-1.5 py-0.5 font-mono">NEXT_PUBLIC_GOOGLE_CSE_ID</code> to your Programmable Search Engine ID. Enable Image Search in that engine’s settings.
        </p>
        <a href="https://programmablesearchengine.google.com/" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-[var(--omni-accent)] underline">
          Open Google Programmable Search Engine
        </a>
      </div>
    )
  }

  return (
    <div className={`omni-card relative min-w-0 overflow-hidden omni-image-search p-2 sm:p-3 ${className}`} role="search" aria-label="Google Image Search">
      {error && <p className="mb-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900" role="alert">{error.message}</p>}
      {isLoading && <p className="mb-2 flex items-center gap-2 text-xs text-[var(--omni-text-muted)]" role="status"><span className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--omni-accent)] border-t-transparent" />Searching Google Images…</p>}
      {isReady && !query.trim() && <p className="p-4 text-center text-sm text-[var(--omni-text-muted)]">Enter a search to see image previews.</p>}
      {!isReady && !error && <p className="p-4 text-center text-xs text-[var(--omni-text-muted)]" role="status">Loading Google Image Search…</p>}
      <div id={resultId} className="w-full" />
    </div>
  )
}

