import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { cdnResizeKey, imageFilenameStemKey, imageIdentity } from '../image-gallery.ts'

export interface DedupSignature {
  canonicalUrl: string
  cdnKey: string | null
  filenameStemKey: string | null
  urlHash: string
}

/**
 * Normalizes an image URL for global deduplication:
 * - Lowercases protocol & hostname
 * - Strips URL fragments and tracking query parameters (utm_*, fbclid, gclid, ref, etc.)
 * - Normalizes Wikimedia /thumb/ URLs to original paths
 * - Normalizes Pinterest /236x/, /474x/, /736x/ paths to /originals/
 */
export function canonicalizeImageUrl(rawUrl: string): string {
  try {
    const base = imageIdentity(rawUrl)
    const parsed = new URL(base)
    parsed.hostname = parsed.hostname.toLowerCase()
    const trackingParams = [
      'fbclid',
      'gclid',
      'igshid',
      'ref',
      'ref_src',
      'source',
      'si',
      'feature',
      'mc_cid',
      'mc_eid',
    ]
    for (const key of trackingParams) {
      parsed.searchParams.delete(key)
    }
    if (parsed.hostname.endsWith('pinimg.com')) {
      parsed.pathname = parsed.pathname.replace(/^\/(?:\d+x\d*|\d+x)\//i, '/originals/')
    }
    // Sort query params for deterministic canonical form
    parsed.searchParams.sort()
    return parsed.href
  } catch {
    return rawUrl.trim()
  }
}

export function buildDedupSignature(fullUrl: string): DedupSignature {
  const canonicalUrl = canonicalizeImageUrl(fullUrl)
  const cdnKey = cdnResizeKey(fullUrl) ?? null
  const filenameStemKey = imageFilenameStemKey(fullUrl) ?? null
  const urlHash = createHash('sha256').update(canonicalUrl).digest('hex')
  return { canonicalUrl, cdnKey, filenameStemKey, urlHash }
}

export function computeContentHash(buffer: Buffer | Uint8Array): string {
  return createHash('sha256').update(buffer).digest('hex')
}

/**
 * Computes a 64-bit difference hash (dHash) from raw image bytes using sharp.
 * Resizes to 9x8 grayscale and compares adjacent horizontal pixels -> 64 bits (16 hex chars).
 * Robust to JPEG recompression, minor resizing, and slight color adjustments.
 */
export async function computePerceptualHash(
  buffer: Buffer | Uint8Array,
): Promise<{ dHash: string; width: number; height: number } | null> {
  try {
    const input = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
    const image = sharp(input, { failOn: 'none' })
    const meta = await image.metadata()
    const width = meta.width ?? 0
    const height = meta.height ?? 0
    if (width <= 0 || height <= 0) return null

    const raw = await image
      .grayscale()
      .resize(9, 8, { fit: 'fill' })
      .raw()
      .toBuffer()

    if (raw.length < 72) return null

    let bits = BigInt(0)
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const left = raw[row * 9 + col]
        const right = raw[row * 9 + col + 1]
        bits = (bits << BigInt(1)) | (left > right ? BigInt(1) : BigInt(0))
      }
    }

    return {
      dHash: bits.toString(16).padStart(16, '0'),
      width,
      height,
    }
  } catch {
    return null
  }
}

/**
 * Computes Hamming distance between two 64-bit hex perceptual hashes.
 */
export function hammingDistance(hashA: string, hashB: string): number {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 64
  try {
    let xor = BigInt(`0x${hashA}`) ^ BigInt(`0x${hashB}`)
    let dist = 0
    while (xor > BigInt(0)) {
      dist += Number(xor & BigInt(1))
      xor >>= BigInt(1)
    }
    return dist
  } catch {
    return 64
  }
}

/**
 * Two 64-bit dHashes within Hamming distance <= 8 are visually near-identical
 * (e.g. same photo re-encoded, resized, or watermarked slightly).
 */
export function isNearDuplicateHash(hashA: string | null | undefined, hashB: string | null | undefined, maxDistance = 8): boolean {
  if (!hashA || !hashB) return false
  return hammingDistance(hashA, hashB) <= maxDistance
}

/**
 * Parses genuine width/height directly from the first <=64KB of PNG, JPEG, GIF, or WebP headers.
 * Allows determining real dimensions even for huge 20-60MB NASA/Wikimedia originals without downloading the full file.
 */
export function parseImageDimensionsFromHeader(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width at offset 16, height at offset 20 (big-endian uint32)
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[12] === 0x49 &&
    buf[13] === 0x48 &&
    buf[14] === 0x44 &&
    buf[15] === 0x52
  ) {
    const width = buf.readUInt32BE(16)
    const height = buf.readUInt32BE(20)
    return width > 0 && height > 0 ? { width, height } : null
  }

  // GIF: "GIF87a" or "GIF89a", width at 6, height at 8 (little-endian uint16)
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    const width = buf.readUInt16LE(6)
    const height = buf.readUInt16LE(8)
    return width > 0 && height > 0 ? { width, height } : null
  }

  // WebP: "RIFF"...."WEBP"
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50 &&
    buf.length >= 30
  ) {
    const chunk = buf.toString('ascii', 12, 16)
    if (chunk === 'VP8X') {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16))
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff
      const height = buf.readUInt16LE(28) & 0x3fff
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunk === 'VP8L' && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21)
      const width = (bits & 0x3fff) + 1
      const height = ((bits >> 14) & 0x3fff) + 1
      return width > 0 && height > 0 ? { width, height } : null
    }
  }

  // JPEG: FF D8 ... scan SOF0/SOF1/SOF2 markers (C0, C1, C2, C3, C5..C7, C9..CB, CD..CF)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++
        continue
      }
      while (i < buf.length && buf[i] === 0xff) i++
      if (i >= buf.length) break
      const marker = buf[i++]
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue
      }
      if (i + 2 > buf.length) break
      const segLen = buf.readUInt16BE(i)
      if (segLen < 2) break
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      if (isSof && i + 7 < buf.length) {
        const height = buf.readUInt16BE(i + 3)
        const width = buf.readUInt16BE(i + 5)
        return width > 0 && height > 0 ? { width, height } : null
      }
      i += segLen
    }
  }

  return null
}

/**
 * Fast header-only dimension probe using HTTP Range (0-65535 bytes) so huge 20-60MB
 * NASA/Wikimedia originals still get genuine pixel dimensions in <200ms.
 */
export async function probeImageDimensionsFast(
  url: string,
  signal?: AbortSignal,
): Promise<{ width: number; height: number; mimeType: string; fileSizeBytes: number | null } | null> {
  try {
    const res = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(4_000)]) : AbortSignal.timeout(4_000),
      headers: {
        'user-agent': 'MAU-ImageIndex/1.0 (+https://localhost:3000)',
        accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
        range: 'bytes=0-65535',
      },
    })
    if (!res.ok && res.status !== 206) return null
    const mimeType = res.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
    if (!mimeType.startsWith('image/')) return null

    let totalSize: number | null = null
    const contentRange = res.headers.get('content-range')
    if (contentRange) {
      const m = /\/(\d+)$/.exec(contentRange)
      if (m) totalSize = Number(m[1]) || null
    } else {
      const cl = Number(res.headers.get('content-length'))
      if (Number.isFinite(cl) && cl > 0) totalSize = cl
    }

    const reader = res.body?.getReader()
    if (!reader) return null
    const chunks: Uint8Array[] = []
    let bytesRead = 0
    const MAX_HEADER_BYTES = 65536
    while (bytesRead < MAX_HEADER_BYTES) {
      const { done, value } = await reader.read()
      if (done || !value) break
      chunks.push(value)
      bytesRead += value.byteLength
    }
    void reader.cancel().catch(() => {})

    const buf = Buffer.concat(chunks)
    const parsed = parseImageDimensionsFromHeader(buf)
    if (parsed) {
      return { width: parsed.width, height: parsed.height, mimeType, fileSizeBytes: totalSize }
    }
    return null
  } catch {
    return null
  }
}

/**
 * Probes an image URL (with size cap) to compute real dimensions, SHA-256 content hash,
 * and 64-bit perceptual dHash when needed during background ingestion.
 */
export async function probeImageVisualFingerprint(
  url: string,
  signal?: AbortSignal,
): Promise<{
  width: number
  height: number
  contentHash: string | null
  perceptualHash: string | null
  fileSizeBytes: number | null
  mimeType: string
} | null> {
  try {
    const res = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8_000)]) : AbortSignal.timeout(8_000),
      headers: {
        'user-agent': 'MAU-ImageIndex/1.0 (+https://localhost:3000)',
        accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
      },
    })
    if (!res.ok) return null
    const mimeType = res.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
    if (!mimeType.startsWith('image/')) return null
    const contentLength = Number(res.headers.get('content-length'))
    if (Number.isFinite(contentLength) && contentLength > 15 * 1024 * 1024) {
      // Huge original (e.g. NASA 30MB TIFF/JPG): cancel full download and read header dimensions via Range
      void res.body?.cancel().catch(() => {})
      const fast = await probeImageDimensionsFast(url, signal)
      if (!fast) return null
      return {
        width: fast.width,
        height: fast.height,
        contentHash: null,
        perceptualHash: null,
        fileSizeBytes: fast.fileSizeBytes ?? contentLength,
        mimeType: fast.mimeType,
      }
    }

    const arrayBuf = await res.arrayBuffer()
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 15 * 1024 * 1024) return null
    const buffer = Buffer.from(arrayBuf)
    const contentHash = computeContentHash(buffer)
    const phash = await computePerceptualHash(buffer)
    if (!phash) return null

    return {
      width: phash.width,
      height: phash.height,
      contentHash,
      perceptualHash: phash.dHash,
      fileSizeBytes: buffer.byteLength,
      mimeType,
    }
  } catch {
    return null
  }
}
