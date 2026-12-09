import { Resolver } from 'node:dns/promises'
import { get } from 'node:https'
import { NextResponse } from 'next/server'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { epornerThumbnailUrl } from '@/lib/media-providers/eporner-player'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DNS_CACHE_TTL_MS = 10 * 60 * 1000
const dnsCache = new Map<string, { addresses: string[]; expiresAt: number }>()

async function resolveHostViaPublicDns(hostname: string): Promise<string[]> {
  const cached = dnsCache.get(hostname)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.addresses
  }
  const resolver = new Resolver({ timeout: 1500, tries: 1 })
  resolver.setServers(['1.1.1.1', '8.8.8.8'])
  const addresses = await resolver.resolve4(hostname)
  if (addresses.length > 0) {
    dnsCache.set(hostname, { addresses, expiresAt: Date.now() + DNS_CACHE_TTL_MS })
  }
  return addresses
}

async function fetchThumbnailWithDnsFallback(url: URL): Promise<{ body: Uint8Array; contentType: string }> {
  const addresses = await resolveHostViaPublicDns(url.hostname)
  const pending = new AbortController()
  const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(4500)])

  try {
    return await Promise.any(
      addresses.slice(0, 4).map(
        (address) =>
          new Promise<{ body: Uint8Array; contentType: string }>((resolve, reject) => {
            const req = get(
              url,
              {
                agent: false,
                family: 4,
                lookup: (_hostname, _options, callback) => callback(null, address, 4),
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
                  Referer: 'https://www.eporner.com/',
                },
                signal,
              },
              (res) => {
                if ((res.statusCode ?? 500) !== 200) {
                  res.resume()
                  reject(new Error(`HTTP_${res.statusCode ?? 500}`))
                  return
                }
                const contentType = res.headers['content-type'] || 'image/jpeg'
                if (!contentType.startsWith('image/')) {
                  res.resume()
                  reject(new Error('NOT_IMAGE'))
                  return
                }
                const chunks: Buffer[] = []
                let bytes = 0
                res.on('data', (chunk: Buffer) => {
                  bytes += chunk.length
                  if (bytes > 5 * 1024 * 1024) {
                    res.destroy(new Error('IMAGE_TOO_LARGE'))
                    return
                  }
                  chunks.push(chunk)
                })
                res.on('error', reject)
                res.on('end', () => {
                  resolve({
                    body: new Uint8Array(Buffer.concat(chunks)),
                    contentType,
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

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }

  const rawUrl = new URL(request.url).searchParams.get('url')
  const safeUrl = epornerThumbnailUrl(rawUrl)
  if (!safeUrl) {
    return NextResponse.json({ error: 'Invalid thumbnail URL.' }, { status: 400 })
  }

  try {
    const { body, contentType } = await fetchThumbnailWithDnsFallback(new URL(safeUrl))
    return new NextResponse(Buffer.from(body), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return NextResponse.json({ error: 'Thumbnail unavailable.' }, { status: 502 })
  }
}
