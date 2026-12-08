import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { chromium } from 'playwright-core'
import { hash } from 'bcryptjs'
import dotenv from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client.ts'

dotenv.config({ path: '.env.local' })

const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'
const email = `link-directory-${randomUUID()}@omniai.local`
const password = `${randomBytes(24).toString('base64url')}!aA1`

function chromiumPath() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  for (const entry of existsSync(cache) ? readdirSync(cache) : []) {
    if (!entry.startsWith('chromium-')) continue
    for (const arch of ['chrome-mac-arm64', 'chrome-mac-x64']) {
      const executable = join(cache, entry, arch, 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
      if (existsSync(executable)) return executable
    }
  }
  const system = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return existsSync(system) ? system : undefined
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
let userId
let browser

try {
  const executablePath = chromiumPath()
  assert.ok(executablePath, 'Chromium executable is required')
  const plan = await db.subscriptionPlan.findFirst({
    where: { isActive: true, key: { in: ['team', 'pro', 'starter'] } },
    orderBy: { monthlyPriceMinor: 'desc' },
  })
  assert.ok(plan, 'An active subscription plan is required for authenticated video search')
  const user = await db.user.create({
    data: {
      email,
      name: 'Temporary Link Directory E2E',
      role: 'ADMIN',
      isActive: true,
      emailVerified: new Date(),
      passwordHash: await hash(password, 10),
      ageVerified: true,
      ageVerifiedAt: new Date(),
      ageConsentGiven: true,
      ageConsentAt: new Date(),
      ageConsentPurpose: 'Authenticated UI verification',
      subscriptions: {
        create: { planId: plan.id, status: 'ACTIVE', currentPeriodEndsAt: new Date(Date.now() + 86400_000) },
      },
    },
  })
  userId = user.id
  browser = await chromium.launch({ executablePath, headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto(`${baseUrl}/auth/signin?callbackUrl=%2Fworkspace%2Fvideo%2Fsearch`, { waitUntil: 'networkidle' })
  await page.locator('input[name="email"]').fill(email)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/workspace/video/search', { timeout: 20_000 })
  await page.goto(`${baseUrl}/workspace/video/search?q=romance%20%26%20summer`, { waitUntil: 'networkidle' })

  const directory = page.getByRole('region', { name: 'Explore External Video Websites' })
  await directory.waitFor()
  assert.equal(await directory.getByText('Link Only', { exact: true }).count(), 21)
  assert.equal(await directory.getByRole('link', { name: /Search .* for romance & summer/ }).count(), 6)
  const tnaflix = directory.getByRole('link', { name: /Search TNAFlix/ })
  assert.equal(await tnaflix.getAttribute('href'), 'https://www.tnaflix.com/search?what=romance%20%26%20summer')
  const externalLinks = directory.locator('a[target="_blank"]')
  assert.equal(await externalLinks.count(), 27)
  assert.equal(await externalLinks.first().getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await directory.locator('img, video, iframe').count(), 0, 'External directory must not fabricate media or embed provider sites')

  await context.route('https://www.tnaflix.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: '<title>External navigation test</title>',
  }))
  const [externalPage] = await Promise.all([page.waitForEvent('popup'), tnaflix.click()])
  await externalPage.waitForLoadState('domcontentloaded').catch(() => {})
  assert.equal(externalPage.url(), 'https://www.tnaflix.com/search?what=romance%20%26%20summer')
  await externalPage.close()

  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'Mobile layout must not overflow horizontally')
  assert.deepEqual(errors, [], 'Video search page must not raise browser runtime errors')
  console.log('PASS: authenticated directory, 21 provider cards, 6 encoded search links, safe external link attributes, no imported media, mobile layout')
  await context.close()
} finally {
  if (browser) await browser.close()
  if (userId) await db.user.delete({ where: { id: userId } })
  await db.$disconnect()
}
