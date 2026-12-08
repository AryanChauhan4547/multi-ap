import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit } from '@/lib/rate-limit'
import { getPrisma } from '@/lib/prisma'
import { assertSafePublicHttpsUrl } from '@/lib/url-safety'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const crawlSchema = z.object({
  url: z.string().trim().url().max(512),
  authorized: z.literal(true),
}).strict()

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const re1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([\\s\\S]*?)["'][^>]*>`,
    'i',
  )
  const re2 = new RegExp(
    `<meta[^>]*content=["']([\\s\\S]*?)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i',
  )
  const raw = html.match(re1)?.[1] ?? html.match(re2)?.[1] ?? ''
  return decodeHtmlEntities(raw).replace(/\s+/g, ' ').trim()
}

function extractJsonObjectAfterMarker(html: string, marker: RegExp): unknown | null {
  const match = marker.exec(html)
  if (!match) return null
  const start = html.indexOf('{', match.index + match[0].length - 1)
  if (start === -1) return null
  let depth = 0
  let inString = false
  let escaped = false
  const limit = Math.min(html.length, start + 1_200_000)
  for (let i = start; i < limit; i++) {
    const ch = html[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1))
        } catch {
          return null
        }
      }
    }
  }
  return null
}

function collectYouTubeText(node: unknown, out: string[], seen: Set<string>, depth = 0): void {
  if (depth > 18 || out.length > 150 || !node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectYouTubeText(item, out, seen, depth + 1)
    return
  }
  const obj = node as Record<string, unknown>
  // Video renderer / grid video / rich item
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    const vr = obj.videoRenderer as Record<string, unknown>
    const title = extractYtRuns(vr.title)
    const desc = extractYtRuns(vr.descriptionSnippet)
    const published = extractYtRuns(vr.publishedTimeText)
    const views = extractYtRuns(vr.shortViewCountText ?? vr.viewCountText)
    if (title && !seen.has(title)) {
      seen.add(title)
      const meta = [published, views].filter(Boolean).join(' · ')
      out.push(`Video: ${title}${meta ? ` (${meta})` : ''}${desc ? ` — ${desc}` : ''}`)
    }
  }
  // Channel metadata
  if (obj.channelMetadataRenderer && typeof obj.channelMetadataRenderer === 'object') {
    const cm = obj.channelMetadataRenderer as Record<string, unknown>
    if (typeof cm.title === 'string' && !seen.has(`ch:${cm.title}`)) {
      seen.add(`ch:${cm.title}`)
      out.push(`Channel: ${cm.title}`)
    }
    if (typeof cm.description === 'string' && cm.description.trim()) {
      out.push(`Channel Description: ${cm.description.trim()}`)
    }
  }
  // Video primary info / details
  if (obj.videoDetails && typeof obj.videoDetails === 'object') {
    const vd = obj.videoDetails as Record<string, unknown>
    if (typeof vd.title === 'string' && !seen.has(`vd:${vd.title}`)) {
      seen.add(`vd:${vd.title}`)
      out.push(`Video Title: ${vd.title}`)
    }
    if (typeof vd.author === 'string') out.push(`Author: ${vd.author}`)
    if (typeof vd.shortDescription === 'string' && vd.shortDescription.trim()) {
      out.push(`Video Description:\n${vd.shortDescription.trim().slice(0, 8000)}`)
    }
    if (Array.isArray(vd.keywords) && vd.keywords.length) {
      out.push(`Keywords: ${vd.keywords.slice(0, 25).join(', ')}`)
    }
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectYouTubeText(val, out, seen, depth + 1)
    }
  }
}

function extractYtRuns(field: unknown): string {
  if (!field || typeof field !== 'object') return ''
  const obj = field as Record<string, unknown>
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim()
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string' ? (r as Record<string, unknown>).text : ''))
      .join('')
      .trim()
  }
  return ''
}

async function fetchYouTubeFeedIfAvailable(html: string): Promise<string[]> {
  const channelIdMatch =
    html.match(/"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{20,})"/) ??
    html.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/)
  const channelId = channelIdMatch?.[1]
  if (!channelId) return []

  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`
  try {
    await assertSafePublicHttpsUrl(feedUrl)
    const res = await fetch(feedUrl, {
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: { 'user-agent': 'OmniAIStudio/1.0 (authorized website knowledge importer)' },
    })
    if (!res.ok) return []
    const xml = (await res.text()).slice(0, 400_000)
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? []
    const lines: string[] = []
    for (const entry of entries.slice(0, 15)) {
      const title = decodeHtmlEntities(entry.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim()
      const published = entry.match(/<published>([\s\S]*?)<\/published>/i)?.[1]?.slice(0, 10) ?? ''
      const desc = decodeHtmlEntities(entry.match(/<media:description>([\s\S]*?)<\/media:description>/i)?.[1] ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 400)
      if (title) {
        lines.push(`Video${published ? ` (${published})` : ''}: ${title}${desc ? ` — ${desc}` : ''}`)
      }
    }
    return lines
  } catch {
    return []
  }
}

async function extractReadableText(
  html: string,
  url: string,
): Promise<{ title: string; text: string }> {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const ogTitle = extractMetaContent(html, 'property', 'og:title')
  const rawTitle = ogTitle || decodeHtmlEntities(titleMatch?.[1] ?? url)
  const title = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 200) || url

  const sections: string[] = []

  const metaDesc = extractMetaContent(html, 'name', 'description')
  const ogDesc = extractMetaContent(html, 'property', 'og:description')
  if (ogDesc || metaDesc) {
    sections.push(`Summary: ${ogDesc || metaDesc}`)
  }

  // Extract JSON-LD structured content if present
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]) as Record<string, unknown>
      const headline = typeof parsed.headline === 'string' ? parsed.headline : typeof parsed.name === 'string' ? parsed.name : ''
      const description = typeof parsed.description === 'string' ? parsed.description : ''
      const articleBody = typeof parsed.articleBody === 'string' ? parsed.articleBody : ''
      const combined = [headline, description, articleBody].filter(Boolean).join('\n')
      if (combined.trim()) sections.push(combined.trim().slice(0, 15_000))
    } catch {
      // Ignore malformed JSON-LD
    }
  }

  // Special handling for YouTube pages (SPA where content lives in ytInitialData / RSS)
  const host = new URL(url).hostname.toLowerCase()
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    const ytLines: string[] = []
    const seen = new Set<string>()
    const playerData = extractJsonObjectAfterMarker(html, /ytInitialPlayerResponse\s*=\s*\{/)
    if (playerData) collectYouTubeText(playerData, ytLines, seen)
    const initialData = extractJsonObjectAfterMarker(html, /ytInitialData\s*=\s*\{/)
    if (initialData) collectYouTubeText(initialData, ytLines, seen)
    if (ytLines.length < 5) {
      const feedLines = await fetchYouTubeFeedIfAvailable(html)
      for (const fl of feedLines) {
        if (!seen.has(fl)) {
          seen.add(fl)
          ytLines.push(fl)
        }
      }
    }
    if (ytLines.length > 0) {
      sections.push(ytLines.join('\n'))
    }
  }

  const stripped = decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()

  if (stripped.length > 0) {
    sections.push(stripped)
  }

  const text = sections.join('\n\n').trim().slice(0, 120_000)
  return { title, text }
}

export async function POST(request: Request, { params }: { params: Promise<{ baseId: string }> }) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Platform access required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const rl = (await consumeRateLimit('knowledge-crawl', user.id, 20, 3600)) as { status: string } | boolean
  if ((typeof rl === 'boolean' ? !rl : rl.status !== 'ok')) {
    const limited = (typeof rl === 'boolean' ? !rl : rl.status === 'limited')
    return NextResponse.json({ error: limited ? 'Website import limit reached.' : 'Rate limiting unavailable.' }, { status: limited ? 429 : 503 })
  }

  const { baseId } = await params
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(baseId)) return NextResponse.json({ error: 'Invalid base ID.' }, { status: 400 })

  const db = getPrisma()
  const base = await db.knowledgeBase.findFirst({ where: { id: baseId, userId: user.id }, select: { id: true } })
  if (!base) return NextResponse.json({ error: 'Knowledge base not found.' }, { status: 404 })

  const body = await readBoundedJsonRequest(request, 2048)
  if (!body.ok) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const parsed = crawlSchema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Provide an explicit authorization and valid HTTPS URL.' }, { status: 400 })

  try {
    let currentUrl = parsed.data.url
    let response: Response | null = null
    // Follow at most 3 redirects while checking SSRF on every hop
    for (let hop = 0; hop < 4; hop++) {
      await assertSafePublicHttpsUrl(currentUrl)
      const res = await fetch(currentUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
        headers: {
          'user-agent': 'OmniAIStudio/1.0 (authorized website knowledge importer)',
          'accept': 'text/html,application/xhtml+xml,text/plain,text/markdown;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      })
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location')
        if (!loc) throw new Error('Invalid redirect without location.')
        currentUrl = new URL(loc, currentUrl).toString()
        continue
      }
      response = res
      break
    }

    if (!response) {
      return NextResponse.json({ error: 'Too many redirects while fetching target URL.' }, { status: 502 })
    }
    if (!response.ok) {
      return NextResponse.json({ error: `Target URL returned HTTP ${response.status}.` }, { status: 502 })
    }
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html') && !contentType.includes('text/plain') && !contentType.includes('text/markdown')) {
      return NextResponse.json({ error: 'Only HTML, plain text, or Markdown webpages can be imported.' }, { status: 415 })
    }

    const raw = (await response.text()).slice(0, 2_500_000)
    const { title, text } = contentType.includes('text/html')
      ? await extractReadableText(raw, currentUrl)
      : { title: currentUrl, text: raw.slice(0, 120_000).trim() }

    if (text.length < 20) {
      return NextResponse.json({ error: 'Target page contained no extractable text content.' }, { status: 422 })
    }

    const doc = await db.knowledgeDocument.create({
      data: {
        baseId: base.id,
        title,
        content: `Source URL: ${currentUrl}\nImported At: ${new Date().toISOString()}\n\n${text}`,
        fileName: currentUrl,
        fileType: contentType.includes('text/html') ? 'text/html' : 'text/plain',
        fileSize: Buffer.byteLength(text),
        status: 'READY',
      },
      select: { id: true, title: true, fileName: true, fileSize: true },
    })

    return NextResponse.json(
      { document: doc, canonicalUrl: currentUrl, title: doc.title, url: currentUrl },
      { status: 201 },
    )
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Website import blocked or failed.' }, { status: 400 })
  }
}
