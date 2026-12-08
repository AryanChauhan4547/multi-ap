import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOrigin } from '@/lib/http-security'
import { readBoundedJsonRequest } from '@/lib/bounded-json-request'
import { extractDocument } from '@/lib/extract-document'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  extension: z.enum(['xlsx', 'ods', 'csv']),
  base64: z.string().min(4).max(6_000_000),
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOrigin(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const body = await readBoundedJsonRequest(request, 6_500_000)
  if (!body.ok) return NextResponse.json({ error: 'Spreadsheet file too large.' }, { status: 400 })
  const parsed = schema.safeParse(body.value)
  if (!parsed.success) return NextResponse.json({ error: 'Valid .xlsx/.ods spreadsheet required.' }, { status: 400 })

  try {
    const bytes = Buffer.from(parsed.data.base64, 'base64')
    const extracted = await extractDocument(bytes, parsed.data.extension, AbortSignal.timeout(20_000))
    return NextResponse.json({ extractedText: extracted })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not parse spreadsheet.' }, { status: 422 })
  }
}
