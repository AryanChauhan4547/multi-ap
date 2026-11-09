import 'server-only'

export function isTrustedSameOrigin(request: Request): boolean {
  const configuredUrl = process.env.NEXTAUTH_URL
  const origin = request.headers.get('origin')
  if (!configuredUrl || !origin) return false

  try {
    const incoming = new URL(origin)
    const configured = new URL(configuredUrl)
    if (incoming.origin === configured.origin) return true
    const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])
    // A production build can also be served locally. Only a configured HTTP
    // loopback server opts into same-port loopback aliases; public deployments
    // still require their exact configured origin. Never trust forwarded hosts.
    return incoming.protocol === 'http:' && configured.protocol === 'http:' && incoming.port === configured.port && loopback.has(incoming.hostname) && loopback.has(configured.hostname)
  } catch {
    return false
  }
}

/** Browser-safe origin check for read-only same-origin fetches that omit Origin. */
export function isTrustedSameOriginRead(request: Request): boolean {
  if (request.headers.has('origin')) return isTrustedSameOrigin(request)
  return request.headers.get('sec-fetch-site') === 'same-origin'
}
