import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAIRouter } from '@/lib/ai-router'
import { authenticateWorkerRequest } from '@/lib/ai-router/worker-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const zodInput = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['completed', 'failed']),
  result: z.unknown().optional(),
  error: z.string().optional(),
  durationMs: z.number().int().min(0),
})

export async function POST(request: Request) {
  try {
    const router = getAIRouter()
    const auth = await authenticateWorkerRequest(request)
    if (auth instanceof NextResponse) return auth

    const body = await request.json()
    const parsed = zodInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid result data', details: parsed.error.flatten() }, { status: 400 })
    }

    await router.handleJobResult({
      jobId: parsed.data.jobId,
      status: parsed.data.status,
      result: parsed.data.result,
      error: parsed.data.error,
      durationMs: parsed.data.durationMs,
    }, auth.workerId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Job result submission failed:', error)
    return NextResponse.json({ error: 'Job result submission failed' }, { status: 500 })
  }
}