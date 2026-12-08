import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAIRouter } from '@/lib/ai-router'
import { WorkerStatus } from '@/lib/ai-router/types'
import { authenticateWorkerRequest } from '@/lib/ai-router/worker-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const zodInput = z.object({
  workerId: z.string().min(1).max(64),
  status: z.enum(['idle', 'busy', 'offline']).optional(),
  activeJobs: z.number().int().min(0).max(10).optional(),
  ollamaModels: z.array(z.string()).optional(),
  zimageEnabled: z.boolean().optional(),
  systemInfo: z.object({
    cpuCount: z.number().int(),
    totalMemoryMb: z.number().int(),
    platform: z.string(),
    arch: z.string(),
  }).optional(),
})

export async function POST(request: Request) {
  try {
    const router = getAIRouter()
    const auth = await authenticateWorkerRequest(request)
    if (auth instanceof NextResponse) return auth

    const body = await request.json()
    const parsed = zodInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid heartbeat data', details: parsed.error.flatten() }, { status: 400 })
    }

    // Verify the workerId in the token matches the request body
    if (auth.workerId !== parsed.data.workerId) {
      return NextResponse.json({ error: 'Worker ID mismatch' }, { status: 401 })
    }

    const { workerId, ...rest } = parsed.data
    const worker = await router.handleHeartbeat({
      workerId,
      ...rest,
    })

    if (!worker) {
      return NextResponse.json({ error: 'Worker not found' }, { status: 404 })
    }

    return NextResponse.json({ success: true, worker })
  } catch (error) {
    console.error('Worker heartbeat failed:', error)
    return NextResponse.json({ error: 'Heartbeat failed' }, { status: 500 })
  }
}