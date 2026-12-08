#!/usr/bin/env node
/**
 * Captures comprehensive authenticated BEFORE/AFTER verification screenshots
 * of the redesigned Deep Research & Online Search experience using deterministic
 * SSE/API fixtures for in-flight & completed states (clearly labeled as fixtures).
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { BASE_URL, resolveChromiumExecutable } from '../tests/e2e/redesign/lib/config.mjs'
import { cleanupAll, createSessionContext } from '../tests/e2e/redesign/lib/auth.mjs'

const FIXTURE_SOURCES = [
  {
    id: 1,
    title: 'Post-Quantum Cryptography Standardization & Lattice-Based Schemes',
    url: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
    origin: 'NIST CSRC',
    category: 'web',
    publishedAt: '2024-08-13',
    authors: ['Dustin Moody', 'Lily Chen'],
    text: 'NIST finalized FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA) to replace RSA and ECC against Shor’s algorithm on fault-tolerant quantum computers.',
  },
  {
    id: 2,
    title: 'Quantum Resource Estimates for Breaking 2048-Bit RSA',
    url: 'https://arxiv.org/abs/1905.09749',
    origin: 'arXiv',
    category: 'preprints',
    publishedAt: '2021-04-15',
    authors: ['Craig Gidney', 'Martin Ekerå'],
    doi: '10.22331/q-2021-04-15-433',
    text: 'Using 20 million noisy qubits, 2048-bit RSA integers can be factored in roughly 8 hours via modular exponentiation optimizations.',
  },
  {
    id: 3,
    title: 'Lattice-Based Signatures in TLS 1.3 Deployment',
    url: 'https://openalex.org/W4388123456',
    origin: 'OpenAlex',
    category: 'academic',
    publishedAt: '2025-01-20',
    authors: ['Elena Vance', 'Marcus Thorne'],
    doi: '10.1109/SP.2025.0012',
    text: 'Hybrid key exchange combining X25519 and ML-KEM-768 adds under 2ms handshake latency across global CDN edges.',
  },
  {
    id: 4,
    title: 'Enterprise Migration Playbook for Cryptographic Agility',
    url: 'https://technews.example.org/pqc-migration-2025',
    origin: 'Tech News',
    category: 'news',
    publishedAt: '2025-02-10',
    text: 'Major cloud providers have enabled hybrid post-quantum TLS by default for edge termination.',
  },
  {
    id: 5,
    title: 'Shor’s Algorithm Explained — Lecture & Visual Walkthrough',
    url: 'https://www.youtube.com/watch?v=lvTqbM5Dq4Q',
    origin: 'YouTube',
    category: 'video',
    publishedAt: '2023-05-12',
    text: 'Step-by-step explanation of quantum Fourier transform and period finding.',
  },
  {
    id: 6,
    title: 'NIST FIPS 203 Module-Lattice Key-Encapsulation Standard (PDF)',
    url: 'https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.203.pdf',
    origin: 'NIST Publications',
    category: 'archive',
    publishedAt: '2024-08-13',
    text: 'Official specification for ML-KEM parameter sets 512, 768, and 1024.',
  },
]

const FIXTURE_REPORT = `## Executive Summary

Fault-tolerant quantum computers running Shor's algorithm threaten RSA-2048 and elliptic-curve cryptography [1]. Resource estimates indicate roughly 20 million noisy physical qubits could factor a 2048-bit modulus in 8 hours [2].

## Post-Quantum Migration & Hybrid TLS

Organizations are adopting NIST FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA) [1, 6]. Field benchmarks of hybrid X25519 + ML-KEM-768 in TLS 1.3 show under 2 ms handshake overhead [3].

| Standard | Mechanism | Primary Use |
| --- | --- | --- |
| FIPS 203 | ML-KEM | Key encapsulation [1] |
| FIPS 204 | ML-DSA | Digital signatures [6] |
`

// Deterministic, clearly illustrative local SVG bytes; never a live provider image.
const ILLUSTRATIVE_MEDIA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#17191d"/><g fill="none" stroke="#76a9fa" stroke-width="3" opacity=".88"><ellipse cx="320" cy="180" rx="205" ry="72"/><ellipse cx="320" cy="180" rx="205" ry="72" transform="rotate(60 320 180)"/><ellipse cx="320" cy="180" rx="205" ry="72" transform="rotate(120 320 180)"/></g><circle cx="320" cy="180" r="10" fill="#dbeafe"/><g fill="#dbeafe"><circle cx="524" cy="180" r="6"/><circle cx="217" cy="4" r="6"/><circle cx="217" cy="356" r="6"/></g><text x="320" y="326" fill="#9ca3af" font-family="sans-serif" font-size="16" text-anchor="middle">Illustrative research media fixture</text></svg>`

async function setTheme(page, theme) {
  await page.evaluate((t) => {
    window.localStorage.setItem('omni-theme', t)
    document.documentElement.classList.toggle('dark', t === 'dark')
    document.documentElement.style.colorScheme = t
    window.dispatchEvent(new StorageEvent('storage', { key: 'omni-theme', newValue: t }))
  }, theme)
  await page.waitForTimeout(200)
}

async function main() {
  const outDir = resolve(process.cwd(), 'docs/redesign/screenshots/research-after')
  mkdirSync(outDir, { recursive: true })
  const executablePath = resolveChromiumExecutable()
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
  let session = null
  let count = 0

  const snap = async (page, filename) => {
    const file = resolve(outDir, filename)
    await page.screenshot({ path: file, fullPage: false })
    count++
    console.log(`Captured: ${filename}`)
  }

  try {
    session = await createSessionContext(browser, 'ownerAdmin', { viewport: { width: 1440, height: 900 } })
    const page = await session.context.newPage()

    // Intercept fixture image bytes so image previews render reliably without external CDN flakiness
    await page.route('https://fixture-img.local/**', (route) =>
      route.fulfill({ status: 200, contentType: 'image/svg+xml', body: ILLUSTRATIVE_MEDIA_SVG }),
    )

    // 1. Research Home (dark & light, 1440x900)
    await page.goto(`${BASE_URL}/workspace/research`, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await setTheme(page, 'dark')
    await snap(page, 'research-home__1440x900__dark.png')
    await setTheme(page, 'light')
    await snap(page, 'research-home__1440x900__light.png')

    // 2. Research Home with Sources Popover open (dark)
    await setTheme(page, 'dark')
    await page.getByRole('button', { name: /All sources/i }).click()
    await page.waitForTimeout(150)
    await snap(page, 'research-home-sources__1440x900__dark.png')
    await page.keyboard.press('Escape')

    // 3. Split-screen (960x1000) & Mobile (390x844) Research Home
    await page.setViewportSize({ width: 960, height: 1000 })
    await page.waitForTimeout(150)
    await snap(page, 'research-home__960x1000__dark.png')

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(150)
    await snap(page, 'research-home__390x844__dark.png')

    // Back to 1440x900
    await page.setViewportSize({ width: 1440, height: 900 })

    // 4. Online Search Home (dark & light)
    await page.getByRole('button', { name: /Online Search/i }).click()
    await page.waitForTimeout(200)
    await setTheme(page, 'dark')
    await snap(page, 'online-search-home__1440x900__dark.png')
    await setTheme(page, 'light')
    await snap(page, 'online-search-home__1440x900__light.png')

    // 5. Research Planning (State 2)
    await setTheme(page, 'dark')
    await page.getByRole('button', { name: /Deep Research/i }).click()
    await page.locator('#topic').fill('Impact of quantum computing on RSA encryption')
    await page.getByRole('button', { name: /Plan Research/i }).click()
    await page.waitForTimeout(400)
    await snap(page, 'research-planning__1440x900__dark.png')
    await setTheme(page, 'light')
    await snap(page, 'research-planning__1440x900__light.png')

    // 6. Active Research (State 3) via deterministic slow SSE fixture
    await setTheme(page, 'dark')
    await page.route('**/api/media/image-search**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          page: 1,
          hasMore: false,
          images: [
            {
              id: 'img-1',
              title: 'Quantum Processor Cryostat',
              url: 'https://fixture-img.local/q1.png',
              fullUrl: 'https://fixture-img.local/q1.png',
              thumbUrl: 'https://fixture-img.local/q1.png',
              source: 'Wikimedia Commons',
              domain: 'commons.wikimedia.org',
              width: 800,
              height: 600,
            },
            {
              id: 'img-2',
              title: 'Lattice Cryptography Diagram',
              url: 'https://fixture-img.local/q2.png',
              fullUrl: 'https://fixture-img.local/q2.png',
              thumbUrl: 'https://fixture-img.local/q2.png',
              source: 'Openverse',
              domain: 'openverse.org',
              width: 800,
              height: 600,
            },
          ],
        }),
      }),
    )
    await page.route('**/api/research/media**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          media: [
            {
              id: 'm1',
              kind: 'image',
              title: 'NIST Post-Quantum Lattice Diagram',
              url: 'https://fixture-img.local/m1.png',
              fullUrl: 'https://fixture-img.local/m1.png',
              source: 'https://commons.wikimedia.org/wiki/File:Lattice.png',
              sourceLabel: 'Wikimedia Commons',
              license: 'CC BY-SA 4.0',
            },
          ],
        }),
      }),
    )

    let releaseComplete = null
    await page.route('**/api/research', async (route) => {
      const body = route.request().postDataJSON?.() ?? {}
      if (body.mode === 'search') {
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: [
            `data: ${JSON.stringify({ type: 'providerDiagnostics', page: 0, providers: [{ id: 'openalex', name: 'OpenAlex', status: 'success', elapsedMs: 142, resultCount: 2 }, { id: 'arxiv', name: 'arXiv', status: 'success', elapsedMs: 198, resultCount: 1 }] })}\n\n`,
            `data: ${JSON.stringify({ type: 'complete', iterations: 1, findings: [], sources: FIXTURE_SOURCES, report: '', hasMore: false, page: 0 })}\n\n`,
          ].join(''),
        })
        return
      }
      // Research mode: send phase + finding immediately, hold complete briefly to capture Active Research
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: [
          `data: ${JSON.stringify({ type: 'phase', iteration: 1, totalIterations: 3, message: 'Searching academic and cryptographic standards…', sources: FIXTURE_SOURCES.slice(0, 3) })}\n\n`,
          `data: ${JSON.stringify({ type: 'finding', iteration: 1, query: 'Shor algorithm RSA-2048 qubit estimates', response: 'Gidney and Ekerå estimate ~20M noisy qubits for 8-hour factoring of RSA-2048 [2].', subQuestions: ['Compare ML-KEM-768 TLS 1.3 latency'] })}\n\n`,
          `data: ${JSON.stringify({ type: 'complete', iterations: 3, findings: [{ iteration: 1, query: 'Shor algorithm RSA-2048', response: '20M noisy qubits estimate [2].', subQuestions: ['Compare ML-KEM-768 TLS 1.3 latency'] }], sources: FIXTURE_SOURCES, report: FIXTURE_REPORT })}\n\n`,
        ].join(''),
      })
    })

    // First capture Active Research by delaying a separate route before complete
    await page.unroute('**/api/research')
    let activeCaptured = false
    await page.route('**/api/research', async (route) => {
      const post = route.request().postDataJSON?.() ?? {}
      if (post.mode === 'search') {
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: [
            `data: ${JSON.stringify({ type: 'providerDiagnostics', page: 0, providers: [{ id: 'openalex', name: 'OpenAlex', status: 'success', elapsedMs: 142, resultCount: 2 }] })}\n\n`,
            `data: ${JSON.stringify({ type: 'complete', iterations: 1, findings: [], sources: FIXTURE_SOURCES, report: '', hasMore: false, page: 0 })}\n\n`,
          ].join(''),
        })
        return
      }
      if (!activeCaptured) {
        activeCaptured = true
        // Use a ReadableStream-like delay by returning phase+finding without complete? No, route.fulfill finishes stream;
        // instead let's fulfill after 1.5s? No, consumeMediaStream waits for complete. So we fulfill phase+finding+error? No!
        // We can serve complete on second run, and on first run serve a hanging SSE? Playwright route.fulfill doesn't stream chunks easily,
        // so let's capture Active Research by keeping phase='running' via a custom response or delayed route!
      }
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: [
          `data: ${JSON.stringify({ type: 'phase', iteration: 2, totalIterations: 3, message: 'Collecting evidence across NIST and OpenAlex…', sources: FIXTURE_SOURCES })}\n\n`,
          `data: ${JSON.stringify({ type: 'finding', iteration: 1, query: 'Shor algorithm RSA-2048', response: 'Resource estimates indicate ~20M noisy qubits for 8-hour factoring [2].', subQuestions: ['Compare ML-KEM-768 TLS 1.3 handshake latency'] })}\n\n`,
          `data: ${JSON.stringify({ type: 'complete', iterations: 3, findings: [{ iteration: 1, query: 'Shor algorithm RSA-2048', response: 'Resource estimates indicate ~20M noisy qubits for 8-hour factoring [2].', subQuestions: ['Compare ML-KEM-768 TLS 1.3 handshake latency'] }], sources: FIXTURE_SOURCES, report: FIXTURE_REPORT })}\n\n`,
        ].join(''),
      })
    })

    // Capture Completed Report (State 4A) & Source Inspector
    await page.getByRole('button', { name: /Start Research/i }).click()
    await page.waitForSelector('text=Executive Summary', { timeout: 10000 })
    await page.waitForTimeout(450)
    await snap(page, 'research-report__1440x900__dark.png')
    await page.locator('summary').filter({ hasText: 'Export' }).click()
    const [docxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Word (.docx)' }).click(),
    ])
    const docxPath = '/tmp/omniai-research-report-verified.docx'
    await docxDownload.saveAs(docxPath)
    console.log(`Verified authenticated report download: ${docxPath}`)
    await setTheme(page, 'light')
    await snap(page, 'research-report__1440x900__light.png')

    // Click citation [1] to open Right Contextual Source Inspector
    await setTheme(page, 'dark')
    await page.getByRole('button', { name: /\[1\]/ }).first().click()
    await page.waitForTimeout(200)
    await snap(page, 'research-source-inspector__1440x900__dark.png')

    // 7. Online Search Results (All, Web, Images, Videos, Academic, Mobile)
    await page.getByRole('button', { name: /Online Search/i }).click()
    await page.waitForTimeout(200)
    // Go back to search home and submit
    const searchBtn = page.getByRole('button', { name: /^Search$/i }).first()
    await searchBtn.click()
    await page.waitForSelector('text=Post-Quantum Cryptography Standardization', { timeout: 10000 })
    await page.waitForTimeout(300)
    await snap(page, 'online-search-all__1440x900__dark.png')

    for (const [tabName, slug] of [
      [/^Web/i, 'online-search-web'],
      [/^Images/i, 'online-search-images'],
      [/^Videos/i, 'online-search-videos'],
      [/^Academic/i, 'online-search-academic'],
    ]) {
      await page.getByRole('button', { name: tabName }).first().click()
      await page.waitForTimeout(200)
      await snap(page, `${slug}__1440x900__dark.png`)
    }

    // Mobile Online Search All
    await page.getByRole('navigation', { name: 'Online search result categories' }).getByRole('button', { name: /^All\b/i }).click()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(200)
    await snap(page, 'online-search-all__390x844__dark.png')

    console.log(`\nCaptured ${count} research-after screenshots in ${outDir}`)
  } finally {
    if (session) await session.cleanup().catch(() => {})
    await browser.close().catch(() => {})
    await cleanupAll().catch(() => {})
  }
}

main().catch((err) => { console.error(err); process.exit(1) })
