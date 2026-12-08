import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { NextResponse } from 'next/server'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { consumeRateLimit, getClientAddress } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BYTES = 25 * 1024 * 1024
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

function isPublicAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number)
    return a !== 0 && a !== 10 && a !== 127 && a < 224
      && !(a === 100 && b >= 64 && b <= 127)
      && !(a === 169 && b === 254)
      && !(a === 172 && b >= 16 && b <= 31)
      && !(a === 192 && b === 168)
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase()
    if (normalized.startsWith('::ffff:')) return isPublicAddress(normalized.slice(7))
    return normalized !== '::1' && normalized !== '::' && !normalized.startsWith('fe8')
      && !normalized.startsWith('fe9') && !normalized.startsWith('fea') && !normalized.startsWith('feb')
      && !normalized.startsWith('fc') && !normalized.startsWith('fd')
  }
  return false
}

async function isPublicHost(hostname: string) {
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) return false
  if (isIP(hostname)) return isPublicAddress(hostname)
  try {
    const addresses = await lookup(hostname, { all: true, verbatim: true })
    return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address))
  } catch {
    return false
  }
}

async function fetchPublicImage(initialUrl: URL) {
  let current = initialUrl
  for (let redirects = 0; redirects <= 4; redirects++) {
    if (current.protocol !== 'https:' || current.username || current.password || !(await isPublicHost(current.hostname))) {
      throw new Error('Image host is not allowed.')
    }
    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      headers: { accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif' },
    })
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      if (!location || redirects === 4) throw new Error('Image source redirected too many times.')
      current = new URL(location, current)
      continue
    }
    if (!response.ok) throw new Error('Image source rejected the download.')
    const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
    if (!contentType.startsWith('image/')) throw new Error('The selected source did not return an image.')
    const length = Number(response.headers.get('content-length'))
    if (Number.isFinite(length) && length > MAX_BYTES) throw new Error('Image is larger than the 25 MB download limit.')
    const reader = response.body?.getReader()
    if (!reader) throw new Error('Image source returned an empty response.')
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) {
        await reader.cancel()
        throw new Error('Image is larger than the 25 MB download limit.')
      }
      chunks.push(value)
    }
    return { bytes: Buffer.concat(chunks), contentType }
  }
  throw new Error('Image source could not be reached.')
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  const address = getClientAddress(request.headers)
  if (!address) return NextResponse.json({ error: 'Image download is unavailable from this network.' }, { status: 503 })
  const rateLimit = await consumeRateLimit('research-image-download', address, 60, 3600)
  if (rateLimit.status === 'limited') return NextResponse.json({ error: 'Image download limit reached. Try again later.' }, { status: 429 })
  if (rateLimit.status === 'unavailable') return NextResponse.json({ error: 'Image download is temporarily unavailable.' }, { status: 503 })
  const rawUrl = new URL(request.url).searchParams.get('url')
  if (!rawUrl || rawUrl.length > 4096) return NextResponse.json({ error: 'A valid image URL is required.' }, { status: 400 })
  let imageUrl: URL
  try { imageUrl = new URL(rawUrl) } catch { return NextResponse.json({ error: 'A valid image URL is required.' }, { status: 400 }) }
  try {
    const { bytes, contentType } = await fetchPublicImage(imageUrl)
    return new Response(bytes, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': 'attachment; filename="image-download"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Image download failed.'
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
