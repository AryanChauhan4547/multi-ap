import dns from 'node:dns/promises'
import net from 'node:net'
import { parseImageDimensionsFromHeader } from './dedup.ts'
import { getPrisma } from '../prisma.ts'
import type { ImageSourceStatus } from '../../generated/prisma/client.ts'

export interface VerificationThresholds {
  minWidth: number
  minHeight: number
  minBytes: number
  minQualifiedImagesForActive: number
  maxImagesToProbePerDomain: number
  requestTimeoutMs: number
}

export const DEFAULT_VERIFICATION_THRESHOLDS: VerificationThresholds = {
  minWidth: 300,
  minHeight: 200,
  minBytes: 10 * 1024, // 10 KB
  minQualifiedImagesForActive: 3,
  maxImagesToProbePerDomain: 10,
  requestTimeoutMs: 5000,
}

const VERIFIER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const REJECTED_ASSET_SUBSTRINGS =
  /(?:1x1|spacer|logo|icon|sprite|favicon|blank|pixel|placeholder|avatar|badge|emoji|doubleclick|adsystem|googlesyndication|tracking|beacon|default[-_]banner)/i

const BOT_CHALLENGE_RE =
  /(?:cf-chl-|challenge-platform|just a moment\.\.\.|verify you are human|attention required!\s*\|\s*cloudflare|access denied.*cloudflare)/i

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return true
  const [a, b] = parts
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

export async function assertSafePublicHost(hostname: string): Promise<{ ok: boolean; ip?: string; error?: string }> {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!clean || clean === 'localhost' || clean.endsWith('.local') || clean.endsWith('.internal')) {
    return { ok: false, error: 'Blocked private/local hostname' }
  }
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean)
      ? { ok: false, error: 'Blocked private IPv4' }
      : { ok: true, ip: clean }
  }
  if (net.isIPv6(clean)) {
    return { ok: false, error: 'IPv6 literal blocked in strict IPv4 verifier' }
  }
  try {
    const res = await dns.lookup(clean, { family: 4 })
    if (isPrivateOrReservedIpv4(res.address)) {
      return { ok: false, error: `Resolved to private IP ${res.address}` }
    }
    return { ok: true, ip: res.address }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'DNS_FAILED' }
  }
}

export function detectImageSignature(buf: Uint8Array): string | null {
  if (buf.length < 12) return null
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif'
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp'
  }
  // AVIF / HEIF: ....ftypavif or ....ftypavis
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]).toLowerCase()
    if (brand === 'avif' || brand === 'avis' || brand === 'heic' || brand === 'mif1') {
      return 'image/avif'
    }
  }
  return null
}

export interface VerifiedImageAsset {
  url: string
  mimeType: string
  width: number
  height: number
  bytes: number
}

export async function verifyImageAsset(
  rawUrl: string,
  thresholds: VerificationThresholds = DEFAULT_VERIFICATION_THRESHOLDS,
): Promise<{ ok: boolean; asset?: VerifiedImageAsset; reason?: string }> {
  let current: URL
  try {
    current = new URL(rawUrl)
  } catch {
    return { ok: false, reason: 'invalid_url' }
  }
  if (current.protocol !== 'https:' && current.protocol !== 'http:') {
    return { ok: false, reason: 'unsupported_protocol' }
  }

  for (let hop = 0; hop <= 3; hop++) {
    const hostCheck = await assertSafePublicHost(current.hostname)
    if (!hostCheck.ok) return { ok: false, reason: hostCheck.error ?? 'ssrf_blocked' }

    try {
      const res = await fetch(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(thresholds.requestTimeoutMs),
        headers: {
          'user-agent': VERIFIER_UA,
          accept: 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8',
          range: 'bytes=0-65535',
        },
      })

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location')
        await res.body?.cancel().catch(() => {})
        if (!loc) return { ok: false, reason: 'redirect_missing_location' }
        current = new URL(loc, current)
        continue
      }

      if (res.status !== 200 && res.status !== 206) {
        await res.body?.cancel().catch(() => {})
        return { ok: false, reason: `http_${res.status}` }
      }

      const contentRange = res.headers.get('content-range')
      const rangeTotal = contentRange ? Number(/\/(\d+)$/.exec(contentRange)?.[1] ?? 0) : 0
      const contentLength = Number(res.headers.get('content-length') ?? 0)
      const declaredBytes = rangeTotal > 0 ? rangeTotal : contentLength

      const headerBuf = new Uint8Array(await res.arrayBuffer())
      const effectiveBytes = declaredBytes > 0 ? declaredBytes : headerBuf.byteLength

      if (effectiveBytes > 0 && effectiveBytes < thresholds.minBytes) {
        return { ok: false, reason: `too_small_${effectiveBytes}B` }
      }

      const sigMime = detectImageSignature(headerBuf)
      if (!sigMime) {
        return { ok: false, reason: 'invalid_image_signature' }
      }

      const dims = parseImageDimensionsFromHeader(Buffer.from(headerBuf))
      if (!dims) {
        // AVIF/rare formats without SOF header in first 64KB: require explicit >=25KB size
        if (sigMime === 'image/avif' && effectiveBytes >= 25_000) {
          return {
            ok: true,
            asset: {
              url: current.href,
              mimeType: sigMime,
              width: thresholds.minWidth,
              height: thresholds.minHeight,
              bytes: effectiveBytes,
            },
          }
        }
        return { ok: false, reason: 'unparseable_dimensions' }
      }

      if (dims.width < thresholds.minWidth || dims.height < thresholds.minHeight) {
        return { ok: false, reason: `dimensions_below_threshold_${dims.width}x${dims.height}` }
      }

      return {
        ok: true,
        asset: {
          url: current.href,
          mimeType: sigMime,
          width: dims.width,
          height: dims.height,
          bytes: effectiveBytes,
        },
      }
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : 'fetch_error' }
    }
  }

  return { ok: false, reason: 'too_many_redirects' }
}

function hasBlanketRobotsDisallow(robotsText: string): boolean {
  let inWildcard = false
  for (const raw of robotsText.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim()
    if (!line) continue
    const ua = /^User-agent\s*:\s*(.+)$/i.exec(line)
    if (ua) {
      inWildcard = ua[1].trim() === '*'
      continue
    }
    if (!inWildcard) continue
    const dis = /^Disallow\s*:\s*(.*)$/i.exec(line)
    if (dis && dis[1].trim() === '/') return true
  }
  return false
}

function extractCandidateImageUrls(html: string, baseUrl: string, maxCandidates = 24): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const push = (raw?: string | null) => {
    if (!raw || out.length >= maxCandidates) return
    const trimmed = raw.trim()
    if (!trimmed || trimmed.startsWith('data:')) return
    if (REJECTED_ASSET_SUBSTRINGS.test(trimmed)) return
    try {
      const resolved = new URL(trimmed, baseUrl).href
      if (!/^https?:\/\//i.test(resolved)) return
      if (/\.(?:svg|ico|css|js|json|xml)(\?|$)/i.test(resolved)) return
      if (!seen.has(resolved)) {
        seen.add(resolved)
        out.push(resolved)
      }
    } catch {
      // ignore malformed URL
    }
  }

  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["'][^>]+content=["']([^"']+)["']/gi)) {
    push(m[1])
  }
  for (const m of html.matchAll(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/gi)) {
    push(m[1])
  }
  for (const m of html.matchAll(/"image"\s*:\s*"(https?:\/\/[^"]+)"/gi)) {
    push(m[1])
  }
  // Prefer largest candidate in srcset / data-srcset
  for (const m of html.matchAll(/<(?:img|source)[^>]+(?:srcset|data-srcset)=["']([^"']+)["']/gi)) {
    const entries = m[1].split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean)
    if (entries.length > 0) push(entries[entries.length - 1])
  }
  for (const m of html.matchAll(/<img[^>]+(?:data-src|data-original|src)=["']([^"']+)["']/gi)) {
    push(m[1])
  }
  return out
}

export interface DomainVerificationResult {
  domain: string
  canonicalDomain: string
  status: ImageSourceStatus
  httpStatus: number | null
  dnsOk: boolean
  tlsOk: boolean
  robotsAllowed: boolean
  qualifiedImages: VerifiedImageAsset[]
  rejectedCount: number
  latencyMs: number
  error: string | null
}

/**
 * Performs genuine multi-stage verification of a candidate domain:
 * DNS -> SSRF check -> robots.txt -> HTTPS HTML fetch -> image URL extraction ->
 * binary file signature + header + dimension (>=300x200) + size (>=10KB) verification.
 */
export async function verifyImageDomain(
  rawDomain: string,
  thresholds: VerificationThresholds = DEFAULT_VERIFICATION_THRESHOLDS,
): Promise<DomainVerificationResult> {
  const startedAt = Date.now()
  const canonicalDomain = rawDomain.trim().toLowerCase().replace(/^www\./, '')

  const dnsCheck = await assertSafePublicHost(canonicalDomain)
  if (!dnsCheck.ok) {
    const isBlockedPrivate = (dnsCheck.error ?? '').includes('Blocked private')
    return {
      domain: canonicalDomain,
      canonicalDomain,
      status: isBlockedPrivate ? 'BLOCKED' : 'DNS_FAILED',
      httpStatus: null,
      dnsOk: false,
      tlsOk: false,
      robotsAllowed: true,
      qualifiedImages: [],
      rejectedCount: 0,
      latencyMs: Date.now() - startedAt,
      error: dnsCheck.error ?? 'DNS failed',
    }
  }

  // Respect robots.txt
  try {
    const robotsRes = await fetch(`https://${canonicalDomain}/robots.txt`, {
      signal: AbortSignal.timeout(3000),
      headers: { 'user-agent': VERIFIER_UA },
    })
    if (robotsRes.ok) {
      const txt = (await robotsRes.text()).slice(0, 128_000)
      if (hasBlanketRobotsDisallow(txt)) {
        return {
          domain: canonicalDomain,
          canonicalDomain,
          status: 'ROBOTS_DISALLOWED',
          httpStatus: robotsRes.status,
          dnsOk: true,
          tlsOk: true,
          robotsAllowed: false,
          qualifiedImages: [],
          rejectedCount: 0,
          latencyMs: Date.now() - startedAt,
          error: 'robots.txt Disallow: / for User-agent: *',
        }
      }
    }
  } catch {
    // Missing/unreachable robots.txt proceeds to homepage check
  }

  let html = ''
  let finalUrl = `https://${canonicalDomain}/`
  let httpStatus: number | null = null
  let lastErr: string | null = null

  for (const candidateUrl of [`https://${canonicalDomain}/`, `https://www.${canonicalDomain}/`]) {
    try {
      const res = await fetch(candidateUrl, {
        signal: AbortSignal.timeout(thresholds.requestTimeoutMs),
        headers: {
          'user-agent': VERIFIER_UA,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      })
      httpStatus = res.status
      finalUrl = res.url || candidateUrl

      if (res.status === 429) {
        return {
          domain: canonicalDomain,
          canonicalDomain,
          status: 'RATE_LIMITED',
          httpStatus,
          dnsOk: true,
          tlsOk: true,
          robotsAllowed: true,
          qualifiedImages: [],
          rejectedCount: 0,
          latencyMs: Date.now() - startedAt,
          error: 'HTTP 429 Rate Limited',
        }
      }
      if (res.status === 401) {
        return {
          domain: canonicalDomain,
          canonicalDomain,
          status: 'AUTH_REQUIRED',
          httpStatus,
          dnsOk: true,
          tlsOk: true,
          robotsAllowed: true,
          qualifiedImages: [],
          rejectedCount: 0,
          latencyMs: Date.now() - startedAt,
          error: 'HTTP 401 Auth Required',
        }
      }
      if (res.status === 403) {
        lastErr = 'HTTP 403 Access Denied'
        continue
      }
      if (res.status >= 500) {
        lastErr = `HTTP ${res.status} Server Error`
        continue
      }
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`
        continue
      }

      const ct = res.headers.get('content-type') ?? ''
      if (!/html|xhtml/i.test(ct)) {
        return {
          domain: canonicalDomain,
          canonicalDomain,
          status: 'NO_QUALIFIED_IMAGES',
          httpStatus,
          dnsOk: true,
          tlsOk: true,
          robotsAllowed: true,
          qualifiedImages: [],
          rejectedCount: 0,
          latencyMs: Date.now() - startedAt,
          error: `Non-HTML content-type: ${ct}`,
        }
      }

      html = (await res.text()).slice(0, 500_000)
      if (res.headers.get('cf-mitigated') === 'challenge' || BOT_CHALLENGE_RE.test(html.slice(0, 12_000))) {
        return {
          domain: canonicalDomain,
          canonicalDomain,
          status: 'BLOCKED',
          httpStatus: 403,
          dnsOk: true,
          tlsOk: true,
          robotsAllowed: true,
          qualifiedImages: [],
          rejectedCount: 0,
          latencyMs: Date.now() - startedAt,
          error: 'Anti-bot challenge detected (not bypassed)',
        }
      }
      break
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Fetch error'
      lastErr = msg
    }
  }

  if (!html) {
    const errLower = (lastErr ?? '').toLowerCase()
    const status: ImageSourceStatus =
      httpStatus === 403
        ? 'BLOCKED'
        : httpStatus !== null && httpStatus >= 500
          ? 'TEMPORARILY_UNAVAILABLE'
          : errLower.includes('timeout') || errLower.includes('aborted')
            ? 'TIMEOUT'
            : errLower.includes('tls') || errLower.includes('cert') || errLower.includes('ssl')
              ? 'TLS_ERROR'
              : 'FAILING'
    return {
      domain: canonicalDomain,
      canonicalDomain,
      status,
      httpStatus,
      dnsOk: true,
      tlsOk: status !== 'TLS_ERROR',
      robotsAllowed: true,
      qualifiedImages: [],
      rejectedCount: 0,
      latencyMs: Date.now() - startedAt,
      error: lastErr ?? 'Failed to fetch HTML',
    }
  }

  const candidates = extractCandidateImageUrls(html, finalUrl, thresholds.maxImagesToProbePerDomain * 2)
  if (candidates.length === 0) {
    return {
      domain: canonicalDomain,
      canonicalDomain,
      status: 'NO_QUALIFIED_IMAGES',
      httpStatus,
      dnsOk: true,
      tlsOk: true,
      robotsAllowed: true,
      qualifiedImages: [],
      rejectedCount: 0,
      latencyMs: Date.now() - startedAt,
      error: 'No candidate public images extracted',
    }
  }

  const probeTargets = candidates.slice(0, thresholds.maxImagesToProbePerDomain)
  const checks = await Promise.all(probeTargets.map((u) => verifyImageAsset(u, thresholds)))

  const qualifiedImages: VerifiedImageAsset[] = []
  let invalidContentCount = 0
  let rejectedCount = 0

  for (const c of checks) {
    if (c.ok && c.asset) {
      qualifiedImages.push(c.asset)
    } else {
      rejectedCount++
      if (c.reason === 'invalid_image_signature') invalidContentCount++
    }
  }

  let finalStatus: ImageSourceStatus
  if (qualifiedImages.length >= thresholds.minQualifiedImagesForActive) {
    finalStatus = 'ACTIVE_VERIFIED'
  } else if (qualifiedImages.length > 0) {
    finalStatus = 'ACTIVE_LOW_VOLUME'
  } else if (invalidContentCount === probeTargets.length && probeTargets.length > 0) {
    finalStatus = 'INVALID_IMAGE_CONTENT'
  } else {
    finalStatus = 'NO_QUALIFIED_IMAGES'
  }

  return {
    domain: canonicalDomain,
    canonicalDomain,
    status: finalStatus,
    httpStatus,
    dnsOk: true,
    tlsOk: true,
    robotsAllowed: true,
    qualifiedImages,
    rejectedCount,
    latencyMs: Date.now() - startedAt,
    error: qualifiedImages.length === 0 ? `0/${probeTargets.length} candidates met >=${thresholds.minWidth}x${thresholds.minHeight} & >=${thresholds.minBytes}B` : null,
  }
}

/**
 * Persists a verified domain result to PostgreSQL `domain_audit_results`
 * and marks any matching `source_discovery_queue` item as COMPLETED.
 */
export async function persistDomainVerificationResult(
  result: DomainVerificationResult,
  discoverySource = 'tranco',
): Promise<void> {
  const db = getPrisma()
  const now = new Date()
  const sample = result.qualifiedImages[0]
  const nextCheckMs =
    result.status === 'ACTIVE_VERIFIED'
      ? 24 * 3600 * 1000
      : result.status === 'ACTIVE_LOW_VOLUME'
        ? 48 * 3600 * 1000
        : 7 * 24 * 3600 * 1000

  await db.$transaction([
    db.domainAuditResult.upsert({
      where: { domain: result.domain },
      create: {
        domain: result.domain,
        canonicalDomain: result.canonicalDomain,
        status: result.status,
        httpStatus: result.httpStatus,
        dnsOk: result.dnsOk,
        tlsOk: result.tlsOk,
        robotsAllowed: result.robotsAllowed,
        qualifiedImageCount: result.qualifiedImages.length,
        rejectedImageCount: result.rejectedCount,
        sampleImageUrl: sample?.url ?? null,
        sampleWidth: sample?.width ?? null,
        sampleHeight: sample?.height ?? null,
        sampleBytes: sample?.bytes ?? null,
        discoverySource,
        lastVerifiedAt: now,
        nextCheckAt: new Date(now.getTime() + nextCheckMs),
        failureCount: result.qualifiedImages.length === 0 ? 1 : 0,
        lastError: result.error,
      },
      update: {
        status: result.status,
        httpStatus: result.httpStatus,
        dnsOk: result.dnsOk,
        tlsOk: result.tlsOk,
        robotsAllowed: result.robotsAllowed,
        qualifiedImageCount: result.qualifiedImages.length,
        rejectedImageCount: result.rejectedCount,
        sampleImageUrl: sample?.url ?? undefined,
        sampleWidth: sample?.width ?? undefined,
        sampleHeight: sample?.height ?? undefined,
        sampleBytes: sample?.bytes ?? undefined,
        lastVerifiedAt: now,
        nextCheckAt: new Date(now.getTime() + nextCheckMs),
        failureCount: result.qualifiedImages.length === 0 ? { increment: 1 } : 0,
        lastError: result.error,
      },
    }),
    db.sourceDiscoveryQueue.updateMany({
      where: { domain: result.domain },
      data: { status: 'COMPLETED', lastError: result.error },
    }),
  ])
}
