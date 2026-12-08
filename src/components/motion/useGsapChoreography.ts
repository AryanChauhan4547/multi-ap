'use client'

import { useEffect, type RefObject } from 'react'
import { useMotion } from '@/providers/MotionProvider'
import { runGsapChoreography, type GsapChoreographyId } from '@/lib/motion/gsap-choreography'

export function useGsapChoreography(
  ref: RefObject<HTMLElement | null>,
  id: GsapChoreographyId,
  options?: { enabled?: boolean; delay?: number },
) {
  const { effectiveQuality } = useMotion()
  const enabled = (options?.enabled ?? true) && effectiveQuality !== 'static'
  const delay = options?.delay ?? 0

  useEffect(() => {
    if (!enabled) return
    return runGsapChoreography(id, ref.current, { disabled: !enabled, delay })
  }, [delay, enabled, id, ref])
}
