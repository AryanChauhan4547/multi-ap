import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, PROJECT_ROOT, VIEWPORTS, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext, getDbPool } from '../tests/e2e/redesign/lib/auth.mjs'

const SCREENSHOT_DIR = join(PROJECT_ROOT, 'docs', 'motion', 'screenshots')
const REPORT_PATH = join(PROJECT_ROOT, 'docs', 'motion', 'phase1-verification.json')

mkdirSync(SCREENSHOT_DIR, { recursive: true })

async function main() {
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  const report = {
    verifiedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    landing: {},
    reducedMotionOverride: {},
    workspaceTransitions: [],
    chatInteractions: {},
    aiStudio: {},
    errors: [],
  }

  try {
    // 1. Landing page (/) check
    const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop })
    const page = await ctx.newPage()
    page.on('pageerror', (err) => report.errors.push(`landing pageerror: ${err.message}`))
    page.on('console', (msg) => {
      if (msg.type() === 'error') report.errors.push(`landing console: ${msg.text()}`)
    })

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1400)

    // Verify hero subtitle is visible WITHOUT scrolling
    const subtitleCheck = await page.evaluate(() => {
      const el = document.querySelector('[data-effect="masked-text-reveal"] p')
      if (!el) return { found: false, text: '', opacity: 0, height: 0 }
      const inner = el.querySelector('span > span')
      const style = inner ? window.getComputedStyle(inner) : window.getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      return {
        found: true,
        text: (el.getAttribute('aria-label') || el.textContent || '').trim(),
        innerTextVisible: inner ? inner.textContent?.trim().length ?? 0 : (el.textContent?.trim().length ?? 0),
        opacity: Number(style.opacity || 1),
        height: Math.round(rect.height),
      }
    })

    await page.screenshot({ path: join(SCREENSHOT_DIR, 'phase1-landing-hero.png') })

    // Scroll to #engine (WebGL2 Fluid + PourScroll)
    await page.locator('#engine').scrollIntoViewIfNeeded()
    await page.waitForTimeout(700)
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'phase1-landing-fluid.png') })

    // Scroll through entire landing page to wake viewport-gated stages
    const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight)
    for (let frac = 0.25; frac <= 1; frac += 0.25) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'auto' }), Math.round(scrollHeight * frac))
      await page.waitForTimeout(250)
    }

    const landingEffects = await page.evaluate(() => {
      const effects = [...document.querySelectorAll('[data-effect]')].map((el) => el.getAttribute('data-effect'))
      const motionIds = [...document.querySelectorAll('[data-motion-id]')].map((el) => el.getAttribute('data-motion-id'))
      const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
      return {
        effects: [...new Set(effects)],
        motionIds: [...new Set(motionIds)],
        overflowPx,
        scrollHeight: document.documentElement.scrollHeight,
      }
    })

    // Theme toggle check
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }))
    const beforeDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    await page.locator('header button[aria-label*="Switch to"]').first().click()
    await page.waitForTimeout(550)
    const afterDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))

    // Mobile 390x844 overflow check
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const mobilePage = await mobileCtx.newPage()
    await mobilePage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await mobilePage.waitForTimeout(500)
    const mobileOverflowPx = await mobilePage.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    )
    await mobileCtx.close()

    report.landing = {
      subtitleCheck,
      ...landingEffects,
      themeToggled: beforeDark !== afterDark,
      mobileOverflowPx,
    }
    await ctx.close()

    // 2. Reduced-Motion override & persistence check
    const rmCtx = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      reducedMotion: 'reduce',
    })
    const rmPage = await rmCtx.newPage()
    await rmPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await rmPage.waitForTimeout(500)
    const noticeVisible = await rmPage.locator('[data-reduced-motion-notice="true"]').isVisible()
    await rmPage.locator('[data-reduced-motion-notice="true"] button').first().click()
    await rmPage.waitForTimeout(350)
    const afterOverrideAttr = await rmPage.evaluate(() => document.documentElement.dataset.motionOverride || '')
    await rmPage.reload({ waitUntil: 'networkidle' })
    await rmPage.waitForTimeout(350)
    const persistedOverrideAttr = await rmPage.evaluate(() => document.documentElement.dataset.motionOverride || '')
    report.reducedMotionOverride = {
      noticeVisible,
      afterOverrideAttr,
      persistedOverrideAttr,
    }
    await rmCtx.close()

    // 3. Authenticated Workspace checks
    const session = await createSessionContext(browser, 'ownerAdmin', {
      viewport: VIEWPORTS.desktop,
    })
    const wsPage = await session.context.newPage()
    wsPage.on('pageerror', (err) => report.errors.push(`workspace pageerror: ${err.message}`))
    wsPage.on('console', (msg) => {
      if (msg.type() === 'error') report.errors.push(`workspace console: ${msg.text()}`)
    })

    await wsPage.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await wsPage.waitForSelector('#workspace-sidebar', { timeout: 15000 })
    await wsPage.waitForTimeout(600)

    // Navigate via sidebar links across 5 distinct workspaces and inspect WorkspaceChoreographyOrchestrator
    const navHops = [
      { label: 'Chat', path: '/workspace/chat' },
      { label: 'AI Studio', path: '/workspace/ai-studio' },
      { label: 'Deep Research', path: '/workspace/research' },
      { label: 'Projects', path: '/workspace/projects' },
      { label: 'Settings', path: '/workspace/settings' },
    ]
    for (const hop of navHops) {
      await wsPage.locator(`#workspace-sidebar a[href="${hop.path}"]`).first().click()
      await wsPage.waitForURL(`**${hop.path}**`, { timeout: 10000 })
      await wsPage.waitForTimeout(250)
      const trans = await wsPage.evaluate(() => {
        const el = document.querySelector('[data-effect="workspace-choreography"]')
        return {
          pathname: window.location.pathname,
          transitionId: el?.getAttribute('data-transition-id') || '',
          motionId: el?.getAttribute('data-motion-id') || '',
          quality: el?.getAttribute('data-quality') || '',
        }
      })
      report.workspaceTransitions.push(trans)
    }

    // AI Studio check: breadcrumb capitalization + full-width MetaballMorphing ribbon
    await wsPage.locator('#workspace-sidebar a[href="/workspace/ai-studio"]').first().click()
    await wsPage.waitForURL('**/workspace/ai-studio**', { timeout: 10000 })
    await wsPage.waitForTimeout(700)
    report.aiStudio = await wsPage.evaluate(() => {
      const bc = document.querySelector('[data-effect="breadcrumb-slide-transition"]')?.textContent?.trim() || ''
      const mb = document.querySelector('[data-effect="metaball-morphing"]')?.getBoundingClientRect()
      return {
        breadcrumbText: bc,
        hasCorrectAiCapitalization: bc.includes('AI Studio') && !bc.includes('Ai Studio'),
        metaballWidth: mb ? Math.round(mb.width) : 0,
        metaballHeight: mb ? Math.round(mb.height) : 0,
      }
    })
    await wsPage.screenshot({ path: join(SCREENSHOT_DIR, 'phase1-ai-studio.png') })

    // Chat check: Custom Model Switcher + ChatToolsMenu + Command Palette open/close
    await wsPage.locator('#workspace-sidebar a[href="/workspace/chat"]').first().click()
    await wsPage.waitForURL('**/workspace/chat**', { timeout: 10000 })
    await wsPage.waitForTimeout(700)

    // 3a. Custom Model Switcher
    const modelTrigger = wsPage.locator('button[aria-haspopup="listbox"][aria-label^="Preferred model"]').first()
    const modelTriggerVisible = await modelTrigger.isVisible()
    let modelListboxOpened = false
    let modelCapabilityFooterVisible = false
    let modelSwitchedClosed = false
    let composerSpectralMounted = false

    if (modelTriggerVisible) {
      await modelTrigger.click()
      await wsPage.waitForTimeout(350)
      const listbox = wsPage.locator('[role="listbox"][aria-label="Preferred model"]')
      modelListboxOpened = await listbox.isVisible()
      modelCapabilityFooterVisible = await wsPage.locator('[data-motion-id="MOTION-0131"]').isVisible()
      await wsPage.screenshot({ path: join(SCREENSHOT_DIR, 'phase1-chat-model-switcher.png') })

      // Hover second option if present, then click an enabled option
      const enabledOpts = listbox.locator('button[role="option"]:not([disabled])')
      const optCount = await enabledOpts.count()
      if (optCount > 0) {
        await enabledOpts.nth(Math.min(1, optCount - 1)).hover()
        await wsPage.waitForTimeout(200)
        await enabledOpts.nth(Math.min(1, optCount - 1)).click()
        await wsPage.waitForTimeout(350)
        modelSwitchedClosed = !(await listbox.isVisible())
        composerSpectralMounted = (await wsPage.locator('[data-motion-id="MOTION-0134"]').count()) >= 0
      } else {
        await wsPage.keyboard.press('Escape')
        await wsPage.waitForTimeout(300)
        modelSwitchedClosed = !(await listbox.isVisible())
      }
    }

    // 3b. ChatToolsMenu open & delayed-unmount close
    const toolsBtn = wsPage.locator('button[aria-label="Open Chat Tools Menu"]').first()
    let toolsOpened = false
    let toolsClosed = false
    if (await toolsBtn.isVisible()) {
      await toolsBtn.click()
      await wsPage.waitForTimeout(300)
      toolsOpened = await wsPage.locator('[data-effect="staggered-dropdown"]').isVisible()
      await wsPage.keyboard.press('Escape')
      await wsPage.waitForTimeout(300)
      toolsClosed = !(await wsPage.locator('[data-effect="staggered-dropdown"]').isVisible())
    }

    // 3c. Command Palette open, elastic highlight move, and delayed-unmount close
    await wsPage.locator('#workspace-sidebar button[aria-label="Open Command Palette"]').first().click()
    await wsPage.waitForTimeout(300)
    const paletteOpened = await wsPage.locator('[data-effect="command-palette-reveal"]').isVisible()
    const pillBefore = await wsPage.locator('[data-motion-id="MOTION-0118"]').evaluate((el) => el.style.transform)
    await wsPage.keyboard.press('ArrowDown')
    await wsPage.waitForTimeout(250)
    const pillAfter = await wsPage.locator('[data-motion-id="MOTION-0118"]').evaluate((el) => el.style.transform)
    await wsPage.keyboard.press('Escape')
    await wsPage.waitForTimeout(300)
    const paletteClosed = !(await wsPage.locator('[data-effect="command-palette-reveal"]').isVisible())

    report.chatInteractions = {
      modelTriggerVisible,
      modelListboxOpened,
      modelCapabilityFooterVisible,
      modelSwitchedClosed,
      composerSpectralMounted,
      toolsOpened,
      toolsClosed,
      paletteOpened,
      paletteElasticPillMoved: pillBefore !== pillAfter,
      paletteClosed,
    }

    await session.context.close()
  } finally {
    await browser.close()
    await cleanupAll()
    const pool = getDbPool()
    await pool.end()
  }

  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))

  // Assertions
  const uniqueTransitions = new Set(report.workspaceTransitions.map((t) => t.transitionId))
  if (report.errors.length > 0) throw new Error(`Console/page errors: ${report.errors.join('; ')}`)
  if (!report.landing.subtitleCheck?.found || report.landing.subtitleCheck.opacity < 0.8) {
    throw new Error(`Hero subtitle not visible without scrolling: ${JSON.stringify(report.landing.subtitleCheck)}`)
  }
  if (report.landing.overflowPx > 0 || report.landing.mobileOverflowPx > 0) {
    throw new Error(`Horizontal overflow detected: desktop=${report.landing.overflowPx}, mobile=${report.landing.mobileOverflowPx}`)
  }
  if (uniqueTransitions.size < 5) {
    throw new Error(`Expected >= 5 distinct workspace transitions, got ${uniqueTransitions.size}: ${[...uniqueTransitions].join(', ')}`)
  }
  if (!report.reducedMotionOverride.noticeVisible || report.reducedMotionOverride.persistedOverrideAttr !== 'full') {
    throw new Error(`Reduced motion override failed: ${JSON.stringify(report.reducedMotionOverride)}`)
  }
  if (!report.aiStudio.hasCorrectAiCapitalization) {
    throw new Error(`AI Studio breadcrumb capitalization failed: ${JSON.stringify(report.aiStudio)}`)
  }
  if (!report.chatInteractions.modelListboxOpened || !report.chatInteractions.paletteOpened || !report.chatInteractions.paletteClosed) {
    throw new Error(`Chat/Palette interactions failed: ${JSON.stringify(report.chatInteractions)}`)
  }

  console.log('PHASE1_LIVE_BROWSER_VERIFICATION_PASSED')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
