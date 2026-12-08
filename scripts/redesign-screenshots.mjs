#!/usr/bin/env node
/**
 * Authenticated Playwright screenshot capture for OmniAI Studio redesign QA.
 * Uses the existing test auth helper (ownerAdmin) — never bypasses auth.
 *
 * Usage:
 *   node --env-file=.env.local --conditions=react-server --experimental-strip-types \
 *     scripts/redesign-screenshots.mjs --dir=before [--only=all|overview|admin|protected] [--hover]
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

function parseArgs(argv) {
  const opts = { dir: 'before', only: 'all', hover: false }
  for (const arg of argv) {
    if (arg.startsWith('--dir=')) opts.dir = arg.slice('--dir='.length).trim()
    else if (arg.startsWith('--only=')) opts.only = arg.slice('--only='.length).trim()
    else if (arg === '--hover') opts.hover = true
  }
  return opts
}

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '960x1000-split', width: 960, height: 1000 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
]

const ADMIN_SUBROUTES = [
  'analytics',
  'usage',
  'health',
  'users',
  'guests',
  'rbac',
  'support',
  'plans',
  'subscriptions',
  'billing',
  'models',
  'providers',
  'image-sources',
  'feature-flags',
  'notifications',
  'audit',
  'audit-logs',
  'security',
  'settings',
]

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    window.localStorage.setItem('omni-theme', t)
    document.documentElement.classList.toggle('dark', t === 'dark')
    document.documentElement.style.colorScheme = t
    window.dispatchEvent(new StorageEvent('storage', { key: 'omni-theme', newValue: t }))
  }, theme)
  await page.waitForTimeout(180)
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
  const opts = parseArgs(process.argv.slice(2))
  const outDir = resolve(process.cwd(), 'docs/redesign/screenshots', opts.dir)
  mkdirSync(outDir, { recursive: true })

  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  })

  let session = null
  const results = []

  try {
    session = await createSessionContext(browser, 'ownerAdmin', {
      viewport: { width: 1440, height: 900 },
    })
    const page = await session.context.newPage()

    // Ensure clean expanded sidebar state
    await gotoReady(page, '/workspace')
    await page.evaluate(() => {
      window.localStorage.setItem('omni:sidebar-collapsed', 'false')
      window.localStorage.setItem('omni:admin-sidebar-collapsed', 'false')
    })

    // 1. Overview & Chat
    if (opts.only === 'all' || opts.only === 'overview') {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        const status = await gotoReady(page, '/workspace')
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme)
          const file = `workspace-overview_${vp.name}_${theme}.png`
          await page.screenshot({ path: resolve(outDir, file), fullPage: false })
          results.push({ route: '/workspace', vp: vp.name, theme, status, file })
        }
      }

      // Chat
      await page.setViewportSize({ width: 1440, height: 900 })
      const chatStatus = await gotoReady(page, '/workspace/chat')
      for (const theme of ['dark', 'light']) {
        await setTheme(page, theme)
        const file = `workspace-chat_1440x900_${theme}.png`
        await page.screenshot({ path: resolve(outDir, file), fullPage: false })
        results.push({ route: '/workspace/chat', vp: '1440x900', theme, status: chatStatus, file })
      }
    }

    // 2. Admin Overview + all Admin subroutes
    if (opts.only === 'all' || opts.only === 'admin') {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        const status = await gotoReady(page, '/admin')
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme)
          const file = `admin-overview_${vp.name}_${theme}.png`
          await page.screenshot({ path: resolve(outDir, file), fullPage: false })
          results.push({ route: '/admin', vp: vp.name, theme, status, file })
        }
      }

      await page.setViewportSize({ width: 1440, height: 900 })
      for (const sub of ADMIN_SUBROUTES) {
        const route = `/admin/${sub}`
        const status = await gotoReady(page, route)
        await setTheme(page, 'dark')
        const darkFile = `admin-${sub}_1440x900_dark.png`
        await page.screenshot({ path: resolve(outDir, darkFile), fullPage: false })
        results.push({ route, vp: '1440x900', theme: 'dark', status, file: darkFile })

        if (['users', 'analytics', 'billing', 'models', 'settings'].includes(sub)) {
          await setTheme(page, 'light')
          const lightFile = `admin-${sub}_1440x900_light.png`
          await page.screenshot({ path: resolve(outDir, lightFile), fullPage: false })
          results.push({ route, vp: '1440x900', theme: 'light', status, file: lightFile })
        }
      }
    }

    // 3. Protected routes (pixel reference)
    if (opts.only === 'all' || opts.only === 'protected') {
      await page.setViewportSize({ width: 1440, height: 900 })
      for (const p of [
        { route: '/workspace/media/video-search', slug: 'protected-media-video-search' },
        { route: '/workspace/video/search', slug: 'protected-video-search' },
        { route: '/workspace/media', slug: 'protected-media-studio' },
      ]) {
        const status = await gotoReady(page, p.route)
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme)
          const file = `${p.slug}_1440x900_${theme}.png`
          await page.screenshot({ path: resolve(outDir, file), fullPage: false })
          results.push({ route: p.route, vp: '1440x900', theme, status, file })
        }
      }
    }

    // 4. Optional hover & collapsed sidebar states (for after QA)
    if (opts.hover) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await gotoReady(page, '/workspace')
      await setTheme(page, 'dark')

      // Hover a sidebar nav link
      const mediaLink = page.locator('#workspace-sidebar a[href="/workspace/media"]').first()
      if (await mediaLink.isVisible().catch(() => false)) {
        await mediaLink.hover()
        await page.waitForTimeout(220)
        await page.screenshot({ path: resolve(outDir, 'state-sidebar-hover-media_dark.png') })
      }

      // Hover an Overview tool row
      const researchTool = page.locator('main a[href="/workspace/research"]').first()
      if (await researchTool.isVisible().catch(() => false)) {
        await researchTool.hover()
        await page.waitForTimeout(220)
        await page.screenshot({ path: resolve(outDir, 'state-overview-hover-research_dark.png') })
      }

      // Collapse workspace sidebar
      const collapseBtn = page.getByRole('button', { name: /Collapse sidebar/i }).first()
      if (await collapseBtn.isVisible().catch(() => false)) {
        await collapseBtn.click()
        await page.waitForTimeout(250)
        await page.screenshot({ path: resolve(outDir, 'state-workspace-sidebar-collapsed_dark.png') })
        const expandBtn = page.getByRole('button', { name: /Expand sidebar/i }).first()
        if (await expandBtn.isVisible().catch(() => false)) await expandBtn.click()
      }

      // Admin hover + collapsed
      await gotoReady(page, '/admin')
      await setTheme(page, 'dark')
      const modelsNav = page.locator('#admin-sidebar a[href="/admin/models"]').first()
      if (await modelsNav.isVisible().catch(() => false)) {
        await modelsNav.hover()
        await page.waitForTimeout(220)
        await page.screenshot({ path: resolve(outDir, 'state-admin-sidebar-hover-models_dark.png') })
      }
      const adminCollapseBtn = page.getByRole('button', { name: /Collapse admin sidebar/i }).first()
      if (await adminCollapseBtn.isVisible().catch(() => false)) {
        await adminCollapseBtn.click()
        await page.waitForTimeout(250)
        await page.screenshot({ path: resolve(outDir, 'state-admin-sidebar-collapsed_dark.png') })
      }
    }

    console.log(`Captured ${results.length} screenshots in ${outDir}`)
    const errors = results.filter((r) => r.status >= 400 || r.status === 0)
    if (errors.length > 0) {
      console.warn('Routes with non-2xx/3xx status:', errors)
    }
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
