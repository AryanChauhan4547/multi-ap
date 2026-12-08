'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { useElementVisibility } from '../useElementVisibility'
import type { BaseEffectProps } from '@/lib/motion'

export interface ScrollControlledVideoProps extends BaseEffectProps {
  videoSrc?: string
  posterSrc?: string
  caption?: string
}

/**
 * Effect 35 — Scroll-controlled Video
 * Synchronizes an HTML5 video's playback time (or procedural product storyboard canvas when no videoSrc is supplied) to native scroll.
 */
export function ScrollControlledVideo({
  videoSrc,
  posterSrc,
  caption = 'Scroll-synchronized product sequence',
  enabled = true,
  qualityOverride,
  className = '',
}: ScrollControlledVideoProps) {
  const { effectiveQuality, isPageVisible } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality
  const rootRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const isVisible = useElementVisibility(rootRef)

  useEffect(() => {
    if (quality === 'static' || paused || !isVisible || !isPageVisible) return
    const root = rootRef.current
    if (!root) return
    let rafId = 0

    const drawProceduralFrame = (p: number) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const rect = root.getBoundingClientRect()
      const w = Math.max(1, Math.floor(rect.width))
      const h = Math.max(1, Math.floor(rect.height))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }

      const isDark = document.documentElement.classList.contains('dark')
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = isDark ? '#0B0C10' : '#F8FAFC'
      ctx.fillRect(0, 0, w, h)

      // 4-stage geometric timeline frame scrubber
      const stageCount = 4
      const margin = 28
      const usableW = Math.max(40, w - margin * 2)
      const activeX = margin + p * usableW

      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(margin, h * 0.5)
      ctx.lineTo(w - margin, h * 0.5)
      ctx.stroke()

      for (let i = 0; i < stageCount; i += 1) {
        const sx = margin + (i / (stageCount - 1)) * usableW
        const dist = Math.abs(activeX - sx) / Math.max(1, usableW)
        const r = Math.max(6, 22 - dist * 42)
        ctx.beginPath()
        ctx.arc(sx, h * 0.5, r, 0, Math.PI * 2)
        ctx.fillStyle = dist < 0.16 ? '#3B82F6' : isDark ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.16)'
        ctx.fill()
      }
    }

    const sync = () => {
      rafId = 0
      const rect = root.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const p = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height)))

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`
      }

      const vid = videoRef.current
      if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
        vid.currentTime = p * vid.duration
      } else {
        drawProceduralFrame(p)
      }
    }

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(sync)
    }

    sync()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [isPageVisible, isVisible, paused, quality])

  return (
    <div
      ref={rootRef}
      data-effect="scroll-controlled-video"
      data-effect-number="35"
      data-quality={quality}
      className={`relative overflow-hidden rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] ${className}`}
    >
      {videoSrc ? (
        <video
          ref={videoRef}
          src={videoSrc}
          poster={posterSrc}
          muted
          playsInline
          preload="metadata"
          className="block h-full w-full object-cover"
        />
      ) : (
        <canvas ref={canvasRef} aria-label={caption} className="block h-48 w-full" />
      )}

      <div className="flex items-center justify-between gap-3 border-t border-[var(--ds-line)] px-4 py-2 text-xs">
        <span className="text-[var(--ds-text-2)]">{caption}</span>
        {quality !== 'static' && (
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            className="rounded border border-[var(--ds-line)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-text)] hover:bg-[var(--ds-hover)]"
          >
            {paused ? 'Resume Scrub' : 'Pause Scrub'}
          </button>
        )}
      </div>

      <div className="h-[2px] w-full bg-[var(--ds-line)]">
        <div
          ref={progressBarRef}
          className="h-full origin-left bg-[var(--ds-accent)] will-change-transform"
          style={{ transform: 'scaleX(0.35)' }}
        />
      </div>
    </div>
  )
}
