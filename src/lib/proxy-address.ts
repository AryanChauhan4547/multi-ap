import { createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'

type ProxyHeaders = { get(name: string): string | null } | Record<string, string | string[] | undefined>
function header(headers: ProxyHeaders, name: string) {
  if ('get' in headers && typeof headers.get === 'function') return headers.get(name) ?? undefined
  const value = (headers as Record<string, string | string[] | undefined>)[name]
  return Array.isArray(value) ? value[0] : value
}
export function signProxyAddress(address: string, timestamp: string, secret: string) {
  if (!isIP(address) || secret.length < 32 || !/^\d{13}$/.test(timestamp)) throw new Error('PROXY_SIGNATURE_CONFIGURATION_INVALID')
  return createHmac('sha256', secret).update(`omniai-proxy-v1\n${address}\n${timestamp}`).digest('hex')
}
export function verifiedProxyAddress(headers: ProxyHeaders, secret: string, now = Date.now()): string | null {
  const address = header(headers, 'x-omniai-client-ip'), timestamp = header(headers, 'x-omniai-proxy-time'), signature = header(headers, 'x-omniai-proxy-signature')
  if (secret.length < 32 || !address || !isIP(address) || !timestamp || !/^\d{13}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 30000 || !signature || !/^[a-f0-9]{64}$/.test(signature)) return null
  const expected = signProxyAddress(address, timestamp, secret)
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex')) ? address : null
}
