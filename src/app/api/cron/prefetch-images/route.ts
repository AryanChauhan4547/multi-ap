import { NextResponse } from 'next/server'
import { prefetchAndStoreImages } from '@/lib/prefetch-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const result = await prefetchAndStoreImages()
  return NextResponse.json({ success: true, ...result })
}