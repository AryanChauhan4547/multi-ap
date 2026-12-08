'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotion } from '@/providers/MotionProvider'

export type PresencePhase = 'entering' | 'entered' | 'exiting' | 'exited'

/**
 * Delayed-unmount presence hook for genuine open & close choreography.
 * - Immediately mounts when `open` turns true (render-phase state derivation, no sync setState in effect).
 * - Transitions `entering` -> `entered` on the next animation frame so CSS/GSAP enter transitions always run.
 * - Keeps mounted during `exiting` for `exitDurationMs` (or 0ms in static mode), cleanly cancelling on rapid re-open.
 */
export function usePresenceState(
  open: boolean,
  exitDurationMs = 220,
): { rendered: boolean; phase: PresencePhase } {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  const effectiveExitMs = isStatic ? 0 : exitDurationMs

  const [prevOpen, setPrevOpen] = useState(open)
  const [rendered, setRendered] = useState(open)
  const [phase, setPhase] = useState<PresencePhase>(open ? 'entered' : 'exited')
  const timerRef = useRef<number>(0)
  const rafRef = useRef<number>(0)

  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setRendered(true)
      setPhase(isStatic ? 'entered' : 'entering')
    } else if (effectiveExitMs <= 0) {
      setRendered(false)
      setPhase('exited')
    } else {
      setPhase('exiting')
    }
  }

  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = 0
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }

    if (open && phase === 'entering') {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setPhase('entered')
        })
      })
    } else if (!open && phase === 'exiting') {
      timerRef.current = window.setTimeout(() => {
        setRendered(false)
        setPhase('exited')
      }, effectiveExitMs)
    }

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current)
        timerRef.current = 0
      }
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
    }
  }, [effectiveExitMs, open, phase])

  return { rendered, phase }
}
