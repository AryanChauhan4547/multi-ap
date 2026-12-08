#!/usr/bin/env node
/**
 * Captures authenticated Owner screenshots across all internal workspaces
 * (and optional Chat multi-viewport gate) in dark and light modes.
 *
 * Usage:
 *   node --env-file=.env.local --conditions=react-server --experimental-strip-types \
 *     scripts/capture-all-workspaces.mjs --dir=phase2-before|phase2-after [--only=all|chat|workspaces]
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

function parseArgs(argv) {
  const opts = { dir: 'phase2-before', only: 'all' }
  for (const arg of argv) {
    if (arg.startsWith('--dir=')) opts.dir = arg.slice('--dir='.length).trim()
    else if (arg.startsWith('--only=')) opts.only = arg.slice('--only='.length).trim()
  }
  return opts
}

const WORKSPACE_ROUTES = [
  { slug: 'overview', route: '/workspace' },
  { slug: 'chat', route: '/workspace/chat' },
  { slug: 'compare', route: '/workspace/compare' },
  { slug: 'research', route: '/workspace/research' },
  { slug: 'image', route: '/workspace/image' },
  { slug: 'workflows', route: '/workspace/workflows' },
  { slug: 'coding', route: '/workspace/coding' },
  { slug: 'projects', route: '/workspace/projects' },
  { slug: 'knowledge', route: '/workspace/knowledge' },
  { slug: 'data-lab', route: '/workspace/data-lab' },
  { slug: 'agents', route: '/workspace/agents' },
  { slug: 'history', route: '/workspace/history' },
  { slug: 'usage', route: '/workspace/usage' },
  { slug: 'premium', route: '/workspace/premium' },
  { slug: 'settings', route: '/workspace/settings' },
  { slug: 'admin', route: '/admin' },
]

const CHAT_VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '960x1000-split', width: 960, height: 1000 },
  { name: '390x844', width: 390, height: 844 },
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
  let count = 0

  try {
    session = await createSessionContext(browser, 'ownerAdmin', {
      viewport: { width: 1440, height: 900 },
    })
    const page = await session.context.newPage()
    await gotoReady(page, '/workspace')
    await page.evaluate(() => {
      window.localStorage.setItem('omni:sidebar-collapsed', 'false')
      window.localStorage.setItem('omni:admin-sidebar-collapsed', 'false')
    })

    if (opts.only === 'chat' || opts.only === 'all') {
      for (const vp of CHAT_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await gotoReady(page, '/workspace/chat')
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme)
          await page.screenshot({
            path: resolve(outDir, `chat_${vp.name}_${theme}.png`),
            fullPage: false,
          })
          count += 1
        }
      }
    }

    if (opts.only === 'workspaces' || opts.only === 'all') {
      await page.setViewportSize({ width: 1440, height: 900 })
      for (const item of WORKSPACE_ROUTES) {
        if (item.slug === 'chat' && opts.only === 'all') continue
        await gotoReady(page, item.route)
        for (const theme of ['dark', 'light']) {
          await setTheme(page, theme)
          await page.screenshot({
            path: resolve(outDir, `${item.slug}_1440x900_${theme}.png`),
            fullPage: false,
          })
          count += 1
        }
      }
    }

    console.log(`Captured ${count} screenshots in ${outDir}`)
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
