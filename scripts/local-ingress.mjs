// Optional local-only production preview ingress. Does not touch OmniRoute.
import http from 'node:http'
import { signProxyAddress } from '../src/lib/proxy-address.ts'
const secret = process.env.TRUSTED_PROXY_SECRET
if (process.env.TRUSTED_PROXY !== 'true' || !secret || secret.length < 32) throw new Error('Configure TRUSTED_PROXY and a private TRUSTED_PROXY_SECRET before starting the local ingress')
const hopHeaders = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'])
function clean(headers) { return Object.fromEntries(Object.entries(headers).filter(([key]) => !hopHeaders.has(key.toLowerCase()))) }
const server = http.createServer({ maxHeaderSize: 16384, requestTimeout: 300000 }, (request, response) => {
  if (!request.url?.startsWith('/') || request.url.startsWith('//')) { response.writeHead(400).end(); return }
  let host
  try { host = new URL(`http://${request.headers.host}`) } catch { response.writeHead(400).end(); return }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname) || host.port !== '3217') { response.writeHead(400).end(); return }
  const address = request.socket.remoteAddress?.replace(/^::ffff:/, '')
  if (!address) { response.writeHead(503).end(); return }
  const headers = clean(request.headers)
  for (const key of (request.headers.connection ?? '').split(',').map((value) => value.trim().toLowerCase())) delete headers[key]
  // Never preserve any client-supplied forwarding or signature headers.
  for (const key of Object.keys(headers)) if (key.startsWith('x-forwarded-') || key.startsWith('x-omniai-') || key === 'x-real-ip' || key === 'forwarded') delete headers[key]
  const timestamp = String(Date.now())
  headers['x-real-ip'] = address; headers['x-forwarded-for'] = address
  headers['x-forwarded-host'] = host.host; headers['x-forwarded-proto'] = 'http'
  headers['x-omniai-client-ip'] = address; headers['x-omniai-proxy-time'] = timestamp
  headers['x-omniai-proxy-signature'] = signProxyAddress(address, timestamp, secret)
  const upstream = http.request({ hostname: '127.0.0.1', port: 3216, path: request.url, method: request.method, headers, timeout: 260000 }, (incoming) => {
    const outgoing = clean(incoming.headers)
    for (const key of (incoming.headers.connection ?? '').split(',').map((value) => value.trim().toLowerCase())) delete outgoing[key]
    response.writeHead(incoming.statusCode ?? 502, outgoing)
    incoming.on('error', () => response.destroy())
    incoming.pipe(response)
  })
  upstream.on('timeout', () => upstream.destroy(new Error('UPSTREAM_TIMEOUT')))
  upstream.on('error', () => { if (!response.headersSent) response.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"error":"Local application is unavailable."}'); else response.destroy() })
  request.on('aborted', () => upstream.destroy())
  response.on('close', () => { if (!response.writableEnded) upstream.destroy() })
  let bytes = 0
  request.on('data', (chunk) => { bytes += chunk.length; if (bytes > 14000000) { upstream.destroy(); if (!response.headersSent) response.writeHead(413).end(); else response.destroy() } })
  request.pipe(upstream)
})
server.listen(3217, '127.0.0.1', () => console.log('Signed local ingress ready at http://localhost:3217'))
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)))
