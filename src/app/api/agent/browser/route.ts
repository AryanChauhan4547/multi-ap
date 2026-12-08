import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { chromium } from 'playwright-core'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { assertSafePublicHttpsUrl, isPublicHttpsSyntax } from '@/lib/url-safety'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function resolveChromiumPath(): string | null {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  if (envPath && existsSync(envPath)) return envPath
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
  return existsSync(sysChrome) ? sysChrome : null
}

const REALISTIC_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
}

function extractHtmlEvidence(html: string, finalUrl: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([\s\S]*?)["']/i)
    || html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+property=["']og:title["']/i)
  const title = decodeHtmlEntities((titleMatch?.[1] || ogTitleMatch?.[1] || finalUrl).replace(/\s+/g, ' ').trim())

  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i)
    || html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i)
    || html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["']/i)
  const metaDescription = descMatch ? decodeHtmlEntities(descMatch[1].replace(/\s+/g, ' ').trim()) : ''

  const headings: string[] = []
  for (const m of html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)) {
    const cleanH = decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    if (cleanH && !headings.includes(cleanH)) {
      headings.push(cleanH)
      if (headings.length >= 8) break
    }
  }

  const links: Array<{ text: string; href: string }> = []
  for (const m of html.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1].trim()
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    if (text && href && !links.some((l) => l.href === href)) {
      links.push({ text: text.slice(0, 80), href })
      if (links.length >= 8) break
    }
  }

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  const bodyText = decodeHtmlEntities(stripped.replace(/\s+/g, ' ').trim())

  const parts: string[] = []
  if (metaDescription) parts.push(`Description: ${metaDescription}`)
  if (headings.length > 0) parts.push(`Headings: ${headings.join(' | ')}`)
  if (bodyText) parts.push(bodyText.slice(0, 5000))
  if (links.length > 0) {
    parts.push(`Key Links: ${links.map((l) => `${l.text} (${l.href})`).join('; ')}`)
  }

  return {
    title,
    metaDescription,
    headings,
    links,
    excerpt: parts.join('\n\n').slice(0, 6000) || `HTTP response received from ${finalUrl}`,
  }
}

async function safeHttpsFetchFallback(targetUrl: string): Promise<{
  finalUrl: string
  status: number
  title: string
  metaDescription: string
  headings: string[]
  links: Array<{ text: string; href: string }>
  excerpt: string
}> {
  let currentUrl = targetUrl
  let response: Response | null = null

  for (let hop = 0; hop < 5; hop++) {
    await assertSafePublicHttpsUrl(currentUrl)
    const res = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(12_000),
      headers: {
        'user-agent': REALISTIC_UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'cache-control': 'no-cache',
      },
    })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) {
        response = res
        break
      }
      currentUrl = new URL(location, currentUrl).toString()
      continue
    }
    response = res
    break
  }

  if (!response) {
    throw new Error('Too many redirects')
  }

  const contentType = response.headers.get('content-type') || ''
  const rawText = (await response.text()).slice(0, 500_000)

  if (contentType.includes('text/html') || /<html|<head|<body|<title/i.test(rawText)) {
    const extracted = extractHtmlEvidence(rawText, currentUrl)
    return {
      finalUrl: currentUrl,
      status: response.status,
      ...extracted,
    }
  }

  return {
    finalUrl: currentUrl,
    status: response.status,
    title: currentUrl,
    metaDescription: '',
    headings: [],
    links: [],
    excerpt: rawText.replace(/\s+/g, ' ').trim().slice(0, 6000) || `HTTP ${response.status} from ${currentUrl}`,
  }
}

const schema = z.object({
  url: z.string().url().max(512),
  authorized: z.literal(true),
  maxScrolls: z.number().int().min(0).max(3).optional(),
  captureScreenshot: z.boolean().default(true),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const permRow = await getPrisma().systemSetting.findUnique({ where: { key: `agent-permissions:user:${user.id}` }, select: { value: true } })
  const perm = (permRow?.value ?? null) as { allowBrowserAgent?: boolean } | null
  if (perm && perm.allowBrowserAgent === false) {
    return NextResponse.json({ error: 'Browser Agent permission is disabled in Agent Permission Dashboard.' }, { status: 403 })
  }
  const rateStatus = isRateLimitAllowed(await consumeRateLimit('browser-agent', user.id, 10, 3600))
  if (rateStatus === 'limited') {
    return NextResponse.json({ error: 'Browser agent rate limit reached.' }, { status: 429 })
  }
  if (rateStatus === 'unavailable') {
    return NextResponse.json({ error: 'Rate limiting is temporarily unavailable.' }, { status: 503 })
  }

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Explicit authorization and valid HTTPS URL required.' }, { status: 400 })
  }

  try {
    await assertSafePublicHttpsUrl(parsed.data.url)
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Only public HTTPS URLs are permitted.' }, { status: 400 })
  }

  const chromePath = resolveChromiumPath()
  let browser
  const startedAt = Date.now()
  let browserErrorReason = chromePath ? '' : 'Headless Chromium binary unavailable'

  if (chromePath) {
    try {
      browser = await chromium.launch({
        executablePath: chromePath,
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-dev-shm-usage',
          '--disable-extensions',
          '--disable-blink-features=AutomationControlled',
        ],
      })
      const context = await browser.newContext({
        javaScriptEnabled: true,
        acceptDownloads: false,
        ignoreHTTPSErrors: false,
        userAgent: REALISTIC_UA,
        viewport: { width: 1440, height: 900 },
        locale: 'en-US',
        extraHTTPHeaders: {
          'accept-language': 'en-US,en;q=0.9',
        },
      })
      const page = await context.newPage()
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
      })

      // Enforce SSRF & scheme protections on every sub-resource & redirect
      await page.route('**/*', async (route) => {
        const reqUrl = route.request().url()
        if (!isPublicHttpsSyntax(reqUrl)) {
          return route.abort('blockedbyclient')
        }
        if (route.request().isNavigationRequest()) {
          try {
            await assertSafePublicHttpsUrl(reqUrl)
          } catch {
            return route.abort('blockedbyclient')
          }
        }
        return route.continue()
      })

      await page.goto(parsed.data.url, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      const scrolls = parsed.data.maxScrolls ?? 1
      for (let i = 0; i < scrolls; i++) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight))
        await page.waitForTimeout(300)
      }

      const snapshot = await page.evaluate(() => {
        const title = document.title || location.href
        const metaDescription =
          document.querySelector('meta[name="description"]')?.getAttribute('content')
          || document.querySelector('meta[property="og:description"]')?.getAttribute('content')
          || ''
        const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
          .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .slice(0, 8)
        const links = Array.from(document.querySelectorAll('a[href^="http"]'))
          .map((el) => ({
            text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
            href: el.getAttribute('href') || '',
          }))
          .filter((l) => l.text && l.href)
          .slice(0, 8)
        const cloned = document.body ? (document.body.cloneNode(true) as HTMLElement) : null
        if (cloned) {
          cloned.querySelectorAll('script, style, noscript').forEach((el) => el.remove())
        }
        const text = (cloned?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 6000)
        return { title, finalUrl: location.href, text, metaDescription, headings, links }
      })

      if (!isPublicHttpsSyntax(snapshot.finalUrl)) {
        return NextResponse.json({ error: 'Navigation redirected to a disallowed origin.' }, { status: 403 })
      }

      const looksBlocked =
        /just a moment|access denied|attention required|verify you are human|pardon our interruption/i.test(snapshot.title + ' ' + snapshot.text.slice(0, 300))
        && snapshot.text.length < 400

      if (!looksBlocked && (snapshot.text.length >= 40 || snapshot.metaDescription)) {
        let screenshotDataUrl: string | undefined
        if (parsed.data.captureScreenshot) {
          const png = await page.screenshot({ type: 'png', fullPage: false }).catch(() => null)
          if (png && png.byteLength <= 1_500_000) {
            screenshotDataUrl = `data:image/png;base64,${Buffer.from(png).toString('base64')}`
          }
        }

        const excerptParts = [
          snapshot.metaDescription ? `Description: ${snapshot.metaDescription}` : '',
          snapshot.headings.length ? `Headings: ${snapshot.headings.join(' | ')}` : '',
          snapshot.text,
        ].filter(Boolean)

        return NextResponse.json({
          url: snapshot.finalUrl,
          title: snapshot.title,
          excerpt: excerptParts.join('\n\n').slice(0, 6000),
          metaDescription: snapshot.metaDescription,
          headings: snapshot.headings,
          links: snapshot.links,
          screenshotDataUrl,
          untrustedEvidence: true,
          fetchedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAt,
          runtime: 'Chromium Isolated Context',
        })
      }

      browserErrorReason = 'Target returned anti-bot challenge or empty content in headless browser'
    } catch (err) {
      browserErrorReason = err instanceof Error ? err.message : 'Headless browser timed out'
    } finally {
      await browser?.close().catch(() => {})
    }
  }

  // Fallback cleanly to safe server-side HTTPS fetch when Chromium fails/times out or hits anti-bot
  try {
    const fallback = await safeHttpsFetchFallback(parsed.data.url)
    return NextResponse.json({
      url: fallback.finalUrl,
      title: fallback.title,
      excerpt: fallback.excerpt,
      metaDescription: fallback.metaDescription,
      headings: fallback.headings,
      links: fallback.links,
      httpStatus: fallback.status,
      untrustedEvidence: true,
      fetchedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      runtime: 'Safe HTTPS Fetch Fallback',
      fallbackReason: browserErrorReason || undefined,
    })
  } catch (fallbackErr) {
    const reason = fallbackErr instanceof Error ? fallbackErr.message : 'Target unreachable'
    return NextResponse.json(
      { error: `Browser agent and HTTPS fallback could not load the target URL (${reason}).` },
      { status: 502 },
    )
  }
}
