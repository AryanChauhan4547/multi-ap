'use client'

import { Film, Play, Search } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useRef, useState } from 'react'

export type Movie = {
  src: string
  title: string
  poster?: string
  bundled: boolean
}

export function MovieLibrary({ movies, viewerId }: { movies: Movie[]; viewerId: string }) {
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<{ movie: Movie; start: number }>()
  const [playbackFailed, setPlaybackFailed] = useState(false)
  const [progress, setProgress] = useState<Record<string, number>>({})
  const storageKey = `omniai:movie-progress:${viewerId}`
  const playerSection = useRef<HTMLElement>(null)

  function saveProgress(movie: Movie, seconds: number) {
    setProgress(previous => ({ ...previous, [movie.src]: seconds }))
    try {
      localStorage.setItem(`${storageKey}:${movie.src}`, String(seconds))
    } catch {
      // Playback remains available when browser storage is blocked.
    }
  }

  function openMovie(movie: Movie, start: number) {
    setPlaybackFailed(false)
    setSelection({ movie, start })
    requestAnimationFrame(() => playerSection.current?.focus())
  }

  function renderCard(movie: Movie, start = 0) {
    return (
      <button key={movie.src} type="button" onClick={() => openMovie(movie, start)}
        className="group min-w-0 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400">
        <span className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-slate-900 text-white">
          {movie.poster ? (
            <Image src={movie.poster} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
          ) : <Film aria-hidden="true" className="size-12 text-slate-400" />}
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-lg bg-black/80 px-3 py-2 text-sm font-medium group-hover:bg-blue-700">
            <Play aria-hidden="true" className="size-4" />
            {start > 0 ? 'Resume' : 'Play in app'}
          </span>
        </span>
        <span className="mt-3 block break-words font-semibold">{movie.title}</span>
        <span className="mt-1 block text-sm text-text-secondary">{movie.bundled ? 'Animated short · 30-second preview' : 'Movie'}</span>
      </button>
    )
  }

  const [savedProgress, setSavedProgress] = useState<Record<string, number> | null>(null)

  // The initial HTML is shared with server rendering. Read device history after hydration.
  const loadHistory = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    try {
      setSavedProgress(Object.fromEntries(movies.map(movie => {
        const seconds = Number(localStorage.getItem(`${storageKey}:${movie.src}`))
        return [movie.src, Number.isFinite(seconds) && seconds > 0 ? seconds : 0]
      })))
    } catch {
      setSavedProgress(null)
    }
  }, [movies, storageKey])

  const filtered = movies.filter(movie => movie.title.toLowerCase().includes(query.trim().toLowerCase()))
  const continueWatching = filtered.filter(movie => (progress[movie.src] ?? savedProgress?.[movie.src] ?? 0) > 0)

  return (
    <section id="panel-multi-movie" role="tabpanel" aria-labelledby="tab-multi-movie"
      className="mx-auto w-full max-w-7xl space-y-8 px-4 py-6 sm:px-6">
      <div ref={loadHistory} className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-semibold">Multi Movie</h2>
        <label className="flex w-full items-center gap-2 rounded-xl border border-border px-3 sm:w-72">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <input type="search" aria-label="Search movies by title" placeholder="Search by title"
            value={query} onChange={event => setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2 text-sm" />
        </label>
      </div>

      {selection && (
        <section ref={playerSection} tabIndex={-1} aria-label="Movie player" className="space-y-3 rounded-xl border border-border p-3 sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">{selection.movie.title}</h3>
            <button type="button" onClick={() => setSelection(undefined)} className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-sm">Close player</button>
          </div>
          <video key={`${selection.movie.src}:${selection.start}`} src={selection.movie.src} poster={selection.movie.poster} aria-label={selection.movie.title}
            controls autoPlay playsInline className="aspect-video w-full rounded-lg bg-black"
            onLoadedMetadata={event => {
              if (selection.start < event.currentTarget.duration) event.currentTarget.currentTime = selection.start
            }}
            onTimeUpdate={event => {
              const { currentTime, duration, ended } = event.currentTarget
              const seconds = ended || currentTime >= duration ? 0 : Math.floor(currentTime)
              if (seconds !== (progress[selection.movie.src] ?? selection.start)) saveProgress(selection.movie, seconds)
            }}
            onEnded={() => saveProgress(selection.movie, 0)}
            onError={() => setPlaybackFailed(true)} />
          {playbackFailed && <p role="alert" className="text-sm text-error">This movie could not be played. Check the file format.</p>}
        </section>
      )}

      {continueWatching.length > 0 && (
        <section aria-labelledby="continue-watching" className="space-y-4">
          <h3 id="continue-watching" className="text-xl font-semibold">Continue watching</h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {continueWatching.map(movie => renderCard(movie, progress[movie.src] ?? savedProgress?.[movie.src]))}
          </div>
        </section>
      )}

      <section aria-labelledby="movie-library" className="space-y-4">
        <h3 id="movie-library" className="text-xl font-semibold">{query.trim() ? 'Search results' : 'Movie library'}</h3>
        {filtered.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map(movie => renderCard(movie))}</div>
        ) : <p className="text-sm text-text-secondary">{movies.length ? 'No movies match your search.' : 'No movies are available in the library.'}</p>}
        {filtered.some(movie => movie.bundled) && (
          <p className="text-xs text-text-secondary">Big Buck Bunny © 2008 Blender Foundation / www.bigbuckbunny.org. Licensed under CC BY 3.0.</p>
        )}
      </section>
    </section>
  )
}
