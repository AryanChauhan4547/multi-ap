'use client'

import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { CSS_EASE, type BaseEffectProps } from '@/lib/motion'

export interface DragAndDropInertiaProps extends BaseEffectProps {
  children: ReactNode
  onMoveUp?: () => void
  onMoveDown?: () => void
  className?: string
}

/**
 * Effect 93 — Drag-and-drop Inertia
 * Tactile velocity-based tilt and spring drop settle for authorized draggable cards.
 */
export function DragAndDropInertia({
  children,
  onMoveUp,
  onMoveDown,
  enabled = true,
  qualityOverride,
  className = '',
}: DragAndDropInertiaProps) {
  const { effectiveQuality } = useMotion()
  const quality = !enabled ? 'static' : qualityOverride ?? effectiveQuality

  const cardRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ active: false, startX: 0, startY: 0, lastX: 0 })
  const [dragging, setDragging] = useState(false)

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (quality === 'static' || (e.target as HTMLElement).closest('button,input,textarea,select,a')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, lastX: e.clientX }
    setDragging(true)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !cardRef.current || quality === 'static') return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    const vx = e.clientX - dragRef.current.lastX
    dragRef.current.lastX = e.clientX
    const rot = Math.max(-5, Math.min(5, vx * 0.35))
    cardRef.current.style.transform = `translate3d(${(dx * 0.25).toFixed(1)}px, ${(dy * 0.25).toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(1.015)`
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    setDragging(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // Ignore
    }
    if (cardRef.current) {
      cardRef.current.style.transform = 'translate3d(0, 0, 0) rotate(0deg) scale(1)'
    }
  }

  return (
    <div
      ref={cardRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      data-effect="drag-and-drop-inertia"
      data-effect-number="93"
      data-quality={quality}
      data-dragging={dragging ? 'true' : 'false'}
      style={{
        transition: dragging || quality === 'static' ? 'none' : `transform 340ms ${CSS_EASE.springSoft}`,
      }}
      className={`relative will-change-transform ${dragging ? 'z-20 cursor-grabbing shadow-lg' : 'cursor-grab'} ${className}`}
    >
      {children}
      {(onMoveUp || onMoveDown) && (
        <div className="mt-2 flex gap-1.5">
          {onMoveUp && (
            <button
              type="button"
              onClick={onMoveUp}
              className="rounded border border-[var(--ds-line)] px-2 py-0.5 text-[10px] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
            >
              Move Up
            </button>
          )}
          {onMoveDown && (
            <button
              type="button"
              onClick={onMoveDown}
              className="rounded border border-[var(--ds-line)] px-2 py-0.5 text-[10px] text-[var(--ds-text-2)] hover:text-[var(--ds-text)]"
            >
              Move Down
            </button>
          )}
        </div>
      )}
    </div>
  )
}
