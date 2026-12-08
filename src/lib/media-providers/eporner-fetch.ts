import { Resolver } from 'node:dns/promises'
import { get } from 'node:https'
import { epornerOrigin } from './eporner-player'

export async function fetchEpornerCatalog(url: URL): Promise<Response> {
  if (url.origin !== epornerOrigin || url.pathname !== '/api/v2/video/search/') {
    throw new Error('Invalid Eporner catalog URL.')
  }

  const headers = { 'User-Agent': 'OmniAI Studio' }
  try {
    return await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers,
      signal: AbortSignal.timeout(2500),
    })
  } catch {
    const resolver = new Resolver({ timeout: 1500, tries: 1 })
    resolver.setServers(['1.1.1.1', '8.8.8.8'])
    const addresses = await resolver.resolve4(url.hostname)
    const pending = new AbortController()
    const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(4000)])
    try {
      return await Promise.any(addresses.slice(0, 10).map(address => new Promise<Response>((resolve, reject) => {
        // Keep the original hostname for TLS SNI and certificate verification.
        const request = get(url, {
          agent: false,
          family: 4,
          lookup: (_hostname, _options, callback) => callback(null, address, 4),
          headers,
          signal,
        }, response => {
          const chunks: Buffer[] = []
          let bytes = 0
          response.on('data', (chunk: Buffer) => {
            bytes += chunk.length
            if (bytes > 4 * 1024 * 1024) {
              response.destroy(new Error('Eporner response exceeded the size limit.'))
              return
            }
            chunks.push(chunk)
          })
          response.on('error', reject)
          response.on('end', () => {
            if (response.statusCode !== 200) {
              reject(new Error('Eporner fallback did not return HTTP 200.'))
              return
            }
            resolve(new Response(new Uint8Array(Buffer.concat(chunks))))
          })
        })
        request.on('error', reject)
      })))
    } finally {
      pending.abort()
    }
  }
}
