import { Resolver } from 'node:dns/promises'
import type { IncomingMessage } from 'node:http'
import { get } from 'node:https'
import { NextResponse } from 'next/server'
import { hasAdultVideoAccess } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { epornerOrigin } from '@/lib/media-providers/eporner-player'

export const dynamic = 'force-dynamic'

const VIDEO_ID_RE = /^[A-Za-z0-9]{11}$/
const STREAM_CACHE_TTL_MS = 10 * 60 * 1000
const DNS_CACHE_TTL_MS = 10 * 60 * 1000

type QualitySource = { label: string; url: string }
const streamSourcesCache = new Map<string, { sources: QualitySource[]; expiresAt: number }>()
const dnsCache = new Map<string, { addresses: string[]; expiresAt: number }>()

function isAllowedEpornerHost(hostname: string): boolean {
  return hostname === 'eporner.com' || hostname.endsWith('.eporner.com')
}

function validateStreamUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null
    if (!isAllowedEpornerHost(parsed.hostname)) return null
    return parsed
  } catch {
    return null
  }
}

function calcEpornerXhrHash(hexHash: string): string {
  return [0, 8, 16, 24]
    .map((offset) => parseInt(hexHash.slice(offset, offset + 8), 16).toString(36))
    .join('')
}

async function resolveIpv4ViaPublicDns(hostname: string): Promise<string[]> {
  const cached = dnsCache.get(hostname)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.addresses
  }
  const resolver = new Resolver({ timeout: 2000, tries: 2 })
  resolver.setServers(['1.1.1.1', '8.8.8.8', '9.9.9.9'])
  const addresses = await resolver.resolve4(hostname)
  if (addresses.length > 0) {
    dnsCache.set(hostname, { addresses, expiresAt: Date.now() + DNS_CACHE_TTL_MS })
  }
  return addresses
}

async function fetchTextWithDnsFallbackOnce(
  url: URL,
  headers: Record<string, string>,
  timeoutMs = 5000,
): Promise<{ status: number; body: string }> {
  const addresses = await resolveIpv4ViaPublicDns(url.hostname)
  const pending = new AbortController()
  const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(timeoutMs)])
  try {
    return await Promise.any(
      addresses.slice(0, 6).map(
        (address) =>
          new Promise<{ status: number; body: string }>((resolve, reject) => {
            const req = get(
              url,
              {
                agent: false,
                family: 4,
                lookup: (_hostname, _options, callback) => callback(null, address, 4),
                headers,
                signal,
              },
              (res) => {
                const chunks: Buffer[] = []
                let total = 0
                res.on('data', (chunk: Buffer) => {
                  total += chunk.length
                  if (total > 4 * 1024 * 1024) {
                    res.destroy(new Error('Response too large'))
                    return
                  }
                  chunks.push(chunk)
                })
                res.on('error', reject)
                res.on('end', () => {
                  resolve({
                    status: res.statusCode ?? 502,
                    body: Buffer.concat(chunks).toString('utf8'),
                  })
                })
              },
            )
            req.on('error', reject)
          }),
      ),
    )
  } finally {
    pending.abort()
  }
}

async function fetchTextWithDnsFallback(
  url: URL,
  headers: Record<string, string>,
  timeoutMs = 5000,
): Promise<{ status: number; body: string }> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetchTextWithDnsFallbackOnce(url, headers, timeoutMs)
    } catch (error) {
      lastError = error
      dnsCache.delete(url.hostname)
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 150))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream text request failed')
}

async function resolveEpornerSources(id: string): Promise<QualitySource[]> {
  const cached = streamSourcesCache.get(id)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.sources
  }

  const embedUrl = new URL(`/embed/${id}/`, epornerOrigin)
  const embedRes = await fetchTextWithDnsFallback(embedUrl, {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    Referer: `${epornerOrigin}/`,
  })
  if (embedRes.status !== 200) return []

  const hashMatch = embedRes.body.match(/EP\.video\.player\.hash\s*=\s*['"]([0-9a-f]{32})['"]/i)
  if (!hashMatch) return []

  const xhrHash = calcEpornerXhrHash(hashMatch[1])
  const xhrUrl = new URL(
    `/xhr/video/${id}?hash=${encodeURIComponent(xhrHash)}&domain=www.eporner.com&fallback=false&embed=true&supportedFormats=mp4`,
    epornerOrigin,
  )
  const xhrRes = await fetchTextWithDnsFallback(xhrUrl, {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    Referer: embedUrl.href,
  })
  if (xhrRes.status !== 200) return []

  const parsed = JSON.parse(xhrRes.body) as {
    available?: boolean
    sources?: { mp4?: Record<string, { src?: string }> }
  }
  if (!parsed.available || !parsed.sources?.mp4) return []

  const preferredOrder = ['2160p', '4k', '1440p', '1080p', '720p hd', '720p', '480p', '360p', '240p']
  const entries = Object.entries(parsed.sources.mp4)
  entries.sort(([a], [b]) => {
    const ai = preferredOrder.findIndex((q) => a.toLowerCase().includes(q))
    const bi = preferredOrder.findIndex((q) => b.toLowerCase().includes(q))
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
  })

  const sources: QualitySource[] = []
  for (const [label, source] of entries) {
    if (!source?.src) continue
    const validated = validateStreamUrl(source.src)
    if (validated) {
      sources.push({ label, url: validated.href })
    }
  }
  if (sources.length > 0) {
    streamSourcesCache.set(id, { sources, expiresAt: Date.now() + STREAM_CACHE_TTL_MS })
  }
  return sources
}

function pickCandidateUrls(sources: QualitySource[], requestedQuality: string | null): URL[] {
  if (sources.length === 0) return []
  if (requestedQuality) {
    const exact = sources.find((s) => s.label.toLowerCase() === requestedQuality.toLowerCase())
    const url = exact ? validateStreamUrl(exact.url) : null
    if (url) return [url]
  }
  const urls: URL[] = []
  for (const s of sources) {
    const parsed = validateStreamUrl(s.url)
    if (parsed) urls.push(parsed)
  }
  return urls
}

async function openUpstreamStreamOnce(
  url: URL,
  address: string,
  rangeHeader: string | null,
  redirectDepth = 0,
): Promise<{ res: IncomingMessage; destroy: () => void }> {
  if (redirectDepth > 3) {
    throw new Error('Too many redirects')
  }

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    Referer: `${epornerOrigin}/`,
  }
  if (rangeHeader) headers.Range = rangeHeader

  return await new Promise((resolve, reject) => {
    let settled = false
    const connectTimer = setTimeout(() => {
      if (settled) return
      settled = true
      req.destroy(new Error('Upstream video CDN connect timeout'))
    }, 8000)

    const req = get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_hostname, _options, callback) => callback(null, address, 4),
        headers,
      },
      (res) => {
        clearTimeout(connectTimer)
        const status = res.statusCode ?? 502
        if ((status === 301 || status === 302 || status === 307 || status === 308) && res.headers.location) {
          res.resume()
          const nextUrl = validateStreamUrl(new URL(res.headers.location, url).href)
          if (!nextUrl) {
            settled = true
            reject(new Error('Disallowed redirect target'))
            return
          }
          openUpstreamStream(nextUrl, rangeHeader, redirectDepth + 1).then(
            (val) => {
              settled = true
              resolve(val)
            },
            (err) => {
              settled = true
              reject(err)
            },
          )
          return
        }
        settled = true
        resolve({
          res,
          destroy: () => {
            res.destroy()
            req.destroy()
          },
        })
      },
    )
    req.on('error', (err) => {
      clearTimeout(connectTimer)
      if (!settled) {
        settled = true
        reject(err)
      }
    })
  })
}

async function openUpstreamStream(
  url: URL,
  rangeHeader: string | null,
  redirectDepth = 0,
): Promise<{ res: IncomingMessage; destroy: () => void }> {
  if (redirectDepth > 3) {
    throw new Error('Too many redirects')
  }
  const addresses = await resolveIpv4ViaPublicDns(url.hostname)
  if (addresses.length === 0) throw new Error('Could not resolve video CDN host')

  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const address = addresses[attempt % addresses.length]
    try {
      const candidate = await openUpstreamStreamOnce(url, address, rangeHeader, redirectDepth)
      const status = candidate.res.statusCode ?? 502
      if (status >= 500 && attempt < 2) {
        candidate.destroy()
        await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)))
        continue
      }
      return candidate
    } catch (error) {
      lastError = error
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Could not open upstream video stream')
}

async function openCandidateStream(
  urls: URL[],
  rangeHeader: string | null,
): Promise<{ res: IncomingMessage; destroy: () => void }> {
  let lastError: unknown
  for (const url of urls.slice(0, 3)) {
    try {
      const candidate = await openUpstreamStream(url, rangeHeader)
      const status = candidate.res.statusCode ?? 502
      if (status < 400 || status === 403 || status === 410) {
        return candidate
      }
      candidate.destroy()
      lastError = new Error(`Upstream status ${status}`)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('All candidate stream edges failed')
}

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user || !hasAdultVideoAccess(user) || !user.ageConsentGiven) {
    return NextResponse.json({ error: 'Restricted video source.' }, { status: 403 })
  }

  const searchParams = new URL(request.url).searchParams
  const id = searchParams.get('id')?.trim() ?? ''
  if (!VIDEO_ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid video id.' }, { status: 400 })
  }
  const wantMeta = searchParams.get('meta') === '1'
  const requestedQuality = searchParams.get('quality')?.trim() || null

  try {
    const sources = await resolveEpornerSources(id)
    if (wantMeta) {
      return NextResponse.json(
        {
          qualities: sources.map((s) => s.label),
          defaultQuality: sources[0]?.label ?? null,
        },
        { headers: { 'Cache-Control': 'private, no-store' } },
      )
    }

    const candidateUrls = pickCandidateUrls(sources, requestedQuality)
    if (candidateUrls.length === 0) {
      return NextResponse.json({ error: 'Video stream unavailable.' }, { status: 404 })
    }

    const rangeHeader = request.headers.get('range')
    let upstream = await openCandidateStream(candidateUrls, rangeHeader)
    if (upstream.res.statusCode === 403 || upstream.res.statusCode === 410) {
      upstream.destroy()
      streamSourcesCache.delete(id)
      const freshSources = await resolveEpornerSources(id)
      const freshUrls = pickCandidateUrls(freshSources, requestedQuality)
      if (freshUrls.length === 0) {
        return NextResponse.json({ error: 'Video stream unavailable.' }, { status: 404 })
      }
      upstream = await openCandidateStream(freshUrls, rangeHeader)
    }

    const status = upstream.res.statusCode ?? 200
    if (status >= 400) {
      upstream.destroy()
      return NextResponse.json({ error: 'Upstream video stream failed.' }, { status: 502 })
    }

    const responseHeaders = new Headers()
    responseHeaders.set('Content-Type', upstream.res.headers['content-type'] || 'video/mp4')
    responseHeaders.set('Accept-Ranges', upstream.res.headers['accept-ranges'] || 'bytes')
    responseHeaders.set('Cache-Control', 'private, no-store')
    if (upstream.res.headers['content-length']) {
      responseHeaders.set('Content-Length', upstream.res.headers['content-length'])
    }
    if (upstream.res.headers['content-range']) {
      responseHeaders.set('Content-Range', upstream.res.headers['content-range'])
    }

    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        upstream.res.on('data', (chunk: Buffer) => {
          try {
            controller.enqueue(new Uint8Array(chunk))
          } catch {
            upstream.destroy()
          }
        })
        upstream.res.on('end', () => {
          try {
            controller.close()
          } catch {
            // stream already closed
          }
        })
        upstream.res.on('error', (err: Error) => {
          try {
            controller.error(err)
          } catch {
            // stream already closed
          }
        })
      },
      cancel() {
        upstream.destroy()
      },
    })

    return new NextResponse(body, { status, headers: responseHeaders })
  } catch {
    return NextResponse.json({ error: 'Could not stream video.' }, { status: 502 })
  }
}
