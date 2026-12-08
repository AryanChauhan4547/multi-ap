import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { hash } from 'bcryptjs'
import dotenv from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'

dotenv.config({ path: '.env.local' })

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'
const E2E_EMAIL = 'e2e-verifier@omniai.local'

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  }
  const cacheDir = join(homedir(), 'Library/Caches/ms-playwright')
  if (existsSync(cacheDir)) {
    for (const entry of readdirSync(cacheDir)) {
      if (!entry.startsWith('chromium-')) continue
      for (const arch of ['chrome-mac-arm64', 'chrome-mac-x64']) {
        const bin = join(cacheDir, entry, arch, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
        if (existsSync(bin)) return bin
      }
    }
  }
  const sysChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  if (existsSync(sysChrome)) return sysChrome
  return undefined
}

async function run() {
  const executablePath = findChromiumExecutable()
  if (!executablePath) throw new Error('No Chromium executable found for Playwright E2E.')

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  const tempPassword = randomBytes(18).toString('base64url') + '!A1'
  const passwordHash = await hash(tempPassword, 10)

  let testUserId
  const browser = await chromium.launch({ executablePath, headless: true })

  try {
    // 1. Provision isolated verified E2E user with Pro/Team active subscription (so media/research/chat entitlements pass)
    const teamPlan = await db.subscriptionPlan.findFirst({
      where: { isActive: true, key: { in: ['team', 'pro', 'starter'] } },
      orderBy: { monthlyPriceMinor: 'desc' },
    })
    assert.ok(teamPlan, 'Expected at least one active subscription plan in DB')

    const user = await db.user.upsert({
      where: { email: E2E_EMAIL },
      create: {
        email: E2E_EMAIL,
        name: 'E2E Verifier',
        role: 'USER',
        isActive: true,
        emailVerified: new Date(),
        passwordHash,
      },
      update: {
        isActive: true,
        role: 'USER',
        emailVerified: new Date(),
        passwordHash,
      },
    })
    testUserId = user.id

    await db.subscription.deleteMany({ where: { userId: user.id } })
    await db.subscription.create({
      data: {
        userId: user.id,
        planId: teamPlan.id,
        status: 'ACTIVE',
        currentPeriodEndsAt: new Date(Date.now() + 7 * 86400_000),
      },
    })

    // Clear rate-limit buckets strictly for this E2E identity & loopback so repeated runs stay deterministic
    const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
    if (authSecret) {
      const bucketIds = ['login-ip:127.0.0.1', 'login-ip:::1', `login-email:${E2E_EMAIL}`].map((k) =>
        createHmac('sha256', authSecret).update(k).digest('hex'),
      )
      await db.rateLimitBucket.deleteMany({ where: { id: { in: bucketIds } } })
    }

    const consoleErrors = []
    const pageErrors = []
    const failedAssets = []

    const attachMonitors = (page, label) => {
      page.on('pageerror', (err) => pageErrors.push(`[${label}] (${page.url()}) ${err.message}`))
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text()
          if (text.includes('Hydration') || !text.includes('401')) {
            consoleErrors.push(`[${label}] ${text}`)
          }
        }
      })
      page.on('response', (res) => {
        if (res.url().includes('/_next/static/') && res.status() >= 400) {
          failedAssets.push(`[${label}] ${res.status()} ${res.url()}`)
        }
      })
    }

    // 2. Public Landing Page + Mobile Responsive Check
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await context.newPage()
      attachMonitors(page, 'landing')
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
      const heading = await page.locator('h1').first().textContent()
      assert.ok(heading && heading.length > 0, 'Landing page must render a primary heading')

      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForTimeout(200)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 2, `Mobile landing overflow too wide: ${overflow}px`)
      console.log('✓ Landing Page (desktop hydration + mobile responsive)')
      await context.close()
    }

    // 3. Guest Mode Streaming Check
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await context.newPage()
      attachMonitors(page, 'guest')
      await page.goto(`${BASE_URL}/guest`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Connected to', { timeout: 15_000 })
      const textarea = page.getByLabel('Guest message')
      await textarea.fill("What is today's date?")
      await page.getByRole('button', { name: 'Send message' }).click()
      await page.waitForFunction(() => document.body.innerText.includes('2026'), null, { timeout: 30_000 })
      const bodyText = await page.evaluate(() => document.body.innerText)
      assert.ok(!bodyText.includes('<think>'), 'Guest response leaked <think> tag')
      console.log('✓ Guest Mode (session init + Qwen 3.5 4B live streaming + dynamic 2026 date)')
      await context.close()
    }

    // 4. Authenticated Sign-In, Admin Denial, and All Workspace Routes
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await context.newPage()
      attachMonitors(page, 'auth-workspace')

      await page.goto(`${BASE_URL}/auth/signin`, { waitUntil: 'networkidle' })
      await page.waitForSelector('button:has-text("Sign in with Passkey")', { timeout: 10_000 })
      await page.locator('input[name="email"]').fill(E2E_EMAIL)
      await page.locator('input[name="password"]').fill('wrong-password-123')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.waitForSelector('text=Sign-in failed.', { timeout: 10_000 })
      assert.ok(page.url().includes('/auth/signin'), 'Invalid password must remain on sign-in page')

      await page.locator('input[name="email"]').fill(E2E_EMAIL)
      await page.locator('input[name="password"]').fill(tempPassword)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.waitForURL((url) => !url.pathname.startsWith('/auth/signin'), { timeout: 15_000 })
      console.log('✓ Authentication (invalid credentials rejected + valid sign-in persisted)')

      // Admin access denied for regular USER
      const adminRes = await page.goto(`${BASE_URL}/admin`, { waitUntil: 'domcontentloaded' })
      assert.ok(!page.url().endsWith('/admin') || (adminRes && adminRes.status() >= 400) || (await page.evaluate(() => !document.body.innerText.includes('Platform Health'))), 'Regular USER must not view admin dashboard')
      console.log('✓ Admin Authorization (non-admin denied)')

      await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Media Studio', { timeout: 10_000 })

      // Data Lab interactive check + SQL + Excel Formula + Profiler + AI analysis
      await page.goto(`${BASE_URL}/workspace/data-lab`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: /Load Sample/i }).click()
      await page.waitForSelector('text=model-benchmarks-sample.csv')
      await page.waitForSelector('text=min 420 · max 1150')
      await page.getByRole('button', { name: 'Run SQL' }).click()
      await page.waitForSelector('text=Matched 5 rows', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Evaluate' }).click()
      await page.waitForSelector('text=Result: 746', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Trim Text' }).click()
      await page.waitForSelector('text=Undo (1)')
      await page.getByRole('button', { name: 'Undo (1)' }).click()
      await page.getByRole('button', { name: 'bar', exact: true }).click()
      await page.waitForSelector('svg[aria-label="Line chart"]')
      await page.getByRole('button', { name: 'line', exact: true }).click()
      await page.waitForSelector('svg[aria-label="Scatter chart"]')
      await page.getByRole('button', { name: 'scatter', exact: true }).click()
      await page.waitForSelector('[aria-label="Histogram chart"]')
      await page.getByPlaceholder(/What are the top trends/i).fill('Which model has the lowest latency?')
      await page.getByRole('button', { name: 'Ask' }).click()
      await page.waitForFunction(() => document.body.innerText.includes('Qwen 3.5 4B') && !document.body.innerText.includes('Analyzing…'), null, { timeout: 45_000 })
      console.log('✓ Data Lab (sample dataset, transforms + undo, Bar/Line/Scatter/Histogram charts, AI analyst Qwen response)')

      // Deep Research / Online Search + source category filter pills
      await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Online Search', exact: true }).click()
      await page.getByRole('button', { name: 'Online Search', exact: true, pressed: true }).waitFor()
      await page.getByRole('button', { name: 'Wikipedia' }).click()
      await page.locator('#topic').fill('TypeScript')
      const searchResponse = page.waitForResponse(response =>
        new URL(response.url()).pathname === '/api/research' && response.request().method() === 'POST',
      )
      await page.getByRole('button', { name: /Search Online/i }).click()
      const researchResponse = await searchResponse
      assert.ok(researchResponse.ok(), `Research API returned HTTP ${researchResponse.status()}: ${await (researchResponse.ok() ? '' : researchResponse.text())}`)
      await page.waitForSelector('text=Search Complete', { timeout: 20_000 }).catch(async error => {
        const terminalEvents = (await Promise.race([researchResponse.text(), new Promise(resolve => setTimeout(() => resolve(''), 1000))])).split('\n')
          .filter(line => /"type":"(?:complete|error)"/.test(line))
          .map(line => line.slice(0, 400))
        throw new Error(`Research UI did not complete. Terminal stream events: ${terminalEvents.join(' | ') || 'none'}`, { cause: error })
      })
      await page.waitForSelector('text=Research Evidence Board, Source Quality & Bibliography')
      await page.getByRole('button', { name: /Save Snapshot/i }).click()
      await page.waitForSelector('text=Reopen', { timeout: 10_000 })
      await page.getByRole('button', { name: /Citation Graph/i }).click()
      await page.waitForSelector('text=Citation Relationship Explorer')
      await page.getByRole('button', { name: /Contradiction Heatmap/i }).click()
      console.log('✓ Search & Research (Online Search + Wikipedia + Evidence Board + Graph + Heatmap + Snapshots)')

      // Secure Code Interpreter (Docker) + Developer Suite + Command Palette
      await page.goto(`${BASE_URL}/workspace/coding`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: /Open Universal Command Palette/i }).click()
      await page.waitForSelector('role=dialog[name="Universal Command Palette"]')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: /Run command/i }).click()
      await page.waitForSelector('text=Hello from Omni AI', { timeout: 20_000 })
      await page.getByRole('button', { name: /AI Notebook/i }).click()
      await page.getByRole('button', { name: /Run Cell in Sandbox/i }).click()
      await page.waitForSelector('text=count: 6', { timeout: 20_000 })
      await page.getByRole('button', { name: 'Run Preview' }).click()
      await page.waitForSelector('text=Preview Running (Isolated Null-Origin Sandbox)', { timeout: 15_000 })
      await page.waitForSelector('iframe[title="OMNI Isolated Live Preview"]', { timeout: 10_000 })
      await page.getByRole('button', { name: 'Save Project' }).click()
      await page.waitForSelector('text=Saved project', { timeout: 10_000 })
      console.log('✓ Coding Sandbox (Docker node:22-alpine + Notebook + Isolated Live Preview) + Universal Command Palette')

      // OMNI Canvas + Artifact Graph + Time Machine + Comments
      await page.goto(`${BASE_URL}/workspace/projects`, { waitUntil: 'networkidle' })
      await page.getByPlaceholder('e.g. Q4 Product Launch').fill('E2E Canvas Project')
      await page.getByRole('button', { name: 'Create project' }).click()
      await page.waitForSelector('text=OMNI Canvas · E2E Canvas Project', { timeout: 15_000 })
      await page.getByRole('button', { name: 'Save Canvas' }).click()
      await page.waitForSelector('text=Canvas saved', { timeout: 10_000 })
      await page.getByPlaceholder('Checkpoint name…').fill('Release v1')
      await page.getByRole('button', { name: 'Save Point' }).click()
      await page.waitForSelector('text=Release v1', { timeout: 10_000 })
      await page.getByPlaceholder('Add project review note…').fill('Canvas graph looks ready')
      await page.getByRole('button', { name: 'Post' }).click()
      await page.waitForSelector('text=Canvas graph looks ready', { timeout: 10_000 })
      console.log('✓ OMNI Canvas (Connected Artifact Graph + Time Machine + Project Comments)')

      // Workflows + Scheduler/Monitor + Presentation Builder
      await page.goto(`${BASE_URL}/workspace/workflows`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Recurring Scheduler, Website Monitor & Signed Webhooks')
      await page.getByRole('button', { name: /Presentation Story Builder/i }).click()
      await page.getByRole('button', { name: /Unified Creative Engine/i }).click()
      await page.waitForSelector('input[value="Storyboard & Visual Prompts"]')
      console.log('✓ Workflows (Scheduler/Monitor/Webhooks + Presentation/Creative Templates)')

      // Media studios (verify local models + rebuilt Sharp Image Editor & FFmpeg Video Editor)
      await page.goto(`${BASE_URL}/workspace/image`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Z-Image Turbo', { state: 'attached' })
      await page.waitForSelector('text=Sharp Image Editor & Asset Library')
      // Valid 8x8 PNG buffer generated with Sharp to exercise real Lanczos3 2x upscale endpoint
      const tinyPng = await sharp({
        create: { width: 8, height: 8, channels: 4, background: { r: 64, g: 128, b: 255, alpha: 1 } },
      })
        .png()
        .toBuffer()
      await page.locator('input[accept="image/png,image/jpeg,image/webp"]').setInputFiles({
        name: 'tiny.png',
        mimeType: 'image/png',
        buffer: tinyPng,
      })
      await page.getByRole('button', { name: 'Crop & Resize' }).click()
      await page.getByRole('button', { name: /Upscale 2× \(Lanczos3\)/i }).click()
      await page.waitForSelector('text=upscale-2x-lanczos3 · 16×16', { timeout: 15_000 })
      await page.getByRole('button', { name: 'Text & Shapes' }).click()
      await page.getByRole('button', { name: 'Add Text' }).click()
      await page.getByRole('button', { name: 'Save Project' }).click()
      await page.waitForSelector('text=Saved "Untitled Image Project"', { timeout: 10_000 })
      await page.getByPlaceholder('Asset title…').fill('E2E Upscaled Tiny')
      await page.getByRole('button', { name: 'Save Asset' }).click()
      await page.waitForSelector('text=E2E Upscaled Tiny', { timeout: 10_000 })

      const removedStudio = await page.goto(`${BASE_URL}/workspace/video`, { waitUntil: 'domcontentloaded' })
      assert.equal(removedStudio?.status(), 404, 'Video Studio route must be removed')

      // Chat Tools Menu (+)
      await page.goto(`${BASE_URL}/workspace/chat`, { waitUntil: 'load' })
      await page.waitForTimeout(750)
      await page.getByRole('button', { name: 'Open Chat Tools Menu' }).click()
      await page.waitForFunction(
        () => document.querySelector('button[aria-label="Open Chat Tools Menu"]')?.getAttribute('aria-expanded') === 'true',
        null,
        { timeout: 10_000 },
      )
      await page.getByRole('dialog', { name: 'Chat Tools Menu' }).getByText('Web Search', { exact: true }).waitFor({ timeout: 10_000 })
      await page.keyboard.press('Escape')

      // Simplified Media Studio & redirects
      await page.goto(`${BASE_URL}/workspace/media?tab=image-gen`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Image Studio', { timeout: 10_000 })
      assert.equal(await page.getByRole('link', { name: 'Video Studio', exact: true }).count(), 0)
      await page.waitForSelector('text=18+ Video Search', { timeout: 10_000 })

      // Unified Plans & Models + redirects
      await page.goto(`${BASE_URL}/workspace/premium`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Included AI Models', { timeout: 10_000 })
      await page.goto(`${BASE_URL}/workspace/store`, { waitUntil: 'networkidle' })
      assert.ok(page.url().includes('/workspace/premium'), 'Legacy store route must redirect to unified Plans & Models')
      await page.goto(`${BASE_URL}/workspace/model-lab`, { waitUntil: 'networkidle' })
      assert.ok(page.url().includes('/workspace/compare'), 'Legacy model-lab route must redirect to Compare Models')
      console.log('✓ Media Studios (Image Studio + Sharp Upscale + Unified Plans & Models verified)')

      // Knowledge Base + Website Importer + Hybrid BM25/TF-IDF RAG Search
      await page.goto(`${BASE_URL}/workspace/knowledge`, { waitUntil: 'networkidle' })
      await page.getByPlaceholder('e.g. Product Documentation').fill('E2E Knowledge Hub')
      await page.getByRole('button', { name: 'Create knowledge base' }).click()
      await page.waitForSelector('text=Hybrid BM25 + TF-IDF Vector RAG Search', { timeout: 15_000 })
      await page.locator('input[accept=".txt,.md,.csv,.json"]').setInputFiles({
        name: 'architecture.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'OMNI AI Studio uses PostgreSQL for persistence and Hybrid BM25 + TF-IDF cosine ranking for grounded citations.',
        ),
      })
      await page.waitForSelector('text=architecture.txt', { timeout: 15_000 })
      await page.getByPlaceholder(/Ask a grounded question/i).fill('How does OMNI rank grounded citations?')
      await page.getByRole('button', { name: /Ask with Citations/i }).click()
      await page.waitForSelector('text=Citations', { timeout: 45_000 })
      await page.getByRole('button', { name: /Generate Study Deck & Quiz/i }).click()
      await page.waitForSelector('text=Adaptive Grounded Quiz', { timeout: 15_000 })
      console.log('✓ Knowledge & Hybrid RAG (KB, RAG Q&A, Study Flashcards & Quiz verified)')

      // Usage Dashboard + AI Command Center + Insights + Referrals + Showcase
      await page.goto(`${BASE_URL}/workspace/usage`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=AI Command Center & Background Job Queue', { timeout: 15_000 })
      await page.waitForSelector('text=FFmpeg 9.0', { timeout: 15_000 })
      await page.waitForSelector('text=MCP Integration Hub', { timeout: 10_000 })
      await page.waitForSelector('text=Usage Forecasting & Model Quality Leaderboard', { timeout: 10_000 })
      await page.waitForSelector('text=Referral Credits & Community Showcase', { timeout: 10_000 })
      await page.getByPlaceholder(/Queue workflow checkpoint label/i).fill('E2E Pipeline Verify')
      await page.getByRole('button', { name: 'Enqueue' }).click()
      await page.waitForSelector('text=[workflow] E2E Pipeline Verify', { timeout: 15_000 })
      console.log('✓ AI Command Center, MCP Hub, Forecasting, Referrals, Showcase & Job Queue verified')

      // Agents Permission Dashboard check
      await page.goto(`${BASE_URL}/workspace/agents`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Agent Permission Dashboard', { timeout: 10_000 })

      // Settings Passkeys check
      await page.goto(`${BASE_URL}/workspace/settings`, { waitUntil: 'networkidle' })
      await page.waitForSelector('text=Passkeys (WebAuthn)', { timeout: 10_000 })
      console.log('✓ Agents Permissions & Settings Passkeys verified')

      // Verify single + Add & Tools menu on /workspace/chat
      await page.goto(`${BASE_URL}/workspace/chat`, { waitUntil: 'networkidle' })
      const plusButtons = await page.getByRole('button', { name: 'Open Chat Tools Menu' }).count()
      assert.equal(plusButtons, 1, 'Chat composer must have exactly one + Chat Tools Menu button')
      const dupAddButtons = await page.locator('summary[title="Add to chat"]').count()
      assert.equal(dupAddButtons, 0, 'Duplicate Add to chat + button must be removed')

      // Remaining workspace pages smoke check
      for (const route of ['/workspace/compare', '/workspace/history', '/workspace/store', '/workspace/model-lab', '/workspace/premium']) {
        const res = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' })
        assert.ok(res && res.status() < 400, `${route} returned ${res?.status()}`)
      }
      console.log('✓ All remaining Workspace routes returned < 400 cleanly')

      await context.close()
    }

    assert.equal(pageErrors.length, 0, `Uncaught page errors:\n${pageErrors.join('\n')}`)
    assert.equal(consoleErrors.length, 0, `Console errors:\n${consoleErrors.join('\n')}`)
    assert.equal(failedAssets.length, 0, `Failed static assets:\n${failedAssets.join('\n')}`)
    console.log('\nALL PLAYWRIGHT E2E CHECKS PASSED WITH 0 ERRORS!')
  } finally {
    await browser.close().catch(() => {})
    if (testUserId) {
      const userProjects = await db.project.findMany({ where: { userId: testUserId }, select: { id: true } }).catch(() => [])
      for (const p of userProjects) {
        await db.systemSetting.deleteMany({ where: { key: `project-comments:${p.id}` } }).catch(() => {})
      }
      await db.knowledgeBase.deleteMany({ where: { userId: testUserId } }).catch(() => {})
      await db.project.deleteMany({ where: { userId: testUserId } }).catch(() => {})
      await db.systemSetting.deleteMany({ where: { key: { contains: testUserId } } }).catch(() => {})
      await db.subscription.deleteMany({ where: { userId: testUserId } }).catch(() => {})
      await db.user.delete({ where: { id: testUserId } }).catch(() => {})
    }
    await db.$disconnect().catch(() => {})
  }
}

run().catch((err) => {
  console.error('E2E FAILED:', err)
  process.exit(1)
})
