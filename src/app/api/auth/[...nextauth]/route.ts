import { handlers } from '@/lib/auth'
import { NextRequest } from 'next/server'
import { readBoundedRequestBody } from '@/lib/bounded-json-request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = handlers.GET

const MAX_AUTH_BODY_BYTES = 16_384

export async function POST(request: Request) {
  const body = await readBoundedRequestBody(request, MAX_AUTH_BODY_BYTES)
  if (!body.ok) return Response.json({ error: 'Authentication request is too large or invalid.' }, { status: body.reason === 'too_large' ? 413 : 400 })
  const bodyBuffer = new Uint8Array(body.value).buffer as ArrayBuffer
  const boundedRequest = new NextRequest(request.url, {
    method: request.method,
    headers: request.headers,
    body: body.value.byteLength > 0 ? bodyBuffer : null,
    signal: request.signal,
  })
  return handlers.POST(boundedRequest)
}
