import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { hasPlatformAccess } from '@/lib/access-control'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { consumeRateLimit, isRateLimitAllowed } from '@/lib/rate-limit'
import { assertSafePublicHttpsUrl } from '@/lib/url-safety'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  url: z.string().url().max(512),
  method: z.enum(['GET', 'HEAD', 'POST']).default('GET'),
  headers: z.record(z.string(), z.string().max(400)).optional(),
  bodyText: z.string().max(8000).optional(),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!hasPlatformAccess(user)) return NextResponse.json({ error: 'Platform access required.' }, { status: 402 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })
  if (isRateLimitAllowed(await consumeRateLimit('api-inspector', user.id, 30, 3600)) !== 'ok') {
    return NextResponse.json({ error: 'API Inspector rate limit reached.' }, { status: 429 })
  }

  const body = await readBoundedJsonRequest(request, 12_000)
  if (!body.ok) return NextResponse.json({ error: 'Invalid API Inspector payload.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Valid public HTTPS URL and method required.' }, { status: 400 })

  try {
    await assertSafePublicHttpsUrl(parsed.data.url)
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Target URL blocked by SSRF policy.' }, { status: 403 })
  }

  const safeHeaders: Record<string, string> = { 'user-agent': 'OmniAIStudio-Inspector/1.0' }
  if (parsed.data.headers) {
    for (const [k, v] of Object.entries(parsed.data.headers)) {
      if (!/^(cookie|authorization|host|x-forwarded)/i.test(k)) {
        safeHeaders[k] = v
      }
    }
  }

  const t0 = Date.now()
  try {
    const res = await fetch(parsed.data.url, {
      method: parsed.data.method,
      headers: safeHeaders,
      body: parsed.data.method === 'POST' ? parsed.data.bodyText : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    const text = (await res.text()).slice(0, 16_000)
    const responseHeaders: Record<string, string> = {}
    res.headers.forEach((v, k) => {
      if (!/^set-cookie$/i.test(k)) responseHeaders[k] = v
    })
    return NextResponse.json({
      status: res.status,
      durationMs: Date.now() - t0,
      headers: responseHeaders,
      bodyPreview: text,
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Request failed or timed out.' }, { status: 502 })
  }
}
