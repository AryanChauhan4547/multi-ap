import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b] = parts
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
  if (a >= 224) return true // multicast / reserved
  return false
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase()
  const version = isIP(normalized)
  if (version === 4) return isPrivateIPv4(normalized)
  if (version === 6) {
    if (normalized === '::1' || normalized === '::') return true
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIPv4(normalized.slice('::ffff:'.length))
    }
    const firstHextet = Number.parseInt(normalized.split(':')[0] || '0', 16)
    if (!Number.isNaN(firstHextet)) {
      if ((firstHextet & 0xfe00) === 0xfc00) return true // fc00::/7 ULA
      if ((firstHextet & 0xffc0) === 0xfe80) return true // fe80::/10 link-local
      if ((firstHextet & 0xff00) === 0xff00) return true // multicast
    }
    return false
  }
  return true
}

export function isPublicHttpsSyntax(raw: string): URL | null {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:') return null
    if (parsed.username || parsed.password) return null
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
      return null
    }
    if (isIP(host) && isPrivateOrReservedIp(host)) return null
    return parsed
  } catch {
    return null
  }
}

export async function assertSafePublicHttpsUrl(raw: string): Promise<URL> {
  const parsed = isPublicHttpsSyntax(raw)
  if (!parsed) {
    throw new Error('Only public HTTPS URLs without credentials or local hostnames are permitted.')
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('Target IP address is private or reserved.')
    return parsed
  }
  const records = await lookup(host, { all: true })
  if (!records.length) throw new Error('Target hostname did not resolve.')
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Target hostname resolves to a private or reserved network address.')
    }
  }
  return parsed
}

/** Prevents CSV/spreadsheet formula injection (=, +, -, @, tab, CR) on export. */
export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}
