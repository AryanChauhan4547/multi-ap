import os from 'node:os'
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/current-user'
import { isTrustedSameOriginRead } from '@/lib/http-security'
import { getPrisma } from '@/lib/prisma'
import { listUserJobs } from '@/lib/job-queue'
import { listSourceConnectorsSummary } from '@/lib/source-connectors'
import { findFfmpegPath } from '@/lib/ffmpeg'
import { isLocalImageReady } from '@/lib/providers/local-z-image'
import { isTextProviderConfigured } from '@/lib/providers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (!isTrustedSameOriginRead(request)) return NextResponse.json({ error: 'Request origin rejected.' }, { status: 403 })

  const db = getPrisma()
  const [jobs, models, ffmpegPath, localImage, ollamaReady] = await Promise.all([
    listUserJobs(db, user.id),
    db.aIModel.findMany({
      where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
      select: { id: true, displayName: true, providerModelId: true, provider: { select: { key: true, name: true } } },
      orderBy: { displayName: 'asc' },
    }),
    findFfmpegPath(),
    isLocalImageReady(),
    isTextProviderConfigured('ollama'),
  ])

  const totalMemMb = Math.round(os.totalmem() / (1024 * 1024))
  const freeMemMb = Math.round(os.freemem() / (1024 * 1024))
  const loadAvg1m = Number(os.loadavg()[0]?.toFixed(2) ?? 0)

  return NextResponse.json(
    {
      checkedAt: new Date().toISOString(),
      runtime: {
        ollamaReady,
        ffmpegReady: Boolean(ffmpegPath),
        localImageReady: localImage,
        localWanReady: false,
        cpuCount: os.cpus().length,
        loadAvg1m,
        memoryUsedMb: totalMemMb - freeMemMb,
        memoryTotalMb: totalMemMb,
      },
      modelsCount: models.length,
      models: models.map((m) => ({
        id: m.id,
        displayName: m.displayName,
        provider: m.provider.name,
        providerKey: m.provider.key,
      })),
      connectors: listSourceConnectorsSummary(),
      jobs,
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}
