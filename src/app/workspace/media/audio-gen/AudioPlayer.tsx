'use client'

import { useEffect, useRef, useState } from 'react'
import WaveSurfer from 'wavesurfer.js'
import Hls from 'hls.js'
import { ArrowDownTrayIcon, PlayIcon, PauseIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from '@heroicons/react/24/outline'

interface AudioPlayerProps {
  src: string
  format: 'mp3' | 'wav' | 'ogg' | 'flac' | 'hls'
  metadata?: { duration: number; size: string; bitrate: number }
  onDownload?: () => void
}

export function AudioPlayer({ src, format, metadata, onDownload }: AudioPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const wavesurferRef = useRef<WaveSurfer | null>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    if (!containerRef.current) return

    const ws = WaveSurfer.create({
      container: containerRef.current,
      waveColor: 'rgb(99 102 241)',
      progressColor: 'rgb(79 70 229)',
      cursorColor: 'rgb(99 102 241)',
      barWidth: 2,
      barRadius: 2,
      height: 80,
      url: format === 'hls' ? undefined : src,
      backend: format === 'hls' ? 'MediaElement' : 'WebAudio',
    })

    if (format === 'hls' && Hls.isSupported()) {
      const hls = new Hls()
      hls.loadSource(src)
      hls.attachMedia(ws.getMediaElement()!)
      hls.on(Hls.Events.MANIFEST_PARSED, () => ws.play())
    }

    ws.on('ready', () => setDuration(ws.getDuration()))
    ws.on('audioprocess', () => setCurrentTime(ws.getCurrentTime()))
    ws.on('play', () => setPlaying(true))
    ws.on('pause', () => setPlaying(false))
    ws.on('finish', () => setPlaying(false))

    // Volume changes are handled via signals, not events
    ws.volumeSignal.subscribe((v: number) => { setVolume(v); setMuted(v === 0) })

    wavesurferRef.current = ws
    return () => { ws.destroy(); wavesurferRef.current = null }
  }, [src, format])

  const togglePlay = () => wavesurferRef.current?.playPause()
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current!.getBoundingClientRect()
    const percent = (e.clientX - rect.left) / rect.width
    wavesurferRef.current?.seekTo(percent)
  }
  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value)
    wavesurferRef.current?.setVolume(v)
  }
  const handleMuteToggle = () => wavesurferRef.current?.setMuted(!muted)
  const handleDownload = async () => {
    try {
      const response = await fetch(src)
      const blob = await response.blob()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `omniai-audio-${Date.now()}.${format === 'hls' ? 'mp3' : format}`
      link.click()
      URL.revokeObjectURL(link.href)
    } catch {
      // Only open in new tab if src is a valid http/https URL
      try {
        const url = new URL(src)
        if (url.protocol === 'http:' || url.protocol === 'https:') {
          window.open(src, '_blank', 'noopener,noreferrer')
        }
      } catch {
        // Invalid URL, do nothing
      }
    }
    onDownload?.()
  }

  const formatTime = (t: number) => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div ref={containerRef} className="cursor-pointer select-none" onClick={seek} role="slider" aria-label="Seek" tabIndex={0} />
      <div className="mt-3 flex items-center gap-3">
        <button onClick={togglePlay} className="btn-ghost btn-icon h-10 w-10" aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
        </button>
        <div className="flex-1 flex items-center gap-2 text-sm text-text-secondary">
          <span>{formatTime(currentTime)}</span>
          <span>/</span>
          <span>{formatTime(duration) || '--:--'}</span>
        </div>
        <button onClick={handleMuteToggle} className="btn-ghost btn-icon h-8 w-8" aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <SpeakerXMarkIcon className="h-5 w-5" /> : <SpeakerWaveIcon className="h-5 w-5" />}
        </button>
        <input type="range" min="0" max="1" step="0.1" value={volume} onChange={handleVolumeChange} className="w-24 h-2 accent-primary" aria-label="Volume" />
        {onDownload && (
          <button onClick={handleDownload} className="btn-outline btn-sm gap-1.5">
            <ArrowDownTrayIcon className="h-4 w-4" />
            <span>Download</span>
          </button>
        )}
        {metadata && (
          <span className="text-xs text-text-tertiary ml-auto">
            {format.toUpperCase()} • {metadata.bitrate ? `${Math.round(metadata.bitrate/1000)}kbps` : ''} • {metadata.size}
          </span>
        )}
      </div>
    </div>
  )
}