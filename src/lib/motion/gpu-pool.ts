export type GpuPoolQuality = 'full' | 'balanced' | 'static'

interface GpuSlotEntry {
  token: number
  id: string
  onEvict?: () => void
}

let nextSlotToken = 1
const activeSlots: GpuSlotEntry[] = []

function getMaxConcurrent(quality: GpuPoolQuality): number {
  if (quality === 'full') return 2
  if (quality === 'balanced') return 1
  return 0
}

/**
 * Bounded WebGL / GPU context concurrency pool (MOTION-000249).
 * Enforces `maxConcurrent = quality === 'full' ? 2 : quality === 'balanced' ? 1 : 0`
 * with FIFO eviction callbacks so no route ever hits WebGL context exhaustion.
 */
export function acquireGpuSlot(
  id: string,
  quality: GpuPoolQuality,
  onEvict?: () => void,
): () => void {
  const maxConcurrent = getMaxConcurrent(quality)

  if (maxConcurrent <= 0) {
    while (activeSlots.length > 0) {
      const evicted = activeSlots.shift()
      if (evicted?.onEvict) {
        try {
          evicted.onEvict()
        } catch {
          // Never allow an eviction callback to break pool accounting
        }
      }
    }
    return () => {}
  }

  while (activeSlots.length >= maxConcurrent) {
    const evicted = activeSlots.shift()
    if (evicted?.onEvict) {
      try {
        evicted.onEvict()
      } catch {
        // Never allow an eviction callback to break pool accounting
      }
    }
  }

  const token = nextSlotToken++
  activeSlots.push({ token, id, onEvict })

  let released = false
  return () => {
    if (released) return
    released = true
    const idx = activeSlots.findIndex((slot) => slot.token === token)
    if (idx !== -1) {
      activeSlots.splice(idx, 1)
    }
  }
}

export function getActiveGpuSlotCount(): number {
  return activeSlots.length
}
