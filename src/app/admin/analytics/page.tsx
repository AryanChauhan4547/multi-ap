import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import {
  AdminBarChart,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanelCard,
  AdminTable,
  KpiCard,
} from '@/components/admin/admin-ui'
import { formatCompactNumber } from '@/lib/format-number'
import { Cpu, Layers, Scale, TrendingUp } from 'lucide-react'

export const dynamic = 'force-dynamic'

function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—'
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)} s`
  return `${Math.round(ms).toLocaleString()} ms`
}

export default async function AdminAnalyticsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/analytics')
  if (!hasAdminPermission(ctx.permissions, 'analytics.read')) redirect('/admin')

  const db = getPrisma()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [usageAgg, byModel, comparisonCount, guestReqCount, avgLatency] = await Promise.all([
    db.usageRecord.aggregate({
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: { billableUnits: true, inputTokens: true, outputTokens: true },
      _count: { _all: true },
    }),
    db.usageRecord.groupBy({
      by: ['providerKey', 'providerModelId'],
      where: { createdAt: { gte: thirtyDaysAgo } },
      _sum: { billableUnits: true, providerCost: true },
      _count: { _all: true },
      _avg: { latencyMs: true },
      orderBy: { _count: { id: 'desc' } },
      take: 25,
    }),
    db.comparisonRun.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    db.guestRequest.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    db.usageRecord.aggregate({
      where: { createdAt: { gte: thirtyDaysAgo }, latencyMs: { not: null } },
      _avg: { latencyMs: true },
    }),
  ])

  const topModelChart = byModel.slice(0, 12).map((m) => {
    const reqs = typeof m._count === 'number' ? m._count : m._count?._all ?? 0
    return {
      label: m.providerModelId,
      value: reqs,
      tooltip: `${m.providerKey} / ${m.providerModelId}: ${reqs.toLocaleString()} requests`,
    }
  })

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Platform analytics"
        description="30-day model adoption, token throughput, latency averages, and comparison & guest activity."
      />

      <div data-motion-id="MOTION-000345" className="omni-card-stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="30d model requests"
          value={formatCompactNumber(usageAgg._count._all)}
          sublabel={`${formatCompactNumber(usageAgg._sum.billableUnits ?? BigInt(0))} billable units`}
          icon={<TrendingUp className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Average latency"
          value={formatLatency(avgLatency._avg.latencyMs)}
          sublabel="Across timed model responses"
          icon={<Cpu className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Comparison runs (30d)"
          value={comparisonCount.toLocaleString()}
          sublabel="Multi-model side-by-side evaluations"
          icon={<Scale className="h-4 w-4" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Guest requests (30d)"
          value={guestReqCount.toLocaleString()}
          sublabel="Anonymous session generations"
          icon={<Layers className="h-4 w-4" strokeWidth={1.75} />}
        />
      </div>

      <AdminPanelCard
        title="Model request distribution (30d)"
        description="Top 12 models ranked by recorded request volume."
      >
        <AdminBarChart
          data={topModelChart}
          color="var(--ds-violet)"
          emptyLabel="No model requests recorded in the last 30 days."
          height={180}
        />
      </AdminPanelCard>

      <AdminTable
        toolbar={
          <div>
            <h2 className="text-sm font-semibold text-[var(--ds-text)]">Top models by volume (30d)</h2>
            <p className="mt-0.5 text-xs text-[var(--ds-text-2)]">
              Aggregated from recorded model usage and latency telemetry.
            </p>
          </div>
        }
        headers={[
          { label: 'Provider' },
          { label: 'Model ID' },
          { label: 'Requests', align: 'right' },
          { label: 'Billable units', align: 'right' },
          { label: 'Avg latency', align: 'right' },
        ]}
        isEmpty={byModel.length === 0}
        emptyState={
          <AdminEmptyState
            title="No model usage yet"
            description="Metrics will populate once operational models process requests."
          />
        }
      >
        {byModel.map((m) => (
          <tr key={`${m.providerKey}:${m.providerModelId}`} className="transition-colors hover:bg-[var(--ds-hover)]">
            <td className="px-4 py-2.5 font-medium capitalize text-[var(--ds-text)]">{m.providerKey}</td>
            <td className="px-4 py-2.5 font-mono text-xs text-[var(--ds-text-2)]">{m.providerModelId}</td>
            <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ds-text)]">
              {(typeof m._count === 'number' ? m._count : m._count?._all ?? 0).toLocaleString()}
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ds-text)]">
              {formatCompactNumber(m._sum?.billableUnits ?? BigInt(0))}
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ds-text-2)]">
              {formatLatency(m._avg?.latencyMs)}
            </td>
          </tr>
        ))}
      </AdminTable>
    </div>
  )
}
