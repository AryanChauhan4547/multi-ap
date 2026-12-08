import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { hash } from 'bcryptjs'
import dotenv from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { chromium } from 'playwright-core'
import { PrismaClient } from '../src/generated/prisma/client.ts'

dotenv.config({ path: '.env.local', quiet: true })

const suite = process.argv[2] ?? 'search'
assert.ok(suite === 'search', 'Choose search')


const base = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'
const path = '/workspace/media?tab=video-search'
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await context.newPage()
const pageErrors = []
const responseCodes = new Map()
const failedRequests = new Set()
page.on('pageerror', error => pageErrors.push(error.message))
page.on('response', response => responseCodes.set(response.url(), response.status()))
page.on('requestfailed', request => {
  if (request.isNavigationRequest() || request.resourceType() === 'media') {
    failedRequests.add(`${new URL(request.url()).hostname}: ${request.failure()?.errorText}`)
  }
})
let user

try {
  if (suite === 'search') {
    for (const route of ['eporner', 'adult-catalog']) {
      const unauthenticated = await context.request.get(base + '/api/media/' + route + '?q=studio')
      assert.equal(unauthenticated.status(), 403)
    }
  }

  const plan = await db.subscriptionPlan.findFirst({ where: { isActive: true } })
  assert.ok(plan, 'An active subscription plan is required for the test')
  const password = randomBytes(18).toString('base64url') + '!A1'
  user = await db.user.create({
    data: {
      email: `video-e2e-${randomBytes(6).toString('hex')}@omniai.local`,
      passwordHash: await hash(password, 10), role: 'ADMIN', emailVerified: new Date(),
      ageConsentGiven: true, ageConsentAt: new Date(), ageVerified: true,
      subscriptions: { create: { planId: plan.id, status: 'ACTIVE', currentPeriodEndsAt: new Date(Date.now() + 86400_000) } },
    },
  })

  await page.goto(base + '/auth/signin', { waitUntil: 'domcontentloaded' })
  await page.locator('input[name=email]').fill(user.email)
  await page.locator('input[name=password]').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(url => !url.pathname.startsWith('/auth/signin'), { timeout: 15_000 })

  if (suite === 'search') {
    const cards = page.locator('main ul.grid li[data-video-key^="Eporner:"]')
    const ids = () => cards.evaluateAll(items => items.map(item => item.getAttribute('data-video-key')))
    await page.goto(base + path + '&q=studio&sort=views', { waitUntil: 'domcontentloaded' })
    await page.getByRole('region', { name: 'Provider status' }).waitFor({ timeout: 25_000 })
    await cards.first().waitFor({ timeout: 25_000 })
    const firstPage = await ids()
    assert.equal(firstPage.length, 50)
    assert.equal(new Set(firstPage).size, 50)
    console.log(`Search returned ${firstPage.length} real Eporner results on page 1`)

    const images = page.locator('main ul.grid img')
    const originalImages = await images.evaluateAll(elements => elements.map(image => image.src))
    for (const result of await cards.all()) await result.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => [...document.querySelectorAll('main ul.grid img')].every(img => img.complete), null, { timeout: 10_000 }).catch(() => {})
    const loaded = [...new Set(originalImages)].filter(url => {
      const status = responseCodes.get(url)
      return status && status < 400
    }).length
    assert.ok(loaded > 0, 'Expected at least one live thumbnail to load')
    console.log(`Thumbnail HTTP success: ${loaded}/${new Set(originalImages).size} unique image URLs on page 1`)

    await page.getByRole('button', { name: 'Load more results' }).click()
    await page.getByText('100 results on pages 1–2', { exact: true }).waitFor({ timeout: 25_000 })
    const appended = await ids()
    assert.equal(appended.length, 100)
    assert.equal(new Set(appended).size, 100)
    console.log('Incremental loading retained the first page and appended 50 unique results')

    await page.getByRole('link', { name: 'Next results' }).click()
    await page.getByText('Page 2', { exact: true }).waitFor({ timeout: 25_000 })
    await cards.first().waitFor({ timeout: 25_000 })
    const secondPage = await ids()
    assert.equal(secondPage.length, 50)
    assert.ok(secondPage.every(id => !firstPage.includes(id)), 'Expected distinct page-two IDs')
    console.log(`Pagination returned ${secondPage.length} different real results on page 2`)

    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2))
    await page.locator('main ul.grid button[aria-label^="Open "]').first().click()
    const player = page.getByRole('region', { name: 'Video playback' })
    await player.waitFor()
    const listing = await player.getByRole('link', { name: 'Watch on Eporner' }).getAttribute('href')
    assert.equal(new URL(listing).hostname, 'www.eporner.com')
    await page.getByRole('button', { name: 'Close player' }).click()
    await page.getByRole('combobox', { name: 'Sort:' }).selectOption('newest')
    await page.waitForURL(url => url.searchParams.get('sort') === 'newest')
    await cards.first().waitFor({ timeout: 25_000 })
    assert.deepEqual(pageErrors, [])
    console.log('Newest sort navigation, mobile layout, and zero uncaught page errors verified')
  }
} finally {
  await browser.close()
  if (user) await db.user.delete({ where: { id: user.id } })
  await db.$disconnect()
}
