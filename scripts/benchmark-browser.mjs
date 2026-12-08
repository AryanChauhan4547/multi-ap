#!/usr/bin/env node
/**
 * Measures AFTER_CDP_STREAMING performance on a sustained 60 FPS rAF animation:
 * - Initialization time
 * - Sustained CDP Page.startScreencast captured FPS over 2.5 seconds
 * - Non-blocking interact() input latency (wheel + click + type)
 * - Average frame payload KB and RSS memory
 */
import { performance } from 'node:perf_hooks'
import { getBrowserSessionManager } from '../src/lib/browser-session-manager.ts'

async function main() {
  const manager = getBrowserSessionManager()
  const userId = `bench-after-${Date.now()}`
  const tInit0 = performance.now()
  const state = await manager.getSessionState(userId)
  const tabId = state.tabs[0].id
  const initMs = Math.round(performance.now() - tInit0)

  try {
    await manager.navigate(userId, tabId, 'https://example.com')

    // Inject a 60 FPS canvas/DOM animation on the live page to test sustained compositor capture
    const session = manager['sessions'].get(userId)
    const tab = session.tabs.get(tabId)
    await tab.page.evaluate(() => {
      const box = document.createElement('div')
      box.id = 'raf-bench'
      box.style.cssText = 'position:fixed;top:16px;left:16px;width:120px;height:120px;background:#3b82f6;border-radius:12px;'
      document.body.appendChild(box)
      let angle = 0
      function tick() {
        angle = (angle + 6) % 360
        box.style.transform = `translateX(${Math.sin(angle * Math.PI / 180) * 140 + 160}px) rotate(${angle}deg)`
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })

    let frames = 0
    let totalBytes = 0
    let maxCapturedFps = 0
    const tStart = performance.now()
    const unsubscribe = await manager.subscribeScreencast(userId, tabId, 'smooth', (frame) => {
      frames += 1
      totalBytes += Buffer.byteLength(frame.dataBase64, 'base64')
      if (frame.capturedFps > maxCapturedFps) maxCapturedFps = frame.capturedFps
    })

    await new Promise((r) => setTimeout(r, 2500))
    const elapsedSec = (performance.now() - tStart) / 1000
    await unsubscribe()

    // Measure 5 non-blocking wheel/click input calls
    const inputTimes = []
    for (let i = 0; i < 5; i++) {
      const i0 = performance.now()
      await manager.interact(userId, tabId, { type: 'wheel', deltaX: 0, deltaY: 120 })
      inputTimes.push(performance.now() - i0)
    }
    const avgInputMs = inputTimes.reduce((a, b) => a + b, 0) / inputTimes.length
    const rssMb = Math.round(process.memoryUsage().rss / (1024 * 1024))

    console.log(JSON.stringify({
      phase: 'AFTER_CDP_STREAMING',
      initMs,
      sustainedCapturedFps: Number((frames / elapsedSec).toFixed(2)),
      peakInstFps: maxCapturedFps,
      framesInWindow: frames,
      avgInputMs: Number(avgInputMs.toFixed(2)),
      avgFrameKb: frames > 0 ? Number((totalBytes / frames / 1024).toFixed(1)) : 0,
      rssMb,
    }, null, 2))
  } finally {
    await manager.clearProfileData(userId)
    await manager.shutdown()
  }
}

main().catch((err) => { console.error(err); process.exit(1) })
