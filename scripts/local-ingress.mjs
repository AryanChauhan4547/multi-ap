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
  const upstream = http.request({ hostname: '127.0.0.1', port: Number(process.env.LOCAL_APP_PORT || 3216), path: request.url, method: request.method, headers, timeout: request.url?.split('?')[0] === '/api/image/generate' ? 1860000 : 260000 }, (incoming) => {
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
// Next development uses a WebSocket for HMR. Forward upgrades only on that
// endpoint, keeping this loopback ingress from becoming a general tunnel.
server.on('upgrade', (request, socket, head) => {
  let host
  try { host = new URL(`http://${request.headers.host}`) } catch { socket.destroy(); return }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname) || host.port !== '3217' || request.url?.split('?')[0] !== '/_next/hmr') { socket.destroy(); return }
  const headers = clean(request.headers)
  for (const key of Object.keys(headers)) if (key.startsWith('x-forwarded-') || key.startsWith('x-omniai-') || key === 'x-real-ip' || key === 'forwarded') delete headers[key]
  headers.connection = 'Upgrade'
  headers.upgrade = 'websocket'
  const upstream = http.request({ hostname: '127.0.0.1', port: Number(process.env.LOCAL_APP_PORT || 3216), path: request.url, headers })
  upstream.on('upgrade', (incoming, upstreamSocket, upstreamHead) => {
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(incoming.headers).map(([key, value]) => `${key}: ${value}`).join('\r\n')}\r\n\r\n`)
    if (upstreamHead.length) socket.write(upstreamHead)
    if (head.length) upstreamSocket.write(head)
    socket.pipe(upstreamSocket).pipe(socket)
    socket.on('error', () => upstreamSocket.destroy())
    upstreamSocket.on('error', () => socket.destroy())
    socket.on('close', () => upstreamSocket.destroy())
  })
  upstream.on('response', () => socket.destroy())
  upstream.on('error', () => socket.destroy())
  socket.on('error', () => upstream.destroy())
  upstream.end()
})
server.listen(3217, '127.0.0.1', () => console.log('Signed local ingress ready at http://localhost:3217'))
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)))
