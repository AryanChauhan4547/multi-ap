#!/usr/bin/env node
/**
 * Measures authenticated TTFB, FCP, LCP, CLS, DOMContentLoaded, and JS transfer
 * on /workspace and /admin via Playwright.
 *
 * Usage:
 *   node --env-file=.env.local --conditions=react-server --experimental-strip-types \
 *     scripts/redesign-benchmark.mjs [--label=before|after]
 */
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

async function measureRoute(context, route, runs = 2) {
  const samples = []
  for (let i = 0; i < runs; i += 1) {
    const page = await context.newPage()
    let jsBytes = 0
    let jsRequests = 0
    page.on('response', async (res) => {
      const ct = res.headers()['content-type'] || ''
      if (ct.includes('javascript') || res.url().endsWith('.js')) {
        jsRequests += 1
        const len = Number(res.headers()['content-length'] || 0)
        if (len > 0) {
          jsBytes += len
        } else {
          const buf = await res.body().catch(() => null)
          if (buf) jsBytes += buf.length
        }
      }
    })

    await page.addInitScript(() => {
      window.__perf = { fcp: null, lcp: null, cls: 0 }
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime
          }
        }).observe({ type: 'paint', buffered: true })
        new PerformanceObserver((list) => {
          const entries = list.getEntries()
          if (entries.length) window.__perf.lcp = entries[entries.length - 1].startTime
        }).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (!e.hadRecentInput) window.__perf.cls += e.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      } catch {}
    })

    const t0 = performance.now()
    const res = await page.goto(`${BASE_URL}${route}`, {
      waitUntil: 'load',
      timeout: 60000,
    })
    await page.waitForTimeout(400)
    const wallMs = performance.now() - t0

    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      return {
        ttfb: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null,
        loadMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
        fcp: window.__perf?.fcp != null ? Math.round(window.__perf.fcp) : null,
        lcp: window.__perf?.lcp != null ? Math.round(window.__perf.lcp) : null,
        cls: Number((window.__perf?.cls || 0).toFixed(4)),
      }
    })

    samples.push({
      run: i + 1,
      status: res ? res.status() : 0,
      wallMs: Math.round(wallMs),
      ...metrics,
      jsRequests,
      jsKB: Math.round(jsBytes / 1024),
    })
    await page.close()
  }
  return samples
}

async function main() {
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  })
  let session = null
  try {
    session = await createSessionContext(browser, 'ownerAdmin', {
      viewport: { width: 1440, height: 900 },
    })
    const out = {
      baseUrl: BASE_URL,
      timestamp: new Date().toISOString(),
      routes: {},
    }
    for (const route of ['/workspace', '/admin']) {
      out.routes[route] = await measureRoute(session.context, route, 2)
    }
    console.log(JSON.stringify(out, null, 2))
  } finally {
    if (session) await session.cleanup().catch(() => {})
    await browser.close().catch(() => {})
    await cleanupAll().catch(() => {})
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
