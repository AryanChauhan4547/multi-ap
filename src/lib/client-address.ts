import { isIP } from 'node:net'
import { verifiedProxyAddress } from './proxy-address.ts'

type HeaderSource = Headers | Record<string, string | string[] | undefined>

export function getClientAddress(headers: HeaderSource, trustedProxy = process.env.TRUSTED_PROXY === 'true'): string | null {
  if (!trustedProxy) {
    // Allow direct localhost access when running locally without a reverse proxy,
    // without trusting spoofable x-forwarded-for headers.
    const host = readHeader(headers, 'host')?.split(':')[0]?.toLowerCase()
    if (host === '127.0.0.1' || host === 'localhost' || host === '::1') {
      return '127.0.0.1'
    }
    return null
  }
  // Optional signed ingress makes direct-backend/header-spoofing requests fail
  // closed even when the backend is reachable on the local machine.
  if (process.env.TRUSTED_PROXY_SECRET) return verifiedProxyAddress(headers, process.env.TRUSTED_PROXY_SECRET)

  const realIp = readHeader(headers, 'x-real-ip')?.trim()
  if (realIp && isIP(realIp)) return realIp

  const forwarded = readHeader(headers, 'x-forwarded-for')
  const candidate = forwarded?.split(',').at(-1)?.trim()
  return candidate && isIP(candidate) ? candidate : null
}

function readHeader(headers: HeaderSource, name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}
