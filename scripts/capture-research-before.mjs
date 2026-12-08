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
  const outDir = resolve(process.cwd(), 'docs/redesign/screenshots/research-before')
  mkdirSync(outDir, { recursive: true })
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
  let session = null
  try {
    session = await createSessionContext(browser, 'ownerAdmin', { viewport: { width: 1440, height: 900 } })
    const page = await session.context.newPage()
    await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await page.waitForTimeout(350)

    for (const theme of ['dark', 'light']) {
      await setTheme(page, theme)
      await page.screenshot({ path: resolve(outDir, `research-home__1440x900__${theme}.png`), fullPage: false })
    }

    // Switch to Online Search mode if button exists
    const onlineBtn = page.getByRole('button', { name: /Online Search/i }).first()
    if (await onlineBtn.isVisible().catch(() => false)) {
      await onlineBtn.click()
      await page.waitForTimeout(250)
      for (const theme of ['dark', 'light']) {
        await setTheme(page, theme)
        await page.screenshot({ path: resolve(outDir, `online-search-home__1440x900__${theme}.png`), fullPage: false })
      }
    }

    // Mobile 390x844
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await setTheme(page, 'dark')
    await page.screenshot({ path: resolve(outDir, `research-home__390x844__dark.png`), fullPage: false })

    console.log('Captured research-before screenshots in', outDir)
  } finally {
    if (session) await session.cleanup().catch(() => {})
    await browser.close().catch(() => {})
    await cleanupAll().catch(() => {})
  }
}

main().catch((err) => { console.error(err); process.exit(1) })
