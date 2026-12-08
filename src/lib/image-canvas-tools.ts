/**
 * Pure Canvas 2D pixel & color-management utilities for OmniAI Image Studio.
 * Keeps pixel algorithms modular, testable, and free of React state coupling.
 */

export interface CubeLut3D {
  title: string
  size: number
  /** Flattened RGB triplets [r, g, b, ...] of length size^3 * 3 in [0, 1] */
  data: Float32Array
}

/**
 * Parse an industry-standard Adobe/DaVinci `.cube` 3D LUT file.
 * Returns null if the file is malformed or unsupported (e.g. 1D-only).
 */
export function parseCubeLut(text: string): CubeLut3D | null {
  let title = 'Custom LUT'
  let size = 0
  const values: number[] = []

  const lines = text.split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('TITLE')) {
      const m = /^TITLE\s+"?([^"]+)"?/i.exec(line)
      if (m?.[1]) title = m[1].trim()
      continue
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const n = Number(line.split(/\s+/)[1])
      if (Number.isInteger(n) && n >= 2 && n <= 65) size = n
      continue
    }
    if (/^[A-Z_]+/.test(line)) {
      // Skip DOMAIN_MIN / DOMAIN_MAX / LUT_1D_SIZE headers
      if (line.startsWith('LUT_1D_SIZE')) return null
      continue
    }
    const parts = line.split(/\s+/)
    if (parts.length >= 3) {
      const r = Number(parts[0])
      const g = Number(parts[1])
      const b = Number(parts[2])
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(r, g, b)
      }
    }
  }

  if (size < 2 || values.length < size * size * size * 3) return null
  return {
    title,
    size,
    data: new Float32Array(values.slice(0, size * size * size * 3)),
  }
}

/**
 * Trilinear 3D LUT lookup on RGBA ImageData in-place.
 */
export function applyCubeLutToImageData(imageData: ImageData, lut: CubeLut3D, strength = 1): void {
  const { data } = imageData
  const n = lut.size
  const maxIdx = n - 1
  const table = lut.data
  const s = Math.max(0, Math.min(1, strength))

  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i] / 255
    const g0 = data[i + 1] / 255
    const b0 = data[i + 2] / 255

    const rx = r0 * maxIdx
    const gx = g0 * maxIdx
    const bx = b0 * maxIdx

    const rL = Math.floor(rx)
    const gL = Math.floor(gx)
    const bL = Math.floor(bx)
    const rH = Math.min(maxIdx, rL + 1)
    const gH = Math.min(maxIdx, gL + 1)
    const bH = Math.min(maxIdx, bL + 1)

    const rf = rx - rL
    const gf = gx - gL
    const bf = bx - bL

    // .cube order: R varies fastest, then G, then B
    const idx = (r: number, g: number, b: number) => ((b * n + g) * n + r) * 3

    for (let c = 0; c < 3; c++) {
      const c000 = table[idx(rL, gL, bL) + c]
      const c100 = table[idx(rH, gL, bL) + c]
      const c010 = table[idx(rL, gH, bL) + c]
      const c110 = table[idx(rH, gH, bL) + c]
      const c001 = table[idx(rL, gL, bH) + c]
      const c101 = table[idx(rH, gL, bH) + c]
      const c011 = table[idx(rL, gH, bH) + c]
      const c111 = table[idx(rH, gH, bH) + c]

      const c00 = c000 + (c100 - c000) * rf
      const c10 = c010 + (c110 - c010) * rf
      const c01 = c001 + (c101 - c001) * rf
      const c11 = c011 + (c111 - c011) * rf

      const c0 = c00 + (c10 - c00) * gf
      const c1 = c01 + (c11 - c01) * gf
      const out = c0 + (c1 - c0) * bf

      const orig = data[i + c]
      data[i + c] = Math.max(0, Math.min(255, Math.round(orig + (out * 255 - orig) * s)))
    }
  }
}

/**
 * Magic Wand flood-fill selection returning a Uint8Array alpha mask (0 or 255) of length width*height.
 */
export function magicWandSelect(
  imageData: ImageData,
  startX: number,
  startY: number,
  tolerance = 28,
): Uint8Array {
  const { width, height, data } = imageData
  const mask = new Uint8Array(width * height)
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)))
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)))

  const baseIdx = (sy * width + sx) * 4
  const br = data[baseIdx]
  const bg = data[baseIdx + 1]
  const bb = data[baseIdx + 2]
  const tolSq = tolerance * tolerance * 3

  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0
  const startPos = sy * width + sx
  queue[tail++] = startPos
  visited[startPos] = 1

  while (head < tail) {
    const pos = queue[head++]
    const pIdx = pos * 4
    const dr = data[pIdx] - br
    const dg = data[pIdx + 1] - bg
    const db = data[pIdx + 2] - bb
    if (dr * dr + dg * dg + db * db > tolSq) continue

    mask[pos] = 255
    const x = pos % width
    const y = (pos - x) / width
    if (x > 0 && !visited[pos - 1]) {
      visited[pos - 1] = 1
      queue[tail++] = pos - 1
    }
    if (x + 1 < width && !visited[pos + 1]) {
      visited[pos + 1] = 1
      queue[tail++] = pos + 1
    }
    if (y > 0 && !visited[pos - width]) {
      visited[pos - width] = 1
      queue[tail++] = pos - width
    }
    if (y + 1 < height && !visited[pos + width]) {
      visited[pos + width] = 1
      queue[tail++] = pos + width
    }
  }
  return mask
}

/**
 * Color-range selection across the entire image based on target RGB + tolerance.
 */
export function colorRangeSelect(
  imageData: ImageData,
  targetRgb: [number, number, number],
  tolerance = 35,
): Uint8Array {
  const { width, height, data } = imageData
  const mask = new Uint8Array(width * height)
  const [tr, tg, tb] = targetRgb
  const maxDist = Math.max(1, tolerance) * Math.sqrt(3)

  for (let p = 0; p < width * height; p++) {
    const idx = p * 4
    const dr = data[idx] - tr
    const dg = data[idx + 1] - tg
    const db = data[idx + 2] - tb
    const dist = Math.sqrt(dr * dr + dg * dg + db * db)
    if (dist <= maxDist) {
      // Soft feather near boundary
      const ratio = 1 - dist / maxDist
      mask[p] = ratio > 0.25 ? 255 : Math.round((ratio / 0.25) * 255)
    }
  }
  return mask
}

/**
 * Invert a binary/alpha selection mask in-place.
 */
export function invertSelectionMask(mask: Uint8Array): Uint8Array {
  const out = new Uint8Array(mask.length)
  for (let i = 0; i < mask.length; i++) out[i] = 255 - mask[i]
  return out
}

/**
 * Apply Dodge (brighten) or Burn (darken) or Spot-Heal (local neighborhood average)
 * in a circular brush region on ImageData.
 */
export function applyRetouchBrush(
  imageData: ImageData,
  cx: number,
  cy: number,
  radius: number,
  mode: 'dodge' | 'burn' | 'heal',
  strength = 0.22,
): void {
  const { width, height, data } = imageData
  const r = Math.max(2, Math.round(radius))
  const x0 = Math.max(0, Math.floor(cx - r))
  const x1 = Math.min(width - 1, Math.ceil(cx + r))
  const y0 = Math.max(0, Math.floor(cy - r))
  const y1 = Math.min(height - 1, Math.ceil(cy + r))

  // For spot heal, compute average color of the outer ring
  let ringR = 0
  let ringG = 0
  let ringB = 0
  let ringCount = 0
  if (mode === 'heal') {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy)
        if (d >= r * 0.72 && d <= r) {
          const i = (y * width + x) * 4
          ringR += data[i]
          ringG += data[i + 1]
          ringB += data[i + 2]
          ringCount += 1
        }
      }
    }
    if (ringCount > 0) {
      ringR /= ringCount
      ringG /= ringCount
      ringB /= ringCount
    }
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy)
      if (d > r) continue
      const falloff = 1 - d / r
      const amt = falloff * strength
      const i = (y * width + x) * 4
      if (mode === 'dodge') {
        data[i] = Math.min(255, Math.round(data[i] + (255 - data[i]) * amt))
        data[i + 1] = Math.min(255, Math.round(data[i + 1] + (255 - data[i + 1]) * amt))
        data[i + 2] = Math.min(255, Math.round(data[i + 2] + (255 - data[i + 2]) * amt))
      } else if (mode === 'burn') {
        data[i] = Math.max(0, Math.round(data[i] * (1 - amt)))
        data[i + 1] = Math.max(0, Math.round(data[i + 1] * (1 - amt)))
        data[i + 2] = Math.max(0, Math.round(data[i + 2] * (1 - amt)))
      } else if (mode === 'heal' && ringCount > 0) {
        const blend = Math.min(0.85, falloff * Math.max(0.35, strength * 2))
        data[i] = Math.round(data[i] + (ringR - data[i]) * blend)
        data[i + 1] = Math.round(data[i + 1] + (ringG - data[i + 1]) * blend)
        data[i + 2] = Math.round(data[i + 2] + (ringB - data[i + 2]) * blend)
      }
    }
  }
}

/**
 * Clone Stamp: copy pixels from (srcX, srcY) offset to (dstX, dstY) with soft circular falloff.
 */
export function applyCloneStamp(
  imageData: ImageData,
  srcX: number,
  srcY: number,
  dstX: number,
  dstY: number,
  radius: number,
  opacity = 0.85,
): void {
  const { width, height, data } = imageData
  const r = Math.max(2, Math.round(radius))
  const snapshot = new Uint8ClampedArray(data)

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const dist = Math.hypot(dx, dy)
      if (dist > r) continue
      const tx = Math.round(dstX + dx)
      const ty = Math.round(dstY + dy)
      const sx = Math.round(srcX + dx)
      const sy = Math.round(srcY + dy)
      if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue
      const alpha = (1 - (dist / r) * 0.45) * opacity
      const ti = (ty * width + tx) * 4
      const si = (sy * width + sx) * 4
      data[ti] = Math.round(data[ti] + (snapshot[si] - data[ti]) * alpha)
      data[ti + 1] = Math.round(data[ti + 1] + (snapshot[si + 1] - data[ti + 1]) * alpha)
      data[ti + 2] = Math.round(data[ti + 2] + (snapshot[si + 2] - data[ti + 2]) * alpha)
    }
  }
}
