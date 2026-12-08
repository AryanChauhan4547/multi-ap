#!/usr/bin/env node
/**
 * Phase 3 verification screenshot capture:
 * - Overview (/workspace) dark & light
 * - Universal Command Palette (Meta+K) open dark & light
 * - Chat (/workspace/chat) dark, light, and 390x844 mobile dark
 * - Image Studio (/workspace/image) dark & light
 * - Usage (/workspace/usage) dark & light
 * - Plans / Billing (/workspace/premium) dark & light
 * - Admin Overview (/admin) dark & light
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

const ROUTES = [
  { slug: 'overview', route: '/workspace' },
  { slug: 'chat', route: '/workspace/chat' },
  { slug: 'image', route: '/workspace/image' },
  { slug: 'usage', route: '/workspace/usage' },
  { slug: 'premium', route: '/workspace/premium' },
  { slug: 'admin', route: '/admin' },
]

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    window.localStorage.setItem('omni-theme', t)
    document.documentElement.classList.toggle('dark', t === 'dark')
    document.documentElement.style.colorScheme = t
    window.dispatchEvent(new StorageEvent('storage', { key: 'omni-theme', newValue: t }))
  }, theme)
  await page.waitForTimeout(200)
}

async function gotoReady(page, path) {
  const res = await page.goto(`${BASE_URL}${path}`, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  })
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  await page.waitForTimeout(350)
  return res ? res.status() : 0
}

async function main() {
  const outDir = resolve(process.cwd(), 'docs/redesign/screenshots/phase3-after')
  mkdirSync(outDir, { recursive: true })

  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  })

  let session = null
  let count = 0

  try {
    session = await createSessionContext(browser, 'ownerAdmin', {
      viewport: { width: 1440, height: 900 },
    })
    const page = await session.context.newPage()
    await gotoReady(page, '/workspace')
    await page.evaluate(() => {
      window.localStorage.setItem('omni:sidebar-collapsed', 'false')
    })

    for (const item of ROUTES) {
      await page.setViewportSize({ width: 1440, height: 900 })
      const status = await gotoReady(page, item.route)
      for (const theme of ['dark', 'light']) {
        await setTheme(page, theme)
        const file = resolve(outDir, `${item.slug}__1440x900__${theme}.png`)
        await page.screenshot({ path: file, fullPage: false })
        count++
        console.log(`[${status}] ${item.slug} (${theme}) -> ${file}`)
      }
    }

    // Open Command Palette (Cmd+K) on /workspace in dark & light
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, '/workspace')
    for (const theme of ['dark', 'light']) {
      await setTheme(page, theme)
      await page.keyboard.press('Meta+k')
      await page.waitForTimeout(260)
      const file = resolve(outDir, `command-palette__1440x900__${theme}.png`)
      await page.screenshot({ path: file, fullPage: false })
      count++
      console.log(`[200] command-palette (${theme}) -> ${file}`)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(160)
    }

    // Mobile Chat (390x844 dark)
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, '/workspace/chat')
    await setTheme(page, 'dark')
    const mobileFile = resolve(outDir, `chat__390x844__dark.png`)
    await page.screenshot({ path: mobileFile, fullPage: false })
    count++
    console.log(`[200] chat mobile (dark) -> ${mobileFile}`)

    console.log(`\nCaptured ${count} Phase 3 screenshots in ${outDir}`)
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
