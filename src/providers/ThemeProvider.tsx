'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { MotionProvider } from '@/providers/MotionProvider'

export type Theme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'omni-theme'

interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

function applyThemeToDom(next: Theme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', next === 'dark')
  root.style.colorScheme = next
}

function canAnimateThemeIris(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  const root = document.documentElement
  if (root.dataset.motionQuality === 'static') return false
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (prefersReduced && root.dataset.motionOverride !== 'full') return false
  return true
}

function runThemeIrisFallback(x: number, y: number, next: Theme) {
  if (typeof document === 'undefined') return
  const overlay = document.createElement('div')
  overlay.setAttribute('aria-hidden', 'true')
  overlay.setAttribute('data-motion-id', 'MOTION-0137')
  const maxR = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '9998',
    pointerEvents: 'none',
    background:
      next === 'dark'
        ? 'radial-gradient(circle at center, rgba(15,23,42,0.32), rgba(15,23,42,0.08))'
        : 'radial-gradient(circle at center, rgba(255,255,255,0.45), rgba(255,255,255,0.1))',
    clipPath: `circle(0px at ${x}px ${y}px)`,
    opacity: '1',
    transition: 'clip-path 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease-out',
  })
  document.body.appendChild(overlay)
  window.requestAnimationFrame(() => {
    overlay.style.clipPath = `circle(${maxR}px at ${x}px ${y}px)`
    overlay.style.opacity = '0'
  })
  window.setTimeout(() => {
    overlay.remove()
  }, 460)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always initialize to 'dark' to match SSR <html className="dark"> in layout.tsx
  // and prevent React 19 hydration mismatches before localStorage is read on mount.
  const [theme, setThemeState] = useState<Theme>('dark')
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  useEffect(() => {
    let initial: Theme = 'dark'
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (isTheme(stored)) {
        initial = stored
      }
    } catch {
      // Ignore storage access errors (e.g., private browsing or restricted contexts)
    }

    applyThemeToDom(initial)
    if (initial !== 'dark') {
      // Sync persisted light preference after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setThemeState(initial)
    }

    const onPointerDown = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY || !isTheme(event.newValue)) return
      applyThemeToDom(event.newValue)
      setThemeState(event.newValue)
    }

    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  const setTheme = useCallback((next: Theme) => {
    const persistAndState = () => {
      setThemeState(next)
      applyThemeToDom(next)
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Ignore storage write errors
      }
    }

    if (!canAnimateThemeIris()) {
      persistAndState()
      return
    }

    const x = lastPointerRef.current.x || window.innerWidth * 0.5
    const y = lastPointerRef.current.y || window.innerHeight * 0.5
    const maxR = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    )

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> }
    }

    if (typeof doc.startViewTransition === 'function') {
      try {
        const vt = doc.startViewTransition(() => {
          persistAndState()
        })
        vt.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`],
              },
              {
                duration: 460,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            )
          })
          .catch(() => {
            // Ignore aborted view transitions on rapid toggles
          })
        return
      } catch {
        // Fall through to radial overlay fallback
      }
    }

    persistAndState()
    runThemeIrisFallback(x, y, next)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }, [theme, setTheme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      <MotionProvider>{children}</MotionProvider>
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) throw new Error('useTheme must be used within a ThemeProvider')
  return context
}
