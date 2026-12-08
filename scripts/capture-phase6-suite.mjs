#!/usr/bin/env node
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    window.localStorage.setItem('omni-theme', t)
    document.documentElement.classList.toggle('dark', t === 'dark')
    document.documentElement.style.colorScheme = t
    window.dispatchEvent(new StorageEvent('storage', { key: 'omni-theme', newValue: t }))
  }, theme)
  await page.waitForTimeout(200)
}

async function main() {
  const outDir = resolve(process.cwd(), 'docs/redesign/screenshots/phase6-after')
  mkdirSync(outDir, { recursive: true })
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
  let session = null
  let count = 0

  const snap = async (page, filename) => {
    await page.screenshot({ path: resolve(outDir, filename), fullPage: false })
    count++
    console.log(`Captured: ${filename}`)
  }

  try {
    session = await createSessionContext(browser, 'ownerAdmin', { viewport: { width: 1440, height: 900 } })
    const page = await session.context.newPage()

    // 1. Research Home (dark & light)
    await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await setTheme(page, 'dark')
    await snap(page, 'research-home__1440x900__dark.png')
    await setTheme(page, 'light')
    await snap(page, 'research-home__1440x900__light.png')

    // 2. Improve Question Strategist Panel
    await setTheme(page, 'dark')
    await page.locator('#topic').fill('Artificial intelligence')
    await page.getByRole('button', { name: /Improve question/i }).click()
    await page.waitForSelector('text=Research Strategist', { timeout: 15000 })
    await page.waitForSelector('text=Refined Research Question', { timeout: 15000 })
    await page.waitForTimeout(250)
    await snap(page, 'improve-question-panel__1440x900__dark.png')

    // 3. In-App Browser Home
    await page.getByRole('button', { name: /^Browser$/i }).click()
    await page.waitForSelector('text=Browse live webpages inside OmniAI', { timeout: 15000 })
    await page.waitForTimeout(250)
    await snap(page, 'browser-home__1440x900__dark.png')

    // 4. Live Webpage in In-App Browser (https://example.com) + Diagnostics Strip + Multi-tab
    const omnibox = page.getByLabel('Browser address and search bar')
    await omnibox.fill('https://example.com')
    await omnibox.press('Enter')
    await page.waitForSelector('canvas[width="1280"]', { timeout: 25000 })
    await page.getByRole('button', { name: 'Toggle performance telemetry' }).click()
    await page.waitForFunction(() => {
      const c = document.querySelector('canvas[width="1280"]')
      if (!c) return false
      const ctx = c.getContext('2d')
      if (!ctx) return false
      const px = ctx.getImageData(400, 400, 1, 1).data
      return px[0] > 30 || px[1] > 30 || px[2] > 30
    }, { timeout: 15000 })
    await page.waitForTimeout(300)
    await snap(page, 'browser-live-webpage__1440x900__dark.png')

    // Open a 2nd tab
    await page.getByRole('button', { name: 'New browser tab' }).click()
    await page.waitForTimeout(400)
    await snap(page, 'browser-multitab__1440x900__dark.png')

    // Mobile Browser (390x844)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(250)
    await snap(page, 'browser-live__390x844__dark.png')

    console.log(`\nCaptured ${count} Phase 6 screenshots in ${outDir}`)
  } finally {
    if (session) await session.cleanup().catch(() => {})
    await browser.close().catch(() => {})
    await cleanupAll().catch(() => {})
  }
}

main().catch((err) => { console.error(err); process.exit(1) })
