import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAIRouter } from '@/lib/ai-router'
import { ModelCapability } from '@/lib/ai-router/types'
import { authenticateWorkerRequest } from '@/lib/ai-router/worker-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const zodInput = z.object({
  workerId: z.string().min(1).max(64),
  capabilities: z.array(z.enum(['chat', 'reasoning', 'code', 'image-generation', 'embedding', 'vision', 'audio'])).min(1),
  limit: z.number().int().min(1).max(50).default(10),
})

export async function POST(request: Request) {
  try {
    const router = getAIRouter()
    const auth = await authenticateWorkerRequest(request)
    if (auth instanceof NextResponse) return auth

    const body = await request.json()
    const parsed = zodInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid poll request', details: parsed.error.flatten() }, { status: 400 })
    }

    // Verify the workerId in the token matches the request body
    if (auth.workerId !== parsed.data.workerId) {
      return NextResponse.json({ error: 'Worker ID mismatch' }, { status: 401 })
    }

    const jobs = await router.pollJobsForWorker(parsed.data.workerId, parsed.data.capabilities)

    return NextResponse.json({ success: true, jobs })
  } catch (error) {
    console.error('Job polling failed:', error)
    return NextResponse.json({ error: 'Job polling failed' }, { status: 500 })
  }
}