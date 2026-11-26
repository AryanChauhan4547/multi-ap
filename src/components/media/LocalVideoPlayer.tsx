'use client'

import { useEffect, useId, useState } from 'react'

export function LocalVideoPlayer() {
  const inputId = useId()
  const [files, setFiles] = useState<File[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [source, setSource] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState('')

  const selectedFile = files[selectedIndex]
  useEffect(() => {
    if (source) return () => URL.revokeObjectURL(source.url)
  }, [source])

  return (
    <div className="mt-3 border-b border-border pb-4">
      <label htmlFor={inputId} className="block text-sm font-medium">
        Play a video file
      </label>
      <p id={`${inputId}-help`} className="mt-1 text-sm">
        Choose one or more MP4 or WebM files from this device. They stay in this browser tab.
      </p>
      <input
        id={inputId}
        type="file"
        accept=".mp4,.webm,video/mp4,video/webm"
        multiple
        aria-describedby={`${inputId}-help`}
        className="mt-2 block max-w-full text-sm"
        onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? [])
          event.currentTarget.value = ''
          if (!picked.length) return
          const supported = picked.filter((file) => file.size > 0 && /\.(mp4|webm)$/i.test(file.name))
          if (supported.length) {
            setFiles((previous) => [...previous, ...supported])
            if (!files.length) setSource({ file: supported[0], url: URL.createObjectURL(supported[0]) })
          }
          setError(supported.length === picked.length ? '' : 'Only non-empty MP4 and WebM files can be added.')
        }}
      />
      {files.length > 0 && (
        <label className="mt-3 block text-sm">
          Local playlist
          <select
            className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2"
            value={selectedIndex}
            onChange={(event) => {
              const index = Number(event.target.value)
              if (index === selectedIndex) return
              const file = files[index]
              setSelectedIndex(index)
              setSource({ file, url: URL.createObjectURL(file) })
              setError('')
            }}
          >
            {files.map((file, index) => <option key={index} value={index}>{file.name}</option>)}
          </select>
        </label>
      )}
      {source && source.file === selectedFile && (
        <video
          key={source.url}
          src={source.url}
          aria-label={source.file.name}
          controls
          playsInline
          preload="metadata"
          className="mt-3 max-h-[60vh] w-full max-w-4xl rounded-lg bg-black"
          onError={() => setError('This file could not be played. Try an MP4 or WebM encoded for your browser.')}
        />
      )}
      {source && (
        <button
          type="button"
          className="mt-2 text-sm underline"
          onClick={() => {
            setFiles([])
            setSelectedIndex(0)
            setSource(null)
            setError('')
          }}
        >
          Clear playlist
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-error">{error}</p>}
    </div>
  )
}
