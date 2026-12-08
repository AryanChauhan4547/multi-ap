'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'

export interface CinematicSectionTransitionProps {
  activeKey: string
  variant: 'vault-fold' | 'precision-drawer'
  direction?: 1 | -1
  className?: string
  renderContent: (key: string) => ReactNode
}

/**
 * Genuine two-phase closing -> opening choreography wrapper.
 * When `activeKey` changes, plays a crisp exit animation on the outgoing panel
 * before swapping to the incoming panel and playing its symmetrical opening animation.
 * Immediately swaps with zero delay when OS reduced-motion / static mode is active.
 */
export function CinematicSectionTransition({
  activeKey,
  variant,
  direction = 1,
  className = '',
  renderContent,
}: CinematicSectionTransitionProps) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'

  const [renderedKey, setRenderedKey] = useState(activeKey)
  const [phase, setPhase] = useState<'idle' | 'closing' | 'opening'>('idle')
  const [travelDir, setTravelDir] = useState<1 | -1>(direction)
  const timerRef = useRef<number>(0)

  const closeMs = variant === 'vault-fold' ? 165 : 150
  const openMs = variant === 'vault-fold' ? 320 : 280

  useEffect(() => {
    if (activeKey === renderedKey) return
    if (isStatic) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRenderedKey(activeKey)
      setPhase('idle')
      return
    }

    if (timerRef.current) window.clearTimeout(timerRef.current)
    setTravelDir(direction)
    setPhase('closing')

    timerRef.current = window.setTimeout(() => {
      setRenderedKey(activeKey)
      setPhase('opening')
      timerRef.current = window.setTimeout(() => {
        setPhase('idle')
      }, openMs)
    }, closeMs)

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [activeKey, closeMs, direction, isStatic, openMs, renderedKey])

  let animClass = ''
  if (!isStatic) {
    if (variant === 'vault-fold') {
      if (phase === 'closing') animClass = 'omni-vault-close'
      else if (phase === 'opening') animClass = 'omni-vault-open'
    } else {
      if (phase === 'closing') {
        animClass = travelDir >= 0 ? 'omni-drawer-close-down' : 'omni-drawer-close-up'
      } else if (phase === 'opening') {
        animClass = travelDir >= 0 ? 'omni-drawer-open-down' : 'omni-drawer-open-up'
      }
    }
  }

  return (
    <div
      data-transition-variant={variant}
      data-transition-phase={phase}
      className={`[perspective:1100px] ${className}`}
    >
      <div className={`will-change-[transform,opacity] ${animClass}`}>
        {renderContent(renderedKey)}
      </div>
    </div>
  )
}
