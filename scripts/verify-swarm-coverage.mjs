import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, PROJECT_ROOT, VIEWPORTS, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, clearRateLimitBuckets, createSessionContext, getDbPool } from '../tests/e2e/redesign/lib/auth.mjs'

const SCREENSHOT_DIR = join(PROJECT_ROOT, 'docs', 'motion', 'screenshots')
const REPORT_PATH = join(PROJECT_ROOT, 'docs', 'motion', 'swarm-coverage-verification.json')

mkdirSync(SCREENSHOT_DIR, { recursive: true })

async function measureFps(page, ms = 600) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const start = performance.now()
        const deltas = []
        let prev = start
        const tick = (now) => {
          deltas.push(now - prev)
          prev = now
          if (now - start < duration) requestAnimationFrame(tick)
          else {
            const valid = deltas.slice(1)
            const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 16.67
            resolve({ fps: Math.round(1000 / Math.max(1, avg)), avgFrameMs: Number(avg.toFixed(2)) })
          }
        }
        requestAnimationFrame(tick)
      }),
    ms,
  )
}

async function inspectRoute(page, route, screenshotName) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForTimeout(700)

  const snapshot = await page.evaluate(() => {
    const effects = [...new Set([...document.querySelectorAll('[data-effect]')].map((el) => el.getAttribute('data-effect')))]
    const motionIds = [...new Set([...document.querySelectorAll('[data-motion-id]')].map((el) => el.getAttribute('data-motion-id')))]
    const canvasCount = document.querySelectorAll('canvas').length
    const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
    return {
      url: window.location.pathname,
      effectCount: effects.length,
      motionIdCount: motionIds.length,
      canvasCount,
      effects,
      motionIds,
      overflowPx,
    }
  })

  if (screenshotName) {
    await page.screenshot({ path: join(SCREENSHOT_DIR, screenshotName) })
  }
  return snapshot
}

async function main() {
  // Clear only local test IP guest rate-limit bucket before auditing /guest (production limits untouched)
  try {
    await clearRateLimitBuckets([
      ['guest-session', '127.0.0.1'],
      ['guest-session', '::1'],
      ['guest-chat', '127.0.0.1'],
    ])
  } catch {
    // ignore if bucket absent
  }

  const browser = await chromium.launch({
    executablePath: resolveChromiumExecutable(),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  const report = {
    verifiedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    routes: {},
    responsive: {},
    reducedMotionAudit: {},
    interactions: {},
    fpsSamples: {},
    errors: [],
  }

  try {
    // 1. Public & Auth routes (8 routes)
    const pubCtx = await browser.newContext({ viewport: VIEWPORTS.desktop })
    const pubPage = await pubCtx.newPage()
    pubPage.on('pageerror', (e) => report.errors.push(`public pageerror: ${e.message}`))
    pubPage.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('429')) {
        report.errors.push(`public console: ${m.text()}`)
      }
    })

    report.routes['/'] = await inspectRoute(pubPage, '/')
    report.fpsSamples['/'] = await measureFps(pubPage)
    report.routes['/guest'] = await inspectRoute(pubPage, '/guest')
    report.routes['/auth/signin'] = await inspectRoute(pubPage, '/auth/signin')
    report.routes['/auth/register'] = await inspectRoute(pubPage, '/auth/register')
    report.routes['/auth/forgot-password'] = await inspectRoute(pubPage, '/auth/forgot-password')
    report.routes['/auth/reset-password'] = await inspectRoute(pubPage, '/auth/reset-password')
    report.routes['/auth/verify-email'] = await inspectRoute(pubPage, '/auth/verify-email')
    await pubCtx.close()

    // 2. Authenticated Workspace + Billing + Complete Admin Suite (37 routes -> 45 total!)
    const session = await createSessionContext(browser, 'ownerAdmin', { viewport: VIEWPORTS.desktop })
    const page = await session.context.newPage()
    page.on('pageerror', (e) => report.errors.push(`ws pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('429')) report.errors.push(`ws console: ${m.text()}`)
    })

    const wsRoutes = [
      { path: '/billing', shot: null },
      { path: '/workspace', shot: null },
      { path: '/workspace/chat', shot: 'batch5-chat-gpu.png' },
      { path: '/workspace/ai-studio', shot: 'batch7-ai-studio-gyroid.png' },
      { path: '/workspace/research', shot: 'batch5-research-gpu.png' },
      { path: '/workspace/media', shot: 'batch5-media-fluid.png' },
      { path: '/workspace/media?tab=image-search', shot: null },
      { path: '/workspace/media?tab=video-search', shot: null },
      { path: '/workspace/media/image-gen', shot: null },
      { path: '/workspace/media/video-search', shot: null },
      { path: '/workspace/video/search', shot: null },
      { path: '/workspace/media/intelligence', shot: 'batch6-media-intelligence.png' },
      { path: '/workspace/projects', shot: 'batch5-projects-optical.png' },
      { path: '/workspace/knowledge', shot: null },
      { path: '/workspace/data-lab', shot: 'batch7-data-lab-fieldlines.png' },
      { path: '/workspace/agents', shot: null },
      { path: '/workspace/workflows', shot: null },
      { path: '/workspace/history', shot: 'batch7-history-crystal.png' },
      { path: '/workspace/usage', shot: null },
      { path: '/workspace/premium', shot: 'batch7-premium-foil.png' },
      { path: '/workspace/settings', shot: null },
      { path: '/workspace/image', shot: null },
      { path: '/workspace/model-lab', shot: null },
      { path: '/workspace/prompt-studio', shot: null },
      { path: '/workspace/store', shot: null },
      { path: '/admin', shot: null },
      { path: '/admin/users', shot: null },
      { path: `/admin/users/${session.userId}`, shot: null },
      { path: '/admin/analytics', shot: null },
      { path: '/admin/audit', shot: null },
      { path: '/admin/billing', shot: null },
      { path: '/admin/feature-flags', shot: 'batch6-admin-flags.png' },
      { path: '/admin/guests', shot: null },
      { path: '/admin/health', shot: null },
      { path: '/admin/image-sources', shot: null },
      { path: '/admin/models', shot: null },
      { path: '/admin/notifications', shot: null },
      { path: '/admin/plans', shot: null },
      { path: '/admin/providers', shot: null },
      { path: '/admin/rbac', shot: null },
      { path: '/admin/settings', shot: null },
      { path: '/admin/subscriptions', shot: null },
      { path: '/admin/support', shot: null },
      { path: '/admin/usage', shot: null },
    ]

    for (const item of wsRoutes) {
      report.routes[item.path] = await inspectRoute(page, item.path, item.shot)
    }

    for (const fpsRoute of [
      '/workspace/chat',
      '/workspace/ai-studio',
      '/workspace/data-lab',
      '/workspace/media',
      '/workspace/media/intelligence',
    ]) {
      await page.goto(`${BASE_URL}${fpsRoute}`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(500)
      report.fpsSamples[fpsRoute] = await measureFps(page)
    }

    // Interactive check 1: Model Switcher open/close + Motion Router tag on /workspace/chat
    await page.goto(`${BASE_URL}/workspace/chat`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(700)
    const modelBtn = page.locator('button[aria-haspopup="listbox"][aria-label^="Preferred model"]').first()
    let modelOpened = false
    let modelClosed = false
    if (await modelBtn.isVisible()) {
      await modelBtn.click()
      await page.waitForTimeout(300)
      modelOpened = await page.locator('[role="listbox"][aria-label="Preferred model"]').isVisible()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
      modelClosed = !(await page.locator('[role="listbox"][aria-label="Preferred model"]').isVisible())
    }
    const routerTag = await page.locator('[data-motion-router="MOTION-000248"]').count()

    // Interactive check 2: Command Palette open/close on /workspace
    await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(500)
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
    await page.waitForTimeout(350)
    const cmdPaletteOpened = await page.locator('[role="listbox"][aria-label="Command palette results"]').isVisible()
    await page.keyboard.press('Escape')
    await page.waitForTimeout(350)
    const cmdPaletteClosed = !(await page.locator('[role="listbox"][aria-label="Command palette results"]').isVisible())

    // Interactive check 3: Agents category pill switch
    await page.goto(`${BASE_URL}/workspace/agents`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(500)
    let agentsCategorySwitched = false
    const codingTab = page.locator('button', { hasText: 'Coding' }).first()
    if (await codingTab.isVisible()) {
      await codingTab.click()
      await page.waitForTimeout(250)
      agentsCategorySwitched = true
    }

    // Interactive check 4: Research modes (Deep Research + Online Search + In-App Browser Start Page)
    await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(600)
    const researchDeepMounted = (await page.locator('[data-motion-id="MOTION-000447"]').count()) > 0
    const onlineTab = page.locator('button', { hasText: 'Online Search' }).first()
    let researchOnlineSwitched = false
    if (await onlineTab.isVisible()) {
      await onlineTab.click()
      await page.waitForTimeout(350)
      researchOnlineSwitched = true
    }
    const browserTab = page.locator('button', { hasText: 'Browser' }).first()
    let researchBrowserMounted = false
    if (await browserTab.isVisible()) {
      await browserTab.click()
      await page.locator('[data-motion-id="MOTION-000449"]').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
      researchBrowserMounted = (await page.locator('[data-motion-id="MOTION-000449"]').count()) > 0
    }

    const adminCanvasRoutes = Object.entries(report.routes)
      .filter(([route, info]) => route.startsWith('/admin') && (info.canvasCount ?? 0) > 0)
      .map(([route, info]) => `${route}:${info.canvasCount}`)

    report.interactions = {
      modelOpened,
      modelClosed,
      cmdPaletteOpened,
      cmdPaletteClosed,
      agentsCategorySwitched,
      researchDeepMounted,
      researchOnlineSwitched,
      researchBrowserMounted,
      motionRouterMounted: routerTag > 0,
      chatGpuMounted: (report.routes['/workspace/chat']?.motionIds ?? []).includes('MOTION-000218'),
      researchGpuMounted: (report.routes['/workspace/research']?.motionIds ?? []).includes('MOTION-000233'),
      mediaFluidMounted: (report.routes['/workspace/media']?.motionIds ?? []).includes('MOTION-000238'),
      mediaImageSearchMotionMounted: (report.routes['/workspace/media?tab=image-search']?.motionIds ?? []).includes('MOTION-000445'),
      mediaVideoSearchMotionMounted: (report.routes['/workspace/media?tab=video-search']?.motionIds ?? []).includes('MOTION-000445'),
      mediaIntelligenceProceduralMounted:
        (report.routes['/workspace/media/intelligence']?.motionIds ?? []).includes('MOTION-000251') &&
        (report.routes['/workspace/media/intelligence']?.motionIds ?? []).includes('MOTION-000296'),
      projectsOpticalMounted: (report.routes['/workspace/projects']?.motionIds ?? []).includes('MOTION-000240'),
      aiStudioGyroidMounted: (report.routes['/workspace/ai-studio']?.motionIds ?? []).includes('MOTION-000397'),
      dataLabFieldlinesMounted: (report.routes['/workspace/data-lab']?.motionIds ?? []).includes('MOTION-000399'),
      historyCrystalMounted: (report.routes['/workspace/history']?.motionIds ?? []).includes('MOTION-000401'),
      usageQuantumMounted: (report.routes['/workspace/usage']?.motionIds ?? []).includes('MOTION-000403'),
      premiumFoilMounted: (report.routes['/workspace/premium']?.motionIds ?? []).includes('MOTION-000405'),
      registerMotionMounted: (report.routes['/auth/register']?.motionIds ?? []).includes('MOTION-000201'),
      forgotMotionMounted: (report.routes['/auth/forgot-password']?.motionIds ?? []).includes('MOTION-000202'),
      adminUsersMotionMounted: (report.routes['/admin/users']?.motionIds ?? []).includes('MOTION-000250'),
      adminFlagsMotionMounted:
        (report.routes['/admin/feature-flags']?.motionIds ?? []).includes('MOTION-000311') &&
        (report.routes['/admin/feature-flags']?.motionIds ?? []).includes('MOTION-000312'),
      adminZeroWebglCanvases: adminCanvasRoutes.length === 0,
      adminCanvasRoutes,
    }

    // 3. Multi-Viewport Responsive Audit (Tablet 768x1024 & Mobile 390x844) + Dock Clipping Check
    const responsiveViewports = [
      { name: 'tablet', viewport: { width: 768, height: 1024 }, shot: 'batch7-tablet-landing.png' },
      { name: 'mobile', viewport: { width: 390, height: 844 }, shot: 'batch7-mobile-landing.png' },
    ]
    const responsiveRoutes = ['/', '/guest', '/workspace', '/workspace/chat', '/workspace/media?tab=image-search']

    for (const vp of responsiveViewports) {
      await page.setViewportSize(vp.viewport)
      report.responsive[vp.name] = {}
      for (const r of responsiveRoutes) {
        const snap = await inspectRoute(page, r, null)
        let dockClippedCount = 0
        if (r === '/') {
          await page.locator('#security').scrollIntoViewIfNeeded()
          await page.waitForTimeout(400)
          dockClippedCount = await page.evaluate(() => {
            const items = [...document.querySelectorAll('[data-effect="dock-magnification"] a, [data-effect="dock-magnification"] button')]
            return items.filter((el) => {
              const rect = el.getBoundingClientRect()
              return rect.left < -1 || rect.right > window.innerWidth + 1
            }).length
          })
          await page.screenshot({ path: join(SCREENSHOT_DIR, vp.shot) })
        }
        report.responsive[vp.name][r] = {
          overflowPx: snap.overflowPx,
          dockClippedCount,
        }
      }
    }

    // 4. OS Reduced-Motion Safety Audit (even with localStorage preference = 'full')
    const rmSession = await createSessionContext(browser, 'ownerAdmin', {
      viewport: VIEWPORTS.desktop,
    })
    await rmSession.context.addInitScript(() => {
      window.localStorage.setItem('omniai-motion-v2-migrated', '1')
      window.localStorage.setItem('omniai-motion-preference', 'full')
    })
    const rmPage = await rmSession.context.newPage()
    await rmPage.emulateMedia({ reducedMotion: 'reduce' })
    for (const r of ['/', '/workspace']) {
      await rmPage.goto(`${BASE_URL}${r}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await rmPage.waitForTimeout(500)
      report.reducedMotionAudit[r] = await rmPage.evaluate(() => ({
        motionQuality: document.documentElement.dataset.motionQuality ?? null,
        motionOverride: document.documentElement.dataset.motionOverride ?? null,
        hasBypassButton: Boolean(
          document.querySelector('[data-reduced-motion-notice]')?.textContent?.includes('Enable Animations'),
        ),
      }))
    }
    await rmSession.context.close()

    await session.context.close()
  } finally {
    await browser.close()
    await cleanupAll()
    await getDbPool().end()
  }

  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2))
  const desktopMaxOverflow = Math.max(...Object.values(report.routes).map((r) => r.overflowPx ?? 0))
  const responsiveOverflows = Object.values(report.responsive).flatMap((vpMap) =>
    Object.values(vpMap).map((v) => v.overflowPx ?? 0),
  )
  const dockClippedTotal = Object.values(report.responsive).flatMap((vpMap) =>
    Object.values(vpMap).map((v) => v.dockClippedCount ?? 0),
  ).reduce((a, b) => a + b, 0)
  const maxOverflow = Math.max(desktopMaxOverflow, ...responsiveOverflows, 0)
  console.log(
    JSON.stringify(
      {
        routesChecked: Object.keys(report.routes).length,
        maxOverflowPx: maxOverflow,
        dockClippedTotal,
        reducedMotionAudit: report.reducedMotionAudit,
        errors: report.errors,
        interactions: report.interactions,
        fpsSamples: report.fpsSamples,
      },
      null,
      2,
    ),
  )

  if (report.errors.length > 0) {
    throw new Error(`Console/page errors across routes: ${report.errors.join('; ')}`)
  }
  if (maxOverflow > 0) {
    throw new Error(`Horizontal overflow detected: ${maxOverflow}px`)
  }
  if (dockClippedTotal > 0) {
    throw new Error(`Quick dock clipping detected: ${dockClippedTotal} clipped items`)
  }
  for (const [rmRoute, rm] of Object.entries(report.reducedMotionAudit)) {
    if (rm.motionQuality !== 'static' || rm.motionOverride !== null || rm.hasBypassButton) {
      throw new Error(`OS reduced-motion safety failed on ${rmRoute}: ${JSON.stringify(rm)}`)
    }
  }
  if (
    !report.interactions.modelOpened ||
    !report.interactions.modelClosed ||
    !report.interactions.cmdPaletteOpened ||
    !report.interactions.cmdPaletteClosed ||
    !report.interactions.motionRouterMounted ||
    !report.interactions.mediaIntelligenceProceduralMounted ||
    !report.interactions.aiStudioGyroidMounted ||
    !report.interactions.dataLabFieldlinesMounted ||
    !report.interactions.historyCrystalMounted ||
    !report.interactions.usageQuantumMounted ||
    !report.interactions.premiumFoilMounted ||
    !report.interactions.adminFlagsMotionMounted ||
    !report.interactions.adminZeroWebglCanvases
  ) {
    throw new Error(`Core interactions failed: ${JSON.stringify(report.interactions)}`)
  }
  console.log('BATCH7_FULL_MULTI_VIEWPORT_VERIFICATION_PASSED')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
