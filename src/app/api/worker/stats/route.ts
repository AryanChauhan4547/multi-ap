import { NextResponse } from 'next/server'
import { getAIRouter } from '@/lib/ai-router'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const router = getAIRouter()
    const stats = await router.getStats()
    return NextResponse.json({ success: true, stats })
  } catch (error) {
    console.error('Router stats failed:', error)
    return NextResponse.json({ error: 'Router stats failed' }, { status: 500 })
  }
}