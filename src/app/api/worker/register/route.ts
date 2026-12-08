import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAIRouter } from '@/lib/ai-router'
import { WorkerType, WorkerStatus, ModelCapability } from '@/lib/ai-router/types'
import { authenticateWorkerRequest } from '@/lib/ai-router/worker-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const zodInput = z.object({
  workerId: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  type: z.enum(['local', 'cloud-gpu']),
  capabilities: z.array(z.enum(['chat', 'reasoning', 'code', 'image-generation', 'embedding', 'vision', 'audio'])).min(1),
  maxConcurrentJobs: z.number().int().min(1).max(10).default(1),
  ollamaModels: z.array(z.string()).default([]),
  zimageEnabled: z.boolean().default(false),
  systemInfo: z.object({
    cpuCount: z.number().int(),
    totalMemoryMb: z.number().int(),
    platform: z.string(),
    arch: z.string(),
  }),
})

export async function POST(request: Request) {
  try {
    const router = getAIRouter()
    const auth = await authenticateWorkerRequest(request)
    if (auth instanceof NextResponse) return auth

    const body = await request.json()
    const parsed = zodInput.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid worker registration data', details: parsed.error.flatten() }, { status: 400 })
    }

    // Verify the workerId in the token matches the request body
    if (auth.workerId !== parsed.data.workerId) {
      return NextResponse.json({ error: 'Worker ID mismatch' }, { status: 401 })
    }

    const { workerId, ...rest } = parsed.data
    const worker = await router.registerWorker({
      id: workerId,
      ...rest,
      status: 'idle' as WorkerStatus,
      activeJobs: 0,
    })

    return NextResponse.json({ success: true, worker })
  } catch (error) {
    console.error('Worker registration failed:', error)
    return NextResponse.json({ error: 'Worker registration failed' }, { status: 500 })
  }
}