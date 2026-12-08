/**
 * Shared ResizeObserver wrapper that defers callbacks into a deduplicated
 * requestAnimationFrame turn, preventing Chrome's
 * "ResizeObserver loop completed with undelivered notifications." warning.
 */
export function observeElementResize(element: Element, onResize: () => void): () => void {
  if (typeof ResizeObserver === 'undefined') {
    return () => {}
  }

  let rafId = 0
  const observer = new ResizeObserver(() => {
    if (rafId) window.cancelAnimationFrame(rafId)
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      onResize()
    })
  })

  observer.observe(element)

  return () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    observer.disconnect()
  }
}
