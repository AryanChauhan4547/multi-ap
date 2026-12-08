import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { TIMEOUTS, VIEWPORTS } from './config.mjs'

export class BaselineGapError extends Error {
  constructor(message) {
    super(message)
    this.name = 'BaselineGapError'
  }
}

export class SkipTestError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SkipTestError'
  }
}

/**
 * Attaches listeners for pageerror, console errors, and unexpected HTTP >= 500 / broken static assets.
 * Never ignores React Hydration mismatches.
 */
export function attachPageMonitors(page, label, opts = {}) {
  const allowedStatuses = new Set(opts.allowedStatuses ?? [])
  const allow5xxPatterns = opts.allow5xxPatterns ?? []
  const pageErrors = []
  const consoleErrors = []
  const httpErrors = []

  const onPageError = (err) => {
    pageErrors.push(`[${label}] (${page.url()}) ${err?.message || String(err)}`)
  }

  const onConsole = (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (/Hydration|did not match|Text content does not match/i.test(text)) {
      consoleErrors.push(`[${label}] HYDRATION: ${text}`)
      return
    }
    const statusMatch = /\bstatus of (4\d\d|5\d\d)\b/.exec(text)
    if (statusMatch && allowedStatuses.has(Number(statusMatch[1]))) {
      return
    }
    consoleErrors.push(`[${label}] ${text}`)
  }

  const onResponse = (res) => {
    const status = res.status()
    const url = res.url()
    if (url.includes('/_next/static/') && status >= 400) {
      httpErrors.push(`[${label}] STATIC ${status} ${url}`)
      return
    }
    if (status >= 500) {
      if (allowedStatuses.has(status)) return
      if (allow5xxPatterns.some((re) => re.test(url))) return
      httpErrors.push(`[${label}] HTTP ${status} ${url}`)
    }
  }

  page.on('pageerror', onPageError)
  page.on('console', onConsole)
  page.on('response', onResponse)

  return {
    getEvents() {
      return { pageErrors: [...pageErrors], consoleErrors: [...consoleErrors], httpErrors: [...httpErrors] }
    },
    assertClean(extraMessage = '') {
      const problems = [...pageErrors, ...consoleErrors, ...httpErrors]
      assert.equal(
        problems.length,
        0,
        `Unexpected runtime/console/HTTP errors${extraMessage ? ` (${extraMessage})` : ''}:\n${problems.join('\n')}`,
      )
    },
    detach() {
      page.off('pageerror', onPageError)
      page.off('console', onConsole)
      page.off('response', onResponse)
    },
  }
}

export async function assertNoHorizontalOverflow(
  page,
  viewports = [VIEWPORTS.desktop, VIEWPORTS.laptop, VIEWPORTS.tablet, VIEWPORTS.mobile],
  tolerancePx = 2,
) {
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.waitForTimeout(150)
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body ? document.body.scrollWidth : 0,
    }))
    const overflow = Math.max(metrics.scrollWidth, metrics.bodyScrollWidth) - metrics.innerWidth
    assert.ok(
      overflow <= tolerancePx,
      `Horizontal overflow at ${vp.name ?? `${vp.width}x${vp.height}`}: scrollWidth=${metrics.scrollWidth}, bodyScrollWidth=${metrics.bodyScrollWidth}, innerWidth=${metrics.innerWidth}`,
    )
  }
}

export async function assertInterFontLoaded(page) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready
    const bodyStyle = getComputedStyle(document.body)
    const fontFamily = bodyStyle.fontFamily
    const interVar = bodyStyle.getPropertyValue('--font-inter').trim()
    const faces = [...document.fonts].map((f) => ({
      family: f.family.replace(/['"]/g, ''),
      status: f.status,
      weight: f.weight,
    }))
    const loadedInter = faces.some((f) => f.family === 'Inter' && f.status === 'loaded')
    return {
      className: document.body.className,
      fontFamily,
      interVar,
      loadedInter,
      fontCount: faces.length,
    }
  })

  assert.match(result.className, /\bfont-sans\b/, `Expected body className to include font-sans, got: ${result.className}`)
  assert.match(result.className, /\bantialiased\b/, `Expected body className to include antialiased, got: ${result.className}`)
  assert.ok(result.interVar.includes('Inter'), `Expected --font-inter CSS variable to contain Inter, got: "${result.interVar}"`)
  assert.match(result.fontFamily, /Inter/i, `Expected computed body fontFamily to include Inter, got: "${result.fontFamily}"`)
  assert.equal(result.loadedInter, true, `Expected document.fonts to have at least one loaded Inter face (total faces=${result.fontCount})`)
  return result
}

export async function assertKeyboardFocusAndEscape(page, triggerLocator, dialogSelector) {
  await triggerLocator.focus()
  const focusedBefore = await page.evaluate(() => document.activeElement?.tagName ?? 'BODY')
  assert.notEqual(focusedBefore, 'BODY', 'Trigger element could not receive keyboard focus')

  await triggerLocator.press('Enter')
  const dialog = page.locator(dialogSelector)
  await dialog.waitFor({ state: 'visible', timeout: TIMEOUTS.action })

  await page.keyboard.press('Tab')
  const activeTag = await page.evaluate(() => document.activeElement?.tagName ?? 'BODY')
  assert.notEqual(activeTag, 'BODY', 'Tab inside dialog should focus an interactive element')

  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden', timeout: TIMEOUTS.action })
}

export class TestReporter {
  constructor(meta = {}) {
    this.meta = meta
    this.results = []
    this.startedAt = Date.now()
  }

  record(entry) {
    this.results.push({
      id: entry.id,
      tier: entry.tier,
      feature: entry.feature,
      title: entry.title,
      status: entry.status,
      durationMs: entry.durationMs ?? 0,
      route: entry.route ?? null,
      role: entry.role ?? null,
      error: entry.error ?? null,
    })
  }

  async runCase(spec, fn) {
    const start = Date.now()
    try {
      const outcome = await fn()
      const status = outcome?.status ?? 'PASS'
      this.record({
        ...spec,
        status,
        durationMs: Date.now() - start,
        error: outcome?.note ?? null,
      })
    } catch (err) {
      const durationMs = Date.now() - start
      if (err instanceof BaselineGapError) {
        this.record({ ...spec, status: 'EXPECTED_BASELINE_GAP', durationMs, error: err.message })
      } else if (err instanceof SkipTestError) {
        this.record({ ...spec, status: 'SKIP', durationMs, error: err.message })
      } else {
        this.record({
          ...spec,
          status: 'FAIL',
          durationMs,
          error: err instanceof Error ? err.stack || err.message : String(err),
        })
      }
    }
  }

  summary() {
    const counts = { PASS: 0, FAIL: 0, SKIP: 0, EXPECTED_BASELINE_GAP: 0 }
    for (const r of this.results) {
      counts[r.status] = (counts[r.status] ?? 0) + 1
    }
    return {
      ...this.meta,
      total: this.results.length,
      durationMs: Date.now() - this.startedAt,
      counts,
      results: this.results,
    }
  }

  printSummary() {
    const sum = this.summary()
    const pad = (s, n) => String(s).slice(0, n).padEnd(n, ' ')
    console.log('\n=== E2E Redesign Suite Summary ===')
    console.log(
      `${pad('ID', 10)} | ${pad('TIER', 4)} | ${pad('STATUS', 21)} | ${pad('MS', 6)} | ${pad('FEATURE', 24)} | TITLE`,
    )
    console.log('-'.repeat(110))
    for (const r of sum.results) {
      console.log(
        `${pad(r.id, 10)} | ${pad(r.tier, 4)} | ${pad(r.status, 21)} | ${pad(r.durationMs, 6)} | ${pad(r.feature, 24)} | ${r.title}`,
      )
      if (r.status === 'FAIL' && r.error) {
        console.log(`   FAIL DETAIL: ${r.error.split('\n')[0]}`)
      } else if (r.status === 'EXPECTED_BASELINE_GAP' && r.error) {
        console.log(`   BASELINE GAP: ${r.error}`)
      }
    }
    console.log('-'.repeat(110))
    console.log(
      `Total: ${sum.total} | PASS: ${sum.counts.PASS} | FAIL: ${sum.counts.FAIL} | EXPECTED_BASELINE_GAP: ${sum.counts.EXPECTED_BASELINE_GAP} | SKIP: ${sum.counts.SKIP} | Duration: ${sum.durationMs}ms\n`,
    )
    return sum
  }

  writeJson(filePath) {
    if (!filePath) return
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, JSON.stringify(this.summary(), null, 2), 'utf8')
  }
}
