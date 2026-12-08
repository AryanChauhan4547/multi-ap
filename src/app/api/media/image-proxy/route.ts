import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { NextResponse } from 'next/server'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { canonicalizeImageUrl } from '@/lib/image-engine/dedup'
import { fetchValidatedImage } from '@/lib/image-proxy-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NEGATIVE_CACHE_TTL_MS = 30_000
const negativeImageCache = new Map<string, { expiresAt: number; message: string }>()

function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number)
    return (
      a !== 0 &&
      a !== 10 &&
      a !== 127 &&
      a < 224 &&
      !(a === 100 && b >= 64 && b <= 127) &&
      !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && b >= 168)
    )
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase()
    if (normalized.startsWith('::ffff:')) return isPublicAddress(normalized.slice(7))
    return (
      normalized !== '::1' &&
      normalized !== '::' &&
      !normalized.startsWith('fe8') &&
      !normalized.startsWith('fe9') &&
      !normalized.startsWith('fea') &&
      !normalized.startsWith('feb') &&
      !normalized.startsWith('fc') &&
      !normalized.startsWith('fd')
    )
  }
  return false
}

async function isPublicHost(hostname: string): Promise<boolean> {
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) return false
  if (isIP(hostname)) return isPublicAddress(hostname)
  try {
    const addresses = await lookup(hostname, { all: true, verbatim: true })
    return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address))
  } catch {
    return false
  }
}

async function fetchPublicImage(initialUrl: URL, preferStandardFormat = false) {
  try {
    return await fetchValidatedImage(initialUrl, { isAllowedHost: isPublicHost, preferStandardFormat })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ''
    if (msg === 'HTTP_401' || msg === 'HTTP_403') {
      return fetchValidatedImage(initialUrl, { isAllowedHost: isPublicHost, sendOriginReferer: true, preferStandardFormat })
    }
    throw err
  }
}

function rememberUnavailableImage(url: string, message: string) {
  const now = Date.now()
  for (const [key, entry] of negativeImageCache) {
    if (entry.expiresAt <= now) negativeImageCache.delete(key)
  }
  if (negativeImageCache.size >= 500) {
    const oldest = negativeImageCache.keys().next().value
    if (oldest) negativeImageCache.delete(oldest)
  }
  negativeImageCache.set(url, { expiresAt: now + NEGATIVE_CACHE_TTL_MS, message })
}

function buildSafeFilename(rawName: string | null, contentType: string): string {
  const base = (rawName ?? 'photo')
    .normalize('NFKC')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'photo'

  const ext = contentType.includes('png')
    ? 'png'
    : contentType.includes('webp')
      ? 'webp'
      : contentType.includes('gif')
        ? 'gif'
        : contentType.includes('avif')
          ? 'avif'
          : 'jpg'

  return `${base}.${ext}`
}

export async function GET(request: Request) {
  if (!isTrustedSameOriginRead(request)) {
    return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  }
  const { searchParams } = new URL(request.url)
  const rawUrl = searchParams.get('url')
  const isDownload = searchParams.get('download') === '1'
  const requestedFilename = searchParams.get('filename')

  if (!rawUrl || rawUrl.length > 4096) {
    return NextResponse.json({ error: 'A valid image URL is required.' }, { status: 400 })
  }
  let imageUrl: URL
  try {
    imageUrl = new URL(rawUrl)
  } catch {
    return NextResponse.json({ error: 'A valid image URL is required.' }, { status: 400 })
  }
  if (imageUrl.protocol !== 'https:' && imageUrl.protocol !== 'http:') {
    return NextResponse.json({ error: 'A valid HTTP(S) image URL is required.' }, { status: 400 })
  }
  const negativeEntry = negativeImageCache.get(imageUrl.href)
  if (negativeEntry && negativeEntry.expiresAt > Date.now()) {
    return NextResponse.json({ error: negativeEntry.message }, { status: 502, headers: { 'Cache-Control': 'private, max-age=30' } })
  }
  if (negativeEntry) negativeImageCache.delete(imageUrl.href)
  try {
    const { bytes, contentType } = await fetchPublicImage(imageUrl, isDownload)
    if (isDownload) {
      // Non-blocking download counter update for genuine trending demand signals
      const canonical = canonicalizeImageUrl(imageUrl.href)
      void getPrisma()
        .indexedImage.updateMany({
          where: { OR: [{ canonicalUrl: canonical }, { fullUrl: imageUrl.href }] },
          data: { downloadCount: { increment: 1 }, hasTrendingSignals: true },
        })
        .catch(() => {})
    }
    const disposition = isDownload
      ? `attachment; filename="${buildSafeFilename(requestedFilename, contentType)}"`
      : 'inline'

    return new Response(bytes, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': disposition,
        'Cache-Control': isDownload ? 'private, no-store' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Image proxy failed.'
    rememberUnavailableImage(imageUrl.href, message)
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
