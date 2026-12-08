'use client'

import { useEffect, type DependencyList, type RefObject } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Flip } from 'gsap/Flip'
import { Draggable } from 'gsap/Draggable'

let pluginsRegistered = false

/**
 * Safely registers official GSAP plugins once on the client.
 * No-ops during SSR to prevent window/document reference errors.
 */
export function ensureGsapPlugins(): boolean {
  if (typeof window === 'undefined') return false
  if (!pluginsRegistered) {
    gsap.registerPlugin(ScrollTrigger, Flip, Draggable)
    gsap.config({ nullTargetWarn: false })
    pluginsRegistered = true
  }
  return true
}

/**
 * React 19 Strict Mode–safe GSAP context hook.
 * Automatically scopes selectors to `scopeRef` and reverts all tweens/ScrollTriggers on cleanup.
 */
export function useGsapContext(
  scopeRef: RefObject<HTMLElement | null>,
  effect: (ctx: gsap.Context) => void | (() => void),
  deps: DependencyList,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled) return
    if (!ensureGsapPlugins()) return
    const scope = scopeRef.current
    if (!scope) return

    let userCleanup: void | (() => void)
    const ctx = gsap.context((self) => {
      userCleanup = effect(self)
    }, scope)

    return () => {
      if (typeof userCleanup === 'function') {
        userCleanup()
      }
      ctx.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, scopeRef, ...deps])
}

export { gsap, ScrollTrigger, Flip, Draggable }
