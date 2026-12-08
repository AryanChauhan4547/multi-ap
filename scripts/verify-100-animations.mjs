import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, PROJECT_ROOT, VIEWPORTS, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext, getDbPool } from '../tests/e2e/redesign/lib/auth.mjs'

const SCREENSHOT_DIR = join(PROJECT_ROOT, 'docs', 'motion', 'screenshots')
const REPORT_PATH = join(PROJECT_ROOT, 'docs', 'motion', 'verification-matrix.json')

mkdirSync(SCREENSHOT_DIR, { recursive: true })

async function measureRafMetrics(page, durationMs = 1000) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const start = performance.now()
        const frames = []
        let prev = start
        const tick = (now) => {
          frames.push(now - prev)
          prev = now
          if (now - start < ms) {
            requestAnimationFrame(tick)
          } else {
            const valid = frames.slice(1)
            const avgDelta = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 16.67
            const worstDelta = valid.length ? Math.max(...valid) : 16.67
            resolve({
              fps: Math.round(1000 / Math.max(1, avgDelta)),
              avgFrameMs: Number(avgDelta.toFixed(2)),
              worstFrameMs: Number(worstDelta.toFixed(2)),
              frameCount: valid.length,
            })
          }
        }
        requestAnimationFrame(tick)
      }),
    durationMs,
  )
}

async function collectEffectsSnapshot(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-effect], [data-effect-number]')]
    return els.map((el) => {
      const rect = el.getBoundingClientRect()
      const canvases = el.querySelectorAll('canvas').length
      return {
        effect: el.getAttribute('data-effect') || '',
        number: el.getAttribute('data-effect-number') || '',
        quality: el.getAttribute('data-quality') || '',
        visibleArea: rect.width > 0 && rect.height > 0,
        hasCanvas: canvases > 0 || el.tagName.toLowerCase() === 'canvas',
      }
    })
  })
}

async function sweepInteractionsAndCollectEffects(page, afterLoadCollect) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const vp = page.viewportSize() ?? { width: 1440, height: 900 }

  await page.mouse.move(vp.width * 0.25, vp.height * 0.28, { steps: 5 })
  await page.mouse.move(vp.width * 0.68, vp.height * 0.42, { steps: 5 })

  const steps = Math.min(6, Math.max(2, Math.ceil(height / 750)))
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'auto' }), Math.round((height * i) / steps))
    await page.waitForTimeout(160)
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }))
  await page.waitForTimeout(180)

  const fps = await measureRafMetrics(page, 900)
  const merged = new Map()
  const addAll = (arr) => {
    for (const item of arr) {
      const k = `${item.number}:${item.effect}`
      const prev = merged.get(k)
      if (!prev || (!prev.visibleArea && item.visibleArea)) {
        merged.set(k, item)
      }
    }
  }
  if (afterLoadCollect) addAll(afterLoadCollect)
  addAll(await collectEffectsSnapshot(page))

  const overflowPx = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
  )

  return { fps, effects: [...merged.values()], overflowPx }
}

async function visitAndAudit(page, route, screenshotName, afterLoad) {
  const errors = []
  const consoleErrors = []
  const onPageError = (err) => errors.push(err.message)
  const onConsole = (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  }
  page.on('pageerror', onPageError)
  page.on('console', onConsole)

  let status = 0
  try {
    const resp = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 25_000 })
    status = resp ? resp.status() : 0
    await page.waitForTimeout(550)

    const accumulated = []
    if (afterLoad) {
      await afterLoad(page, accumulated)
      await page.waitForTimeout(250)
    }

    const { fps, effects, overflowPx } = await sweepInteractionsAndCollectEffects(page, accumulated)

    if (screenshotName) {
      await page.screenshot({ path: join(SCREENSHOT_DIR, screenshotName), fullPage: false })
    }

    const forbiddenChecks = await page.evaluate(() => {
      const text = document.body.innerText || ''
      const hasLegacyQualityButtons =
        text.includes('Full Motion') && text.includes('60 FPS desktop effects') && text.includes('Minimal transitions')
      return {
        hasLegacyQualityButtons,
        mentionsCompareModels: text.includes('Compare Models'),
        mentionsCodingWorkspace: text.includes('Coding Workspace'),
      }
    })

    return {
      route,
      finalUrl: page.url(),
      status,
      fps,
      overflowPx,
      effectsCount: effects.length,
      effects,
      forbiddenChecks,
      pageErrors: errors,
      consoleErrors,
    }
  } finally {
    page.off('pageerror', onPageError)
    page.off('console', onConsole)
  }
}

async function main() {
  const executablePath = resolveChromiumExecutable()
  if (!executablePath) {
    throw new Error('Could not find Chromium executable')
  }

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  })

  const matrix = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    publicRoutes: [],
    authenticatedRoutes: [],
    adminRoutes: [],
    reducedMotionCheck: null,
    mobileChecks: [],
    observedEffectNumbers: [],
    missingEffectNumbersInLiveRoutes: [],
    notes: [],
  }

  const seenNumbers = new Set()

  const collect = (audit) => {
    for (const e of audit.effects || []) {
      if (e.number && e.visibleArea) {
        seenNumbers.add(e.number.padStart(2, '0'))
      }
    }
  }

  try {
    // 1. Public Desktop Light & Dark + Auth Sign In
    const pubCtx = await browser.newContext({ viewport: VIEWPORTS.desktop })
    const pubPage = await pubCtx.newPage()

    const landingLight = await visitAndAudit(pubPage, '/', 'landing-light.png', async (p) => {
      await p.evaluate(() => document.documentElement.classList.remove('dark'))
    })
    collect(landingLight)
    matrix.publicRoutes.push(landingLight)

    const landingDark = await visitAndAudit(pubPage, '/', 'landing-dark.png', async (p) => {
      await p.evaluate(() => document.documentElement.classList.add('dark'))
    })
    collect(landingDark)
    matrix.publicRoutes.push(landingDark)

    const signInAudit = await visitAndAudit(pubPage, '/auth/signin', 'auth-signin.png')
    collect(signInAudit)
    matrix.publicRoutes.push(signInAudit)
    await pubCtx.close()

    // 2. Reduced Motion Static Fallback Check
    const rmCtx = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      reducedMotion: 'reduce',
    })
    const rmPage = await rmCtx.newPage()
    const rmAudit = await visitAndAudit(rmPage, '/', null)
    const staticCount = rmAudit.effects.filter((e) => e.quality === 'static').length
    matrix.reducedMotionCheck = {
      route: '/',
      totalEffects: rmAudit.effects.length,
      staticEffects: staticCount,
      passed: rmAudit.effects.length > 0 && staticCount === rmAudit.effects.length,
    }
    await rmCtx.close()

    // 3. Mobile 390x844 Public Check (triggers ExpandingNavigation 71)
    const mobCtx = await browser.newContext({ viewport: VIEWPORTS.mobile, hasTouch: true })
    const mobPage = await mobCtx.newPage()
    const mobLandingAudit = await visitAndAudit(mobPage, '/', 'landing-mobile.png', async (p, acc) => {
      const toggle = p.locator('header button[aria-expanded]').first()
      if (await toggle.isVisible().catch(() => false)) {
        await toggle.click().catch(() => {})
        await p.waitForTimeout(300)
        acc.push(...(await collectEffectsSnapshot(p)))
        await toggle.click().catch(() => {})
      }
    })
    collect(mobLandingAudit)
    matrix.mobileChecks.push({
      route: '/',
      overflowPx: mobLandingAudit.overflowPx,
      fps: mobLandingAudit.fps,
      effectsCount: mobLandingAudit.effectsCount,
      passed: mobLandingAudit.overflowPx === 0,
    })

    // 4. Authenticated Workspaces (isolated DB user linked to active 'pro' plan for realistic 200 OK UI telemetry)
    let authAvailable = false
    try {
      const userSession = await createSessionContext(browser, 'standardUser', {
        authMethod: 'jwt',
        subscribed: true,
        ageConsent: true,
      })
      authAvailable = true
      const pool = getDbPool()
      const proPlanRes = await pool.query(`SELECT id FROM subscription_plans WHERE key = 'pro' AND is_active = true LIMIT 1`)
      if (proPlanRes.rows.length > 0 && userSession.subscriptionInfo?.subscriptionId) {
        await pool.query(`UPDATE subscriptions SET plan_id = $1 WHERE id = $2`, [
          proPlanRes.rows[0].id,
          userSession.subscriptionInfo.subscriptionId,
        ])
      }

      // Mobile /workspace navigation drawer check (triggers MorphingMenuIcon 72 on visible mobile header)
      const cookies = await userSession.context.cookies(BASE_URL)
      await mobCtx.addCookies(cookies)
      const mobWsAudit = await visitAndAudit(mobPage, '/workspace', 'workspace-mobile.png', async (p, acc) => {
        const navBtn = p.getByRole('button', { name: /Open workspace navigation/i }).first()
        if (await navBtn.isVisible().catch(() => false)) {
          await navBtn.click().catch(() => {})
          await p.waitForTimeout(300)
          acc.push(...(await collectEffectsSnapshot(p)))
        }
      })
      collect(mobWsAudit)
      matrix.mobileChecks.push({
        route: '/workspace',
        overflowPx: mobWsAudit.overflowPx,
        fps: mobWsAudit.fps,
        effectsCount: mobWsAudit.effectsCount,
        passed: mobWsAudit.overflowPx === 0,
      })
      await mobCtx.close()

      const page = await userSession.context.newPage()

      const routesToVisit = [
        {
          route: '/workspace',
          shot: 'workspace-overview.png',
          afterLoad: async (p, acc) => {
            await p.keyboard.press('Control+k').catch(() => {})
            await p.waitForTimeout(250)
            let snap = await collectEffectsSnapshot(p)
            if (!snap.some((s) => s.number === '76' && s.visibleArea)) {
              await p.keyboard.press('Meta+k').catch(() => {})
              await p.waitForTimeout(250)
              snap = await collectEffectsSnapshot(p)
            }
            acc.push(...snap)
            await p.keyboard.press('Escape').catch(() => {})
          },
        },
        {
          route: '/workspace/chat',
          shot: 'workspace-chat.png',
          afterLoad: async (p, acc) => {
            const toolsBtn = p.getByRole('button', { name: /Open Chat Tools Menu/i }).first()
            if (await toolsBtn.isVisible().catch(() => false)) {
              await toolsBtn.click().catch(() => {})
              await p.waitForTimeout(300)
              acc.push(...(await collectEffectsSnapshot(p)))
              await p.keyboard.press('Escape').catch(() => {})
            }
          },
        },
        {
          route: '/workspace/ai-studio',
          shot: 'workspace-ai-studio.png',
          afterLoad: async (p, acc) => {
            const promptBox = p.locator('textarea').first()
            if (await promptBox.isVisible().catch(() => false)) {
              await promptBox.fill('Analyze Q4 infrastructure spend for engineering leadership')
              const optBtn = p.getByRole('button', { name: /^Optimize/i }).first()
              if (await optBtn.isVisible().catch(() => false)) {
                await optBtn.click().catch(() => {})
                await p.waitForTimeout(450)
                acc.push(...(await collectEffectsSnapshot(p)))
              }
            }
            for (const label of ['Workflows', 'Orchestration', 'Evaluate']) {
              const btn = p.getByRole('tab', { name: new RegExp(`^${label}$`, 'i') }).first()
              if (await btn.isVisible().catch(() => false)) {
                await btn.click().catch(() => {})
                await p.waitForTimeout(450)
                acc.push(...(await collectEffectsSnapshot(p)))
              }
            }
          },
        },
        {
          route: '/workspace/research',
          shot: 'workspace-research.png',
          afterLoad: async (p, acc) => {
            const tplBtn = p.getByRole('button', { name: /^Tech investigation$/i }).first()
            if (await tplBtn.isVisible().catch(() => false)) {
              await tplBtn.click().catch(() => {})
              await p.waitForTimeout(200)
            }
            const impBtn = p.getByRole('button', { name: /Improve question/i }).first()
            if (await impBtn.isVisible().catch(() => false)) {
              await impBtn.click().catch(() => {})
              await p.waitForTimeout(450)
              acc.push(...(await collectEffectsSnapshot(p)))
            }
          },
        },
        { route: '/workspace/image', shot: 'workspace-image.png' },
        {
          route: '/workspace/media?tab=image-gen',
          shot: 'workspace-media.png',
          afterLoad: async (p, acc) => {
            const btn = p.getByRole('button', { name: /Explore Creative Deck/i }).first()
            if (await btn.isVisible().catch(() => false)) {
              await btn.click().catch(() => {})
              await p.waitForTimeout(650)
              acc.push(...(await collectEffectsSnapshot(p)))
            }
          },
        },
        {
          route: '/workspace/data-lab',
          shot: 'workspace-data-lab.png',
          afterLoad: async (p, acc) => {
            acc.push(...(await collectEffectsSnapshot(p)))
            const sampleBtn = p.getByRole('button', { name: /Try Sample Dataset/i }).first()
            if (await sampleBtn.isVisible().catch(() => false)) {
              await sampleBtn.click().catch(() => {})
              await p.waitForTimeout(450)
              acc.push(...(await collectEffectsSnapshot(p)))
            }
          },
        },
        { route: '/workspace/knowledge', shot: 'workspace-knowledge.png' },
        {
          route: '/workspace/projects',
          shot: 'workspace-projects.png',
          afterLoad: async (p, acc) => {
            await pool.query(
              `INSERT INTO projects (id, user_id, name, description, color, created_at, updated_at)
               VALUES ($1, $2, 'Motion Architecture Study', 'Seeded verification workspace', 'blue', NOW(), NOW())
               ON CONFLICT (id) DO NOTHING`,
              [`e2e_proj_${userSession.userId.slice(-10)}`, userSession.userId],
            )
            await p.reload({ waitUntil: 'domcontentloaded' })
            await p.waitForTimeout(450)
            const firstProjectCard = p.getByRole('heading', { name: 'Motion Architecture Study' }).first()
            if (await firstProjectCard.isVisible().catch(() => false)) {
              await firstProjectCard.click().catch(() => {})
              await p.waitForTimeout(450)
              acc.push(...(await collectEffectsSnapshot(p)))
            }
          },
        },
        { route: '/workspace/agents', shot: 'workspace-agents.png' },
        { route: '/workspace/history', shot: 'workspace-history.png' },
        { route: '/workspace/usage', shot: 'workspace-usage.png' },
        { route: '/workspace/premium', shot: 'workspace-premium.png' },
        {
          route: '/workspace/settings',
          shot: 'workspace-settings.png',
          afterLoad: async (p, acc) => {
            const detailsBtn = p.getByRole('button', { name: /^Details$/i }).first()
            if (await detailsBtn.isVisible().catch(() => false)) {
              await detailsBtn.click().catch(() => {})
              await p.waitForTimeout(250)
              acc.push(...(await collectEffectsSnapshot(p)))
            }
          },
        },
      ]

      for (const spec of routesToVisit) {
        const res = await visitAndAudit(page, spec.route, spec.shot, spec.afterLoad)
        collect(res)
        matrix.authenticatedRoutes.push(res)
      }
      await userSession.cleanup()

      // Delegated Admin check
      const adminSession = await createSessionContext(browser, 'delegatedAdmin', {
        authMethod: 'jwt',
      })
      const adminPage = await adminSession.context.newPage()
      const adminAudit = await visitAndAudit(adminPage, '/admin', 'admin-overview.png')
      collect(adminAudit)
      matrix.adminRoutes.push(adminAudit)
      await adminSession.cleanup()
    } catch (err) {
      matrix.notes.push(`Authenticated DB session error (authAvailable=${authAvailable}): ${err.message}`)
    } finally {
      await cleanupAll().catch(() => {})
      if (!mobPage.isClosed()) await mobCtx.close().catch(() => {})
    }

    const sortedObserved = [...seenNumbers].sort()
    matrix.observedEffectNumbers = sortedObserved
    for (let i = 1; i <= 100; i++) {
      const n = String(i).padStart(2, '0')
      if (!seenNumbers.has(n)) {
        matrix.missingEffectNumbersInLiveRoutes.push(n)
      }
    }

    writeFileSync(REPORT_PATH, JSON.stringify(matrix, null, 2))
    console.log(
      JSON.stringify(
        {
          publicRoutes: matrix.publicRoutes.length,
          authenticatedRoutes: matrix.authenticatedRoutes.length,
          adminRoutes: matrix.adminRoutes.length,
          observedEffectCount: sortedObserved.length,
          missingCount: matrix.missingEffectNumbersInLiveRoutes.length,
          missing: matrix.missingEffectNumbersInLiveRoutes,
          reducedMotionPassed: matrix.reducedMotionCheck?.passed,
          mobileOverflowPx: Math.max(...matrix.mobileChecks.map((m) => m.overflowPx), 0),
          notes: matrix.notes,
        },
        null,
        2,
      ),
    )
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
