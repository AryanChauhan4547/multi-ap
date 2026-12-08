import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAIRouter } from '@/lib/ai-router'
import { authenticateWorkerRequest } from '@/lib/ai-router/worker-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const zodInput = z.object({
  jobId: z.string().uuid(),
  workerId: z.string().min(1).max(64),
})

export async function POST(request: Request) {
  try {
    const router = getAIRouter()
    const auth = await authenticateWorkerRequest(request)
    if (auth instanceof NextResponse) return auth

    const body = await request.json()
    const parsed = zodInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid claim request', details: parsed.error.flatten() }, { status: 400 })
    }

    // Verify the workerId in the token matches the request body
    if (auth.workerId !== parsed.data.workerId) {
      return NextResponse.json({ error: 'Worker ID mismatch' }, { status: 401 })
    }

    const job = await router.claimJobForWorker(parsed.data.jobId, parsed.data.workerId)

    if (!job) {
      return NextResponse.json({ error: 'Job not found or already claimed' }, { status: 404 })
    }

    return NextResponse.json({ success: true, job })
  } catch (error) {
    console.error('Job claim failed:', error)
    return NextResponse.json({ error: 'Job claim failed' }, { status: 500 })
  }
}