import assert from 'node:assert/strict'
import { fetchValidatedImage } from '../../../src/lib/image-proxy-core.ts'
import { BASE_URL, TIMEOUTS, VIEWPORTS } from './lib/config.mjs'
import { createSessionContext } from './lib/auth.mjs'
import {
  attachPageMonitors,
  assertInterFontLoaded,
  assertNoHorizontalOverflow,
} from './lib/assertions.mjs'

// Deterministic SVG data URL >= 400x300 so HDPhoto's 350x220 dimension gate passes if upstream search is offline
function makeFallbackSvgDataUrl(label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#1e293b"/><text x="40" y="120" fill="#f8fafc" font-family="sans-serif" font-size="36">${label}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const FALLBACK_VIDEOS = [
  {
    id: 'AbCdEf12345',
    title: 'Sample Studio Reference Clip Alpha',
    url: 'https://www.eporner.com/video-AbCdEf12345/sample-studio-reference-clip-alpha/',
    preview: null,
    thumbnail: null,
    thumbnails: [],
    duration: 754,
    views: 125000,
    rating: 94,
    source: 'Eporner',
    resolution: '1080p',
    uploadDate: '2026-11-01',
    countryCode: 'US',
    languageCode: 'en',
  },
  {
    id: 'ZyXwVu98765',
    title: 'Sample Studio Reference Clip Beta',
    url: 'https://www.eporner.com/video-ZyXwVu98765/sample-studio-reference-clip-beta/',
    preview: null,
    thumbnail: null,
    thumbnails: [],
    duration: 375,
    views: 42000,
    rating: 89,
    source: 'Eporner',
    resolution: '4k',
    uploadDate: '2026-11-02',
    countryCode: 'US',
    languageCode: 'en',
  },
]

const FALLBACK_IMAGES = [
  {
    id: 'e2e-img-1',
    title: 'Mountain Alpine Ridge Sunrise',
    fullUrl: makeFallbackSvgDataUrl('Mountain Alpine Ridge'),
    thumbUrl: makeFallbackSvgDataUrl('Mountain Alpine Ridge'),
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Alpine_Ridge.jpg',
    domain: 'commons.wikimedia.org',
    provider: 'wikimedia',
    width: 1920,
    height: 1080,
    qualityBadge: '1080p',
    isCleanPhoto: true,
    isAdult: false,
    isVerifiedSource: true,
    matchesSubject: true,
    rank: 1,
    relevanceScore: 0.99,
  },
  {
    id: 'e2e-img-2',
    title: 'Minimalist Concrete Pavilion',
    fullUrl: makeFallbackSvgDataUrl('Minimalist Pavilion'),
    thumbUrl: makeFallbackSvgDataUrl('Minimalist Pavilion'),
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Minimalist_Pavilion.jpg',
    domain: 'commons.wikimedia.org',
    provider: 'wikimedia',
    width: 1600,
    height: 1200,
    qualityBadge: '2K',
    isCleanPhoto: true,
    isAdult: false,
    isVerifiedSource: true,
    matchesSubject: true,
    rank: 2,
    relevanceScore: 0.95,
  },
]

export async function registerTests() {
  return [
    // =========================================================================
    // PROTECTED FEATURE 1: MEDIA STUDIO VIDEO SEARCH (6 Tier 1 + 6 Tier 2)
    // =========================================================================
    {
      id: 'V1-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'Unauthenticated redirects & privacy headers on all Video Search entry routes',
      route: '/workspace/video/search',
      role: 'unauthenticated',
      async run({ browser }) {
        const routes = [
          '/workspace/video/search',
          '/workspace/media/video-search',
          '/workspace/media?tab=video-search',
        ]
        for (const route of routes) {
          const res = await fetch(`${BASE_URL}${route}`, { redirect: 'manual' })
          assert.equal(res.status, 307, `Expected 307 redirect for unauthenticated ${route}, got ${res.status}`)
          const location = res.headers.get('location') || ''
          assert.match(location, /\/auth\/signin\?callbackUrl=/, `Expected signin redirect for ${route}, got ${location}`)
          assert.equal(res.headers.get('referrer-policy'), 'no-referrer', `Missing Referrer-Policy: no-referrer on ${route}`)
          const cc = (res.headers.get('cache-control') || '').toLowerCase()
          assert.ok(cc.includes('no-store'), `Expected no-store Cache-Control on ${route}, got "${cc}"`)
        }

        const apiRes = await fetch(`${BASE_URL}/api/media/adult-catalog?q=test`)
        assert.equal(apiRes.status, 403)
        const apiCc = (apiRes.headers.get('cache-control') || '').toLowerCase()
        assert.ok(apiCc.includes('private') && apiCc.includes('no-store'), `Expected private, no-store on adult-catalog API, got "${apiCc}"`)

        const session = await createSessionContext(browser, 'unauthenticated')
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V1-T1')
          await page.goto(`${BASE_URL}/workspace/video/search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.waitForURL(/\/auth\/signin/, { timeout: TIMEOUTS.navigation })
          mon.assertClean('unauthenticated video search redirect')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V2-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'Standard user sees admin/owner gate message and no search form',
      route: '/workspace/media?tab=video-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { subscribed: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V2-T1')
          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('#video-search-title').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const heading = await page.locator('#video-search-title').textContent()
          assert.match(heading || '', /18\+ Video Search/)
          await page.getByText('This search is available to administrators and the workspace owner.').waitFor({ state: 'visible' })
          assert.equal(await page.locator('#adult-video-title').count(), 0, 'Standard user must not see adult video search input')
          mon.assertClean('standardUser video gate')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V3-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'API authorization gate returns 403 for unauth, standardUser, and unconsented admin',
      route: '/api/media/adult-catalog',
      role: 'multi',
      async run({ browser }) {
        const unauth = await createSessionContext(browser, 'unauthenticated')
        const user = await createSessionContext(browser, 'standardUser', { subscribed: true, ageConsent: true })
        const adminNoConsent = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: false })
        try {
          for (const [label, sess] of [['unauth', unauth], ['standardUser', user], ['adminNoConsent', adminNoConsent]]) {
            const r1 = await sess.context.request.get(`${BASE_URL}/api/media/adult-catalog?q=test`)
            assert.equal(r1.status(), 403, `${label} expected 403 on adult-catalog, got ${r1.status()}`)
            const j1 = await r1.json()
            assert.equal(j1.error, 'Restricted video catalog.')

            const r2 = await sess.context.request.get(`${BASE_URL}/api/media/eporner?q=test`)
            assert.equal(r2.status(), 403, `${label} expected 403 on eporner, got ${r2.status()}`)
            const j2 = await r2.json()
            assert.equal(j2.error, 'Restricted video source.')
          }
        } finally {
          await unauth.cleanup()
          await user.cleanup()
          await adminNoConsent.cleanup()
        }
      },
    },
    {
      id: 'V4-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'Admin age verification flow unlocks search form and Discover/Saved/History tabs',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: false })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V4-T1')
          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByText('18+ Age Verification Required').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const verifyBtn = page.getByRole('button', { name: 'Confirm I am 18 or older' })
          await verifyBtn.waitFor({ state: 'visible' })

          const [verifyRes] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/age-verify') && r.request().method() === 'POST', { timeout: TIMEOUTS.action }),
            verifyBtn.click(),
          ])
          assert.equal(verifyRes.status(), 200, `Expected 200 from age-verify, got ${verifyRes.status()}`)
          const verifyBody = await verifyRes.json()
          assert.equal(verifyBody.success, true)

          await page.locator('form[role="search"][aria-label="18+ videos"]').waitFor({ state: 'visible', timeout: TIMEOUTS.navigation })
          await page.locator('#adult-video-title').waitFor({ state: 'visible' })
          await page.getByRole('button', { name: /^Discover/ }).waitFor({ state: 'visible' })
          await page.getByRole('button', { name: /^Saved \(0\)/ }).waitFor({ state: 'visible' })
          await page.getByRole('button', { name: /^History \(0\)/ }).waitFor({ state: 'visible' })
          mon.assertClean('admin age verify')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V5-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'Discover search dispatches adult-catalog API, updates URL, and handles results or upstream outage gracefully',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V5-T1')
          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const input = page.locator('#adult-video-title')
          await input.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await input.fill('hd 1080p')

          const [catalogRes] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/adult-catalog') && r.url().includes('q='), { timeout: TIMEOUTS.action }),
            page.locator('form[role="search"][aria-label="18+ videos"] button[type="submit"]').click(),
          ])
          assert.equal(catalogRes.status(), 200, `Expected 200 from adult-catalog, got ${catalogRes.status()}`)
          const payload = await catalogRes.json()
          assert.ok(Array.isArray(payload.results), 'Expected results array in adult-catalog payload')
          assert.ok(Array.isArray(payload.providerStatuses), 'Expected providerStatuses array')

          await page.waitForFunction(() => window.location.search.includes('q=hd'), null, { timeout: TIMEOUTS.action })

          if (payload.results.length > 0) {
            await page.locator('ul[aria-label="Video results"] li[data-video-key^="Eporner:"]').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          } else {
            const statusText = await page.locator('span[role="status"]').last().textContent()
            assert.match(statusText || '', /Eporner is temporarily unavailable|No videos found|No videos match/)
          }
          mon.assertClean('video search execution')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V6-T1',
      tier: 'T1',
      feature: 'Protected: Video Search',
      title: 'Responsive layout integrity across 1440/1280/768/390 on Video Search routes',
      route: '/workspace/video/search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V6-T1')
          for (const route of ['/workspace/media?tab=video-search', '/workspace/video/search']) {
            await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
            await page.locator('#video-search-title').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
            await assertNoHorizontalOverflow(page)
          }
          mon.assertClean('video search responsive')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V1-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'Subscription gate parity across /workspace/video/search, /workspace/media/video-search, and /workspace/media?tab=video-search',
      route: '/workspace/video/search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: false, ageConsent: true })
        try {
          // Verify /workspace/video/search SSR redirects unsubscribed user to /pricing?feature=video
          const cookies = await session.context.cookies(BASE_URL)
          const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
          const res = await fetch(`${BASE_URL}/workspace/video/search`, {
            redirect: 'manual',
            headers: { cookie: cookieHeader },
          })
          assert.equal(res.status, 307, `Expected 307 for unsubscribed /workspace/video/search, got ${res.status}`)
          assert.match(res.headers.get('location') || '', /\/pricing\?feature=video/)

          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V1-T2')
          for (const route of ['/workspace/media/video-search', '/workspace/media?tab=video-search']) {
            await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
            await page.getByText('An active subscription is required to use Video Search.').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          }
          mon.assertClean('video subscription gate parity')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V2-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'API validation boundaries on /api/media/eporner and /api/media/age-verify',
      route: '/api/media/eporner',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const invalidQueries = [
            '',
            `q=${'a'.repeat(121)}`,
            'q=test&page=0',
            'q=test&page=-1',
            'q=test&page=1.5',
          ]
          for (const qs of invalidQueries) {
            const res = await session.context.request.get(`${BASE_URL}/api/media/eporner?${qs}`)
            assert.equal(res.status(), 400, `Expected 400 for /api/media/eporner?${qs}, got ${res.status()}`)
          }

          const badAge1 = await session.context.request.post(`${BASE_URL}/api/media/age-verify`, {
            headers: { origin: BASE_URL },
            data: { purpose: 'personal', confirm: false },
          })
          assert.equal(badAge1.status(), 400, `Expected 400 for confirm=false, got ${badAge1.status()}`)

          const badAge2 = await session.context.request.post(`${BASE_URL}/api/media/age-verify`, {
            headers: { origin: BASE_URL },
            data: { purpose: 'personal', confirm: true, extra: 1 },
          })
          assert.equal(badAge2.status(), 400, `Expected 400 for strict extra field, got ${badAge2.status()}`)

          const badOrigin = await session.context.request.post(`${BASE_URL}/api/media/age-verify`, {
            headers: { origin: 'https://evil.example' },
            data: { purpose: 'personal', confirm: true },
          })
          assert.equal(badOrigin.status(), 403, `Expected 403 for cross-origin age-verify, got ${badOrigin.status()}`)
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V3-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'Filter strip controls (Country, Resolution, Duration) and Clear All Filters reset',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V3-T2')
          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const countrySelect = page.getByLabel('Country filter')
          const resSelect = page.getByLabel('Resolution filter')
          const shortDurBtn = page.getByRole('button', { name: '< 10m' })
          const anyDurBtn = page.getByRole('button', { name: 'Any length' })

          await countrySelect.selectOption('IN')
          await resSelect.selectOption('1080p')
          await shortDurBtn.click()
          assert.equal(await shortDurBtn.getAttribute('aria-pressed'), 'true')
          assert.equal(await countrySelect.inputValue(), 'IN')
          assert.equal(await resSelect.inputValue(), '1080p')

          await page.getByRole('button', { name: 'Clear All Filters' }).click()
          assert.equal(await countrySelect.inputValue(), 'all')
          assert.equal(await resSelect.inputValue(), 'all')
          assert.equal(await anyDurBtn.getAttribute('aria-pressed'), 'true')
          mon.assertClean('video filter strip')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V4-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'Video details panel, Save/Unsave, Watch History persistence & Clear watch history',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V4-T2')
          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          // Try live search first; if upstream Eporner returns 0 items, route catalog deterministically so UI details/saved/history flows still execute in Chromium
          await page.locator('#adult-video-title').fill('studio sample')
          const [liveRes] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/adult-catalog'), { timeout: TIMEOUTS.action }),
            page.locator('form[role="search"][aria-label="18+ videos"] button[type="submit"]').click(),
          ])
          const liveData = await liveRes.json()

          if (!Array.isArray(liveData.results) || liveData.results.length === 0) {
            await page.route('**/api/media/adult-catalog*', async (route) => {
              await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                  results: FALLBACK_VIDEOS,
                  hasMore: false,
                  unavailable: [],
                  providerStatuses: [{ name: 'Eporner', status: 'configured', message: 'Ready' }],
                }),
              })
            })
            await page.locator('#adult-video-title').fill('studio clip')
            await page.locator('form[role="search"][aria-label="18+ videos"] button[type="submit"]').click()
          }

          const firstCard = page.locator('ul[aria-label="Video results"] li[data-video-key^="Eporner:"]').first()
          await firstCard.waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          // Open details panel
          await firstCard.locator('button[aria-label^="Show provider link for "]').click()
          const detailsPanel = page.locator('section[aria-label="Video details and provider link"]')
          await detailsPanel.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await detailsPanel.getByText(/MAU playback is unavailable while Eporner embed authorization is unverified/i).waitFor({ state: 'visible' })
          const providerLink = detailsPanel.locator('a[href^="https://www.eporner.com/video-"]')
          assert.ok((await providerLink.count()) >= 1, 'Expected external Eporner listing link in details panel')

          // Save video & verify Saved tab persistence across reload
          const saveBtn = firstCard.locator('button[aria-label^="Save "]').first()
          await saveBtn.click()
          await page.getByRole('button', { name: /^Saved \(1\)/ }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await page.getByRole('button', { name: /^History \(1\)/ }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.reload({ waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByRole('button', { name: /^Saved \(1\)/ }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await page.getByRole('button', { name: /^History \(1\)/ }).click()
          await page.getByRole('button', { name: 'Clear watch history' }).click()
          await page.getByText('No watch history yet. Videos you play will appear here.').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.unroute('**/api/media/adult-catalog*').catch(() => {})
          mon.assertClean('video details saved history')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V5-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'Thumbnail preview toggle and recent search history chips + Clear',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V5-T2')
          await page.route('**/api/media/adult-catalog*', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                results: FALLBACK_VIDEOS,
                hasMore: false,
                unavailable: [],
                providerStatuses: [{ name: 'Eporner', status: 'configured', message: 'Ready' }],
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('#adult-video-title').fill('cinema test')
          await page.locator('form[role="search"][aria-label="18+ videos"] button[type="submit"]').click()
          await page.locator('ul[aria-label="Video results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          const previewBtn = page.getByRole('button', { name: /Thumbnail Preview:/ })
          assert.equal(await previewBtn.getAttribute('aria-pressed'), 'true')
          await previewBtn.click()
          assert.equal(await previewBtn.getAttribute('aria-pressed'), 'false')
          assert.match((await previewBtn.textContent()) || '', /OFF/)

          // Recent search chip appears and clears
          await page.getByText('Recent:').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('omni_adult_video_searches_v2') || '[]'))
          assert.ok(stored.includes('cinema test'), 'Expected cinema test saved in omni_adult_video_searches_v2')
          await page.locator('button:text-is("Clear")').click()
          const cleared = await page.evaluate(() => localStorage.getItem('omni_adult_video_searches_v2'))
          assert.ok(cleared === null || cleared === '[]', `Expected recent searches cleared from localStorage, got ${cleared}`)

          await page.unroute('**/api/media/adult-catalog*').catch(() => {})
          mon.assertClean('video preview & recent history')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'V6-T2',
      tier: 'T2',
      feature: 'Protected: Video Search',
      title: 'Keyboard accessibility reaches search input, filters, tabs, and closes details panel',
      route: '/workspace/media?tab=video-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'V6-T2')
          await page.route('**/api/media/adult-catalog*', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                results: FALLBACK_VIDEOS,
                hasMore: false,
                unavailable: [],
                providerStatuses: [{ name: 'Eporner', status: 'configured', message: 'Ready' }],
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          const input = page.locator('#adult-video-title')
          await input.focus()
          assert.equal(await page.evaluate(() => document.activeElement?.id), 'adult-video-title')

          await page.keyboard.type('keyboard test')
          await page.keyboard.press('Enter')
          await page.locator('ul[aria-label="Video results"] li[data-video-key^="Eporner:"]').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.keyboard.press('Tab')
          const activeAfterTab = await page.evaluate(() => document.activeElement?.tagName ?? 'BODY')
          assert.notEqual(activeAfterTab, 'BODY', 'Tab should advance focus to interactive controls')

          await page.locator('ul[aria-label="Video results"] li button[aria-label^="Show provider link for "]').first().click()
          const detailsPanel = page.locator('section[aria-label="Video details and provider link"]')
          await detailsPanel.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await page.getByRole('button', { name: 'Close video details' }).click()
          await detailsPanel.waitFor({ state: 'hidden', timeout: TIMEOUTS.action })

          await page.unroute('**/api/media/adult-catalog*').catch(() => {})
          mon.assertClean('video keyboard a11y')
        } finally {
          await session.cleanup()
        }
      },
    },

    // =========================================================================
    // PROTECTED FEATURE 2: MEDIA STUDIO IMAGE SEARCH (6 Tier 1 + 6 Tier 2)
    // =========================================================================
    {
      id: 'I1-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'Route & tab mounting for signed-in standard user on /workspace/media?tab=image-search',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I1-T1')
          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const activeNavTab = page.locator('nav[aria-label="Media Studio tabs"] a[aria-current="page"]')
          assert.match((await activeNavTab.textContent()) || '', /Image Search/)

          const section = page.locator('section[aria-label="Image Search"]')
          await section.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await section.locator('input[aria-label="Search images"]').waitFor({ state: 'visible' })
          await section.getByRole('button', { name: /^Search/ }).first().waitFor({ state: 'visible' })
          await section.getByRole('button', { name: /Trending & Fresh/ }).waitFor({ state: 'visible' })
          await section.getByRole('button', { name: /^Saved \(0\)/ }).waitFor({ state: 'visible' })
          await section.locator('a[href="/admin/image-sources"]').waitFor({ state: 'visible' })

          for (const suggestion of ['Mountain landscape', 'Minimalist architecture', 'Cinematic night city', 'Luxury sports car', 'Space nebula']) {
            await section.getByRole('button', { name: suggestion }).waitFor({ state: 'visible' })
          }
          mon.assertClean('image search mount')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I2-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'Same-origin API guard (isTrustedSameOriginRead) rejects cross-origin & untrusted requests with 403',
      route: '/api/media/image-search',
      role: 'unauthenticated',
      async run() {
        const endpoints = [
          '/api/media/image-search?q=test',
          '/api/media/image-trending',
          '/api/media/image-sources',
          '/api/media/image-proxy?url=https://example.com/a.jpg',
        ]
        for (const ep of endpoints) {
          const evilRes = await fetch(`${BASE_URL}${ep}`, {
            headers: { origin: 'https://evil.example' },
          })
          assert.equal(evilRes.status, 403, `Expected 403 for cross-origin ${ep}, got ${evilRes.status}`)
          const body = await evilRes.json()
          assert.equal(body.error, 'Request origin rejected.')

          const noOriginRes = await fetch(`${BASE_URL}${ep}`)
          assert.equal(noOriginRes.status, 403, `Expected 403 without Origin/Sec-Fetch-Site on ${ep}, got ${noOriginRes.status}`)
        }
      },
    },
    {
      id: 'I3-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'Same-origin Image Search, Sources, Trending APIs & 400 validation',
      route: '/api/media/image-search',
      role: 'unauthenticated',
      async run() {
        const headers = { 'sec-fetch-site': 'same-origin' }

        const missingQ = await fetch(`${BASE_URL}/api/media/image-search`, { headers })
        assert.equal(missingQ.status, 400, `Expected 400 for missing q, got ${missingQ.status}`)

        const searchRes = await fetch(`${BASE_URL}/api/media/image-search?q=mountain`, { headers })
        assert.equal(searchRes.status, 200, `Expected 200 for image-search, got ${searchRes.status}`)
        const searchJson = await searchRes.json()
        assert.ok(Array.isArray(searchJson.images), 'Expected images array')
        assert.equal(searchJson.page, 1)
        assert.equal(searchJson.pageSize, 50)
        assert.equal(typeof searchJson.totalAvailable, 'number')
        assert.equal(typeof searchJson.totalPages, 'number')
        assert.equal(typeof searchJson.hasMore, 'boolean')
        assert.ok(searchJson.sourceMetrics, 'Expected sourceMetrics')

        const sourcesRes = await fetch(`${BASE_URL}/api/media/image-sources?limit=20`, { headers })
        assert.equal(sourcesRes.status, 200, `Expected 200 for image-sources, got ${sourcesRes.status}`)
        const sourcesJson = await sourcesRes.json()
        assert.ok(sourcesJson.configuredSources >= 100, `Expected configuredSources >= 100, got ${sourcesJson.configuredSources}`)

        const trendingRes = await fetch(`${BASE_URL}/api/media/image-trending?section=trending_now`, { headers })
        assert.equal(trendingRes.status, 200, `Expected 200 for image-trending, got ${trendingRes.status}`)
        const trendingJson = await trendingRes.json()
        assert.equal(trendingJson.section, 'trending_now')
        assert.ok(Array.isArray(trendingJson.items), 'Expected trending items array')
      },
    },
    {
      id: 'I4-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'End-to-end Image Search execution renders gallery or truthful offline state cleanly',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I4-T1')
          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const chip = page.getByRole('button', { name: 'Mountain landscape' })
          const [searchRes] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/image-search') && r.url().toLowerCase().includes('mountain'), { timeout: TIMEOUTS.stream }),
            chip.click(),
          ])
          assert.equal(searchRes.status(), 200)
          const data = await searchRes.json()

          await page.getByText('No old pics').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          if (Array.isArray(data.images) && data.images.length > 0) {
            await page.locator('[aria-label="Image results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          }
          mon.assertClean('image search execution')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I5-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'Inline Chat ImageSearchGallery integration mounts compact gallery without full header/search box',
      route: '/workspace/chat',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I5-T1')
          await page.goto(`${BASE_URL}/workspace/chat`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const composer = page.getByPlaceholder('Message OmniAI…', { exact: true })
          await composer.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await composer.fill('Find images of space nebula')
          await composer.press('Enter')

          await page.getByText(/Google Image Search results for/i).waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const inlineGallery = page.locator('section[aria-label="Image Search"]')
          await inlineGallery.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          assert.equal(await inlineGallery.locator('h2:text-is("Image Search")').count(), 0, 'Compact inline gallery should hide full header')
          assert.equal(await inlineGallery.locator('input[aria-label="Search images"]').count(), 0, 'Compact inline gallery should hide search box')
          mon.assertClean('inline chat image search')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I6-T1',
      tier: 'T1',
      feature: 'Protected: Image Search',
      title: 'Responsive Grid and Masonry layouts render with zero horizontal overflow across 4 viewports',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I6-T1')
          await page.route('**/api/media/image-search*', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                images: FALLBACK_IMAGES,
                page: 1,
                requestedPage: 1,
                pageSize: 50,
                totalAvailable: 2,
                totalPages: 1,
                maxPages: 500,
                hasMore: false,
                elapsedMs: 12,
                cached: false,
                query: 'landscape',
                category: 'all',
                sort: 'relevance',
                quality: 'large',
                adultModeActive: false,
                totalConfiguredSites: 100,
                activeDomainsCount: 1,
                sourceMetrics: { activeSources: 1, totalUniqueIndexedImages: 2 },
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByRole('button', { name: 'Mountain landscape' }).click()
          await page.locator('[aria-label="Image results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await assertNoHorizontalOverflow(page)
          await page.setViewportSize(VIEWPORTS.desktop)
          await page.getByRole('button', { name: 'Masonry layout' }).click()
          assert.equal(await page.getByRole('button', { name: 'Masonry layout' }).getAttribute('aria-pressed'), 'true')
          await assertNoHorizontalOverflow(page)

          await page.unroute('**/api/media/image-search*').catch(() => {})
          mon.assertClean('image search responsive grid/masonry')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I1-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: 'image-proxy rejects malformed inputs and prevents outbound fetches for denied hosts and credentialed URLs',
      route: '/api/media/image-proxy',
      role: 'unauthenticated',
      async run() {
        const headers = { 'sec-fetch-site': 'same-origin' }

        for (const badUrl of ['', 'not-a-url', 'ftp://example.com/a.png']) {
          const res = await fetch(`${BASE_URL}/api/media/image-proxy?url=${encodeURIComponent(badUrl)}`, { headers })
          assert.equal(res.status, 400, `Expected 400 for invalid image-proxy url="${badUrl}", got ${res.status}`)
        }

        const fetchImpl = async () => assert.fail('Rejected image URLs must never be fetched')
        await assert.rejects(
          fetchValidatedImage(new URL('https://denied.example/image.png'), {
            fetchImpl,
            isAllowedHost: async (hostname) => {
              assert.equal(hostname, 'denied.example')
              return false
            },
          }),
          /Image host is not allowed/,
        )
        await assert.rejects(
          fetchValidatedImage(new URL('https://user:pass@images.example/image.png'), {
            fetchImpl,
            isAllowedHost: async () => assert.fail('Credentials must be rejected before host validation'),
          }),
          /Image host is not allowed/,
        )
      },
    },
    {
      id: 'I2-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: '18+ Mode entitlement fails closed for standard user and activates only for authorized admin',
      route: '/workspace/media?tab=image-search',
      role: 'multi',
      async run({ browser }) {
        const user = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        const admin = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await user.context.newPage()
          const mon = attachPageMonitors(page, 'I2-T2')
          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const adultToggle = page.getByRole('button', { name: /18\+ Mode:/ })
          await adultToggle.click()
          assert.equal(await adultToggle.getAttribute('aria-pressed'), 'true')

          await page.locator('input[aria-label="Search images"]').fill('portrait')
          const [userRes] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/image-search') && r.url().includes('safeSearch=off'), { timeout: TIMEOUTS.navigation }),
            page.locator('section[aria-label="Image Search"] form button[type="submit"]').click(),
          ])
          assert.equal(userRes.status(), 200)
          const userJson = await userRes.json()
          assert.equal(userJson.adultModeActive, false, 'Standard user safeSearch=off must silently fail closed to adultModeActive=false')

          const adminRes = await admin.context.request.get(`${BASE_URL}/api/media/image-search?q=portrait&safeSearch=off`, {
            headers: { 'sec-fetch-site': 'same-origin' },
          })
          assert.equal(adminRes.status(), 200)
          const adminJson = await adminRes.json()
          assert.equal(adminJson.adultModeActive, true, 'Consented subscribed admin should receive adultModeActive=true')
          mon.assertClean('18+ Mode fail-closed')
        } finally {
          await user.cleanup()
          await admin.cleanup()
        }
      },
    },
    {
      id: 'I3-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: 'Filter strip, orientation, real-photos/exact-subject toggles, Grid/Masonry & pagination',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I3-T2')
          await page.route('**/api/media/image-search*', async (route) => {
            const url = new URL(route.request().url())
            const requestedPage = Number(url.searchParams.get('page') || '1')
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                images: FALLBACK_IMAGES,
                page: requestedPage,
                requestedPage,
                pageSize: 50,
                totalAvailable: 100,
                totalPages: 2,
                maxPages: 500,
                hasMore: requestedPage < 2,
                elapsedMs: 10,
                cached: false,
                query: url.searchParams.get('q') || 'architecture',
                category: url.searchParams.get('category') || 'all',
                sort: url.searchParams.get('sort') || 'relevance',
                quality: url.searchParams.get('quality') || 'large',
                adultModeActive: false,
                totalConfiguredSites: 100,
                activeDomainsCount: 1,
                sourceMetrics: { activeSources: 1, totalUniqueIndexedImages: 100 },
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByRole('button', { name: 'Minimalist architecture' }).click()
          await page.locator('[aria-label="Image results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          const landscapeBtn = page.getByRole('button', { name: 'landscape', exact: true })
          await landscapeBtn.click()
          assert.equal(await landscapeBtn.getAttribute('aria-pressed'), 'true')

          const cleanBtn = page.getByRole('button', { name: /Real photos only/ })
          await cleanBtn.click()
          assert.equal(await cleanBtn.getAttribute('aria-pressed'), 'false')

          const exactBtn = page.getByRole('button', { name: /Exact subject only/ })
          await exactBtn.click()
          assert.equal(await exactBtn.getAttribute('aria-pressed'), 'false')

          const pagination = page.locator('nav[aria-label="Image search pagination"]')
          await pagination.waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const [p2Res] = await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/media/image-search') && r.url().includes('page=2'), { timeout: TIMEOUTS.action }),
            pagination.getByRole('button', { name: 'Next' }).click(),
          ])
          assert.equal(p2Res.status(), 200)
          await pagination.locator('button[aria-label="Page 2"][aria-current="page"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.unroute('**/api/media/image-search*').catch(() => {})
          mon.assertClean('image filters & pagination')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I4-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: 'Native <dialog> lightbox opens, zooms (+/- /0), navigates items, and closes on Escape',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I4-T2')
          await page.route('**/api/media/image-search*', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                images: FALLBACK_IMAGES,
                page: 1,
                requestedPage: 1,
                pageSize: 50,
                totalAvailable: 2,
                totalPages: 1,
                maxPages: 500,
                hasMore: false,
                elapsedMs: 8,
                cached: false,
                query: 'landscape',
                category: 'all',
                sort: 'relevance',
                quality: 'large',
                adultModeActive: false,
                totalConfiguredSites: 100,
                activeDomainsCount: 1,
                sourceMetrics: { activeSources: 1, totalUniqueIndexedImages: 2 },
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByRole('button', { name: 'Mountain landscape' }).click()
          await page.locator('[aria-label="Image results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.locator('button[aria-label^="View "][aria-label$=" full size"]').first().click()
          const dialog = page.locator('dialog[open]')
          await dialog.waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          const zoomGroup = dialog.locator('[aria-label="Zoom controls"]')
          await zoomGroup.getByText('100%').waitFor({ state: 'visible' })
          await zoomGroup.getByRole('button', { name: 'Zoom in' }).click()
          await zoomGroup.getByText('125%').waitFor({ state: 'visible' })

          await page.keyboard.press('=')
          await zoomGroup.getByText('150%').waitFor({ state: 'visible' })
          await page.keyboard.press('0')
          await zoomGroup.getByText('100%').waitFor({ state: 'visible' })

          await page.keyboard.press('ArrowRight')
          await dialog.getByText('Minimalist Concrete Pavilion').waitFor({ state: 'visible' })
          await page.keyboard.press('ArrowLeft')
          await dialog.getByText('Mountain Alpine Ridge Sunrise').waitFor({ state: 'visible' })

          await page.keyboard.press('Escape')
          await dialog.waitFor({ state: 'hidden', timeout: TIMEOUTS.action })

          await page.unroute('**/api/media/image-search*').catch(() => {})
          mon.assertClean('image lightbox zoom & keyboard')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I5-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: 'Saved image collection & search history persist across reload and clear cleanly',
      route: '/workspace/media?tab=image-search',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'I5-T2')
          await page.route('**/api/media/image-search*', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                images: FALLBACK_IMAGES,
                page: 1,
                requestedPage: 1,
                pageSize: 50,
                totalAvailable: 2,
                totalPages: 1,
                maxPages: 500,
                hasMore: false,
                elapsedMs: 8,
                cached: false,
                query: 'landscape',
                category: 'all',
                sort: 'relevance',
                quality: 'large',
                adultModeActive: false,
                totalConfiguredSites: 100,
                activeDomainsCount: 1,
                sourceMetrics: { activeSources: 1, totalUniqueIndexedImages: 2 },
              }),
            })
          })

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('input[aria-label="Search images"]').fill('alpine ridge')
          await page.locator('section[aria-label="Image Search"] form button[type="submit"]').click()
          await page.locator('[aria-label="Image results"]').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.locator('button[aria-label^="Save "]').first().click()
          await page.getByRole('button', { name: 'Saved (1)' }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.reload({ waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.getByRole('button', { name: 'Saved (1)' }).click()
          await page.getByText('Mountain Alpine Ridge Sunrise').waitFor({ state: 'visible', timeout: TIMEOUTS.action })

          await page.getByRole('button', { name: /^Search/ }).first().click()
          await page.locator('button[aria-label="Clear search history"]').click()
          const hist = await page.evaluate(() => localStorage.getItem('omni_image_search_history_v2'))
          assert.ok(hist === null || hist === '[]', `Expected omni_image_search_history_v2 cleared, got ${hist}`)

          await page.unroute('**/api/media/image-search*').catch(() => {})
          mon.assertClean('image saved & history persistence')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'I6-T2',
      tier: 'T2',
      feature: 'Protected: Image Search',
      title: 'Trending & Fresh sub-sections render and /admin/image-sources enforces admin RBAC',
      route: '/workspace/media?tab=image-search',
      role: 'multi',
      async run({ browser }) {
        const user = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        const owner = await createSessionContext(browser, 'ownerAdmin')
        try {
          const userPage = await user.context.newPage()
          const monUser = attachPageMonitors(userPage, 'I6-T2-user')
          const localPreviewUrl = new URL('/__e2e__/trending-preview.svg', BASE_URL).href
          const fixtureItems = [
            {
              id: 'i6-fixture-alpine-ridge',
              title: 'Alpine Ridge at First Light',
              url: 'https://commons.wikimedia.org/wiki/File:Alpine_Ridge_First_Light.jpg',
              fullUrl: localPreviewUrl,
              thumbUrl: localPreviewUrl,
              source: 'Wikimedia Commons',
              domain: 'commons.wikimedia.org',
              width: 1600,
              height: 1200,
              provider: 'wikimedia',
              category: 'nature',
              license: 'CC BY-SA 4.0',
              creatorName: 'Open Image Collection',
              publishedAt: new Date().toISOString(),
              publishedAtVerified: true,
              discoveredAt: new Date().toISOString(),
              indexedAt: new Date().toISOString(),
              trendingScore: 18.4,
              hasTrendingSignals: true,
              badgeLabel: 'Trending',
              engagementScore: 12,
              matchesSubject: true,
              isCleanPhoto: true,
            },
          ]
          const trendingRequests = []
          await userPage.route('**/api/media/image-trending*', async (route) => {
            const requestUrl = new URL(route.request().url())
            trendingRequests.push(requestUrl.searchParams.get('section'))
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                items: fixtureItems,
                section: requestUrl.searchParams.get('section') ?? 'trending_now',
                sectionLabel: 'Trending Now',
                fallbackToRecentlyPublished: false,
                page: 1,
                pageSize: 50,
                totalAvailable: fixtureItems.length,
                totalPages: 1,
                hasMore: false,
                sourceMetrics: {
                  configuredSources: 1,
                  activeSources: 1,
                  indexedSources: 1,
                  failingSources: 0,
                  rateLimitedSources: 0,
                  authRequiredSources: 0,
                  blockedSources: 0,
                  unsupportedSources: 0,
                  catalogDomainsCount: 1,
                  totalUniqueIndexedImages: 1,
                },
              }),
            })
          })
          await userPage.route('**/__e2e__/trending-preview.svg', async (route) => {
            await route.fulfill({
              status: 200,
              contentType: 'image/svg+xml',
              body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#314d63"/><path d="M0 500 250 180l170 220 120-150 260 250" fill="#c8d9c5"/><text x="40" y="80" fill="white" font-size="28">Alpine Ridge at First Light</text></svg>',
            })
          })
          await userPage.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          await userPage.getByRole('button', { name: /Trending & Fresh/ }).click()
          await userPage.getByRole('button', { name: 'View Alpine Ridge at First Light full size' }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          await Promise.all([
            userPage.waitForResponse((response) => {
              const url = new URL(response.url())
              return url.pathname === '/api/media/image-trending' && url.searchParams.get('section') === 'today' && response.ok()
            }),
            userPage.getByRole('button', { name: 'Today' }).click(),
          ])
          await userPage.waitForFunction(() => document.querySelector('[aria-label="Image results"]') !== null)
          assert.ok(trendingRequests.includes('today'), 'Selecting Today should request the Today trending section')
          for (const label of ['Trending Now', 'Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'Latest Uploads', 'High-Res Trending']) {
            await userPage.getByRole('button', { name: new RegExp(label) }).waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          }
          await userPage.locator('select[aria-label="Trending quality filter"]').waitFor({ state: 'visible' })
          await userPage.locator('select[aria-label="Trending category filter"]').waitFor({ state: 'visible' })

          // Standard user clicking Sources -> redirected to /auth/signin?callbackUrl=/admin/image-sources
          await userPage.locator('a[href="/admin/image-sources"]').click()
          await userPage.waitForURL(/\/auth\/signin\?callbackUrl=.*admin.*image-sources/, { timeout: TIMEOUTS.navigation })
          monUser.assertClean('trending & non-admin redirect')

          // Owner admin loads /admin/image-sources cleanly
          const ownerPage = await owner.context.newPage()
          const monOwner = attachPageMonitors(ownerPage, 'I6-T2-owner')
          await ownerPage.goto(`${BASE_URL}/admin/image-sources`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await ownerPage.locator('h1, h2').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          monOwner.assertClean('owner admin image-sources')
        } finally {
          await user.cleanup()
          await owner.cleanup()
        }
      },
    },

    // =========================================================================
    // PROTECTED FEATURE 3: EXISTING INTER FONT INFRASTRUCTURE (5 Tier 1 + 5 Tier 2)
    // =========================================================================
    {
      id: 'F1-T1',
      tier: 'T1',
      feature: 'Protected: Inter Font',
      title: 'Root body classes (font-sans antialiased) & --font-inter CSS variable across primary routes',
      route: '/',
      role: 'multi',
      async run({ browser }) {
        const publicSess = await createSessionContext(browser, 'unauthenticated')
        const userSess = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        const ownerSess = await createSessionContext(browser, 'ownerAdmin')
        try {
          const checkRoute = async (sess, route, label) => {
            const page = await sess.context.newPage()
            const mon = attachPageMonitors(page, `F1-T1-${label}`)
            await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
            await assertInterFontLoaded(page)
            mon.assertClean(route)
            await page.close()
          }

          await checkRoute(publicSess, '/', 'home')
          await checkRoute(publicSess, '/guest', 'guest')
          await checkRoute(publicSess, '/auth/signin', 'signin')
          await checkRoute(userSess, '/workspace', 'workspace')
          await checkRoute(userSess, '/workspace/media?tab=image-search', 'image-search')
          await checkRoute(ownerSess, '/admin', 'admin')
        } finally {
          await publicSess.cleanup()
          await userSess.cleanup()
          await ownerSess.cleanup()
        }
      },
    },
    {
      id: 'F2-T1',
      tier: 'T1',
      feature: 'Protected: Inter Font',
      title: 'Computed body font-family contains Inter and document.fonts has loaded Inter FontFace',
      route: '/workspace',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F2-T1')
          await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          const info = await assertInterFontLoaded(page)
          assert.ok(info.fontFamily.toLowerCase().includes('inter'), `Expected Inter in fontFamily, got ${info.fontFamily}`)
          mon.assertClean('Inter document.fonts loaded')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F3-T1',
      tier: 'T1',
      feature: 'Protected: Inter Font',
      title: 'Self-hosted font preload header, font-src CSP & zero failed font network requests',
      route: '/',
      role: 'unauthenticated',
      async run({ browser }) {
        const res = await fetch(`${BASE_URL}/`)
        assert.equal(res.status, 200)
        const linkHeader = res.headers.get('link') || ''
        assert.match(linkHeader, /\/_next\/static\/media\/.*\.woff2.*rel=preload.*as="font"/, `Expected self-hosted woff2 font preload Link header, got: ${linkHeader}`)
        const csp = res.headers.get('content-security-policy') || ''
        assert.match(csp, /font-src\s+'self'\s+data:/, `Expected font-src 'self' data: in CSP, got: ${csp}`)

        const session = await createSessionContext(browser, 'unauthenticated')
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F3-T1')
          const failedFonts = []
          const externalFontHosts = []
          page.on('response', (r) => {
            const url = r.url()
            if (/\.woff2?(\?|$)/i.test(url)) {
              if (r.status() >= 400) failedFonts.push(`${r.status()} ${url}`)
              if (/fonts\.(googleapis|gstatic)\.com/i.test(url)) externalFontHosts.push(url)
            }
          })
          await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          assert.deepEqual(failedFonts, [], `Font requests failed: ${failedFonts.join(', ')}`)
          assert.deepEqual(externalFontHosts, [], `Unexpected external Google Fonts CDN calls: ${externalFontHosts.join(', ')}`)
          mon.assertClean('font preload & CSP')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F4-T1',
      tier: 'T1',
      feature: 'Protected: Inter Font',
      title: 'Monospace (.omni-kbd and .font-mono) preserves monospace stack alongside Inter sans',
      route: '/workspace',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F4-T1')

          await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          const kbdFont = await page.evaluate(() => {
            const el = document.querySelector('.omni-kbd')
            return el ? getComputedStyle(el).fontFamily : null
          })
          if (kbdFont !== null) {
            assert.match(kbdFont, /monospace|SF Mono|JetBrains Mono/i, `Expected .omni-kbd monospace font, got "${kbdFont}"`)
          }

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('section[aria-label="Image Search"] .font-mono').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const monoFont = await page.evaluate(() => {
            const el = document.querySelector('.font-mono')
            return el ? getComputedStyle(el).fontFamily : null
          })
          assert.ok(monoFont, 'Expected .font-mono element on /workspace/media')
          assert.match(monoFont, /JetBrains Mono|monospace/i, `Expected .font-mono monospace font, got "${monoFont}"`)
          mon.assertClean('monospace font contract')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F5-T1',
      tier: 'T1',
      feature: 'Protected: Inter Font',
      title: 'Theme toggle (Light <-> Dark) preserves --font-inter, computed fontFamily, and loaded Inter face',
      route: '/workspace/settings',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F5-T1')
          await page.goto(`${BASE_URL}/workspace/settings`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          const before = await assertInterFontLoaded(page)
          await page.getByRole('button', { name: /Light mode/i }).click()
          const afterLight = await assertInterFontLoaded(page)
          assert.equal(afterLight.interVar, before.interVar)

          await page.getByRole('button', { name: /Dark mode/i }).click()
          const afterDark = await assertInterFontLoaded(page)
          assert.equal(afterDark.interVar, before.interVar)
          mon.assertClean('theme toggle font preservation')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F1-T2',
      tier: 'T2',
      feature: 'Protected: Inter Font',
      title: 'Protected Video & Image Search headings, inputs, and selects inherit Inter sans-serif',
      route: '/workspace/media?tab=image-search',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F1-T2')

          await page.goto(`${BASE_URL}/workspace/media?tab=image-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('section[aria-label="Image Search"] h2').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const imgFonts = await page.evaluate(() => {
            const h2 = document.querySelector('section[aria-label="Image Search"] h2')
            const inp = document.querySelector('input[aria-label="Search images"]')
            const sel = document.querySelector('section[aria-label="Image Search"] select')
            return {
              h2: h2 ? getComputedStyle(h2).fontFamily : '',
              inp: inp ? getComputedStyle(inp).fontFamily : '',
              sel: sel ? getComputedStyle(sel).fontFamily : '',
            }
          })
          for (const [k, ff] of Object.entries(imgFonts)) {
            assert.match(ff, /Inter/i, `Image Search ${k} should inherit Inter, got "${ff}"`)
            assert.doesNotMatch(ff, /Times New Roman/i)
          }

          await page.goto(`${BASE_URL}/workspace/media?tab=video-search`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await page.locator('#video-search-title').first().waitFor({ state: 'visible', timeout: TIMEOUTS.action })
          const vidFonts = await page.evaluate(() => {
            const h1 = document.querySelector('#video-search-title')
            const inp = document.querySelector('#adult-video-title')
            const sel = document.querySelector('select[aria-label="Country filter"]')
            return {
              h1: h1 ? getComputedStyle(h1).fontFamily : '',
              inp: inp ? getComputedStyle(inp).fontFamily : '',
              sel: sel ? getComputedStyle(sel).fontFamily : '',
            }
          })
          for (const [k, ff] of Object.entries(vidFonts)) {
            assert.match(ff, /Inter/i, `Video Search ${k} should inherit Inter, got "${ff}"`)
            assert.doesNotMatch(ff, /Times New Roman/i)
          }
          mon.assertClean('protected search font inheritance')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F2-T2',
      tier: 'T2',
      feature: 'Image Studio removal regression',
      title: 'Sharp editor UI and edit/project APIs are removed',
      route: '/workspace/image',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F2-T2')
          await page.goto(`${BASE_URL}/workspace/image`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          assert.equal(await page.getByText('Image editor and asset library', { exact: true }).count(), 0)
          assert.equal(await page.getByRole('button', { name: 'Text & Shapes' }).count(), 0)

          for (const path of ['/api/image/edit', '/api/image/projects']) {
            const response = await session.context.request.get(`${BASE_URL}${path}`, {
              headers: { origin: BASE_URL },
            })
            assert.equal(response.status(), 404, `Expected removed Image Studio endpoint ${path} to return 404, got ${response.status()}`)
          }
          mon.assertClean('Removed Image Studio editor endpoints')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F3-T2',
      tier: 'T2',
      feature: 'Protected: Inter Font',
      title: 'Typography rendering, antialiased smoothing, readable control sizes & zero overflow across breakpoints',
      route: '/workspace',
      role: 'standardUser',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'standardUser', { useFreeTrial: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F3-T2')
          await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })

          await assertNoHorizontalOverflow(page, [VIEWPORTS.desktop, VIEWPORTS.tablet, VIEWPORTS.mobile])
          const metrics = await page.evaluate(() => {
            const bodyStyle = getComputedStyle(document.body)
            const buttons = [...document.querySelectorAll('button, a')].filter((el) => {
              const r = el.getBoundingClientRect()
              return r.width > 0 && r.height > 0 && (el.textContent || '').trim().length > 0
            })
            const minFontSize = buttons.reduce((min, el) => {
              const fs = parseFloat(getComputedStyle(el).fontSize)
              return Number.isFinite(fs) ? Math.min(min, fs) : min
            }, 999)
            return {
              smoothing: bodyStyle.getPropertyValue('-webkit-font-smoothing'),
              minFontSize,
            }
          })
          assert.equal(metrics.smoothing, 'antialiased')
          assert.ok(metrics.minFontSize >= 10, `Expected readable control fontSize >= 10px, got ${metrics.minFontSize}`)
          mon.assertClean('typography across breakpoints')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F4-T2',
      tier: 'T2',
      feature: 'Protected: Inter Font',
      title: 'Client-side navigation preserves loaded Inter fonts and --font-inter variable',
      route: '/workspace',
      role: 'delegatedAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'delegatedAdmin', { subscribed: true, ageConsent: true })
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F4-T2')
          await page.goto(`${BASE_URL}/workspace`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          const initial = await assertInterFontLoaded(page)

          await page.locator('a[href="/workspace/media"]').first().click()
          await page.waitForURL(/\/workspace\/media/, { timeout: TIMEOUTS.navigation })
          await assertInterFontLoaded(page)

          await page.locator('nav[aria-label="Media Studio tabs"] a[href="/workspace/media?tab=image-search"]').click()
          await page.waitForURL(/tab=image-search/, { timeout: TIMEOUTS.navigation })
          await assertInterFontLoaded(page)

          await page.locator('nav[aria-label="Media Studio tabs"] a[href="/workspace/media?tab=video-search"]').click()
          await page.waitForURL(/tab=video-search/, { timeout: TIMEOUTS.navigation })
          const afterNav = await assertInterFontLoaded(page)
          assert.equal(afterNav.interVar, initial.interVar)
          mon.assertClean('client navigation font stability')
        } finally {
          await session.cleanup()
        }
      },
    },
    {
      id: 'F5-T2',
      tier: 'T2',
      feature: 'Protected: Inter Font',
      title: 'SVG/Chart embedded fonts & CSP font-src compliance without console errors',
      route: '/workspace/usage',
      role: 'ownerAdmin',
      async run({ browser }) {
        const session = await createSessionContext(browser, 'ownerAdmin')
        try {
          const page = await session.context.newPage()
          const mon = attachPageMonitors(page, 'F5-T2')
          const cspViolations = []
          page.on('console', (msg) => {
            if (msg.text().includes('Content Security Policy') || msg.text().includes('font-src')) {
              cspViolations.push(msg.text())
            }
          })

          await page.goto(`${BASE_URL}/workspace/usage`, { waitUntil: 'domcontentloaded', timeout: TIMEOUTS.navigation })
          await assertInterFontLoaded(page)

          // Also render an inline SVG with monospace/sans-serif text inside the page CSP context
          const svgRendered = await page.evaluate(() => {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
            text.setAttribute('font-family', 'monospace')
            text.textContent = '100ms'
            svg.appendChild(text)
            document.body.appendChild(svg)
            const ff = getComputedStyle(text).fontFamily
            svg.remove()
            return ff
          })
          assert.match(svgRendered, /monospace/i)
          assert.deepEqual(cspViolations, [], `CSP font violations detected: ${cspViolations.join('; ')}`)
          mon.assertClean('SVG embedded font safety')
        } finally {
          await session.cleanup()
        }
      },
    },
  ]
}
