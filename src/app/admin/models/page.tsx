import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Cpu, Layers, ShieldCheck } from 'lucide-react'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import {
  AdminEmptyState,
  AdminPageHeader,
  AdminPanelCard,
  KpiCard,
  StatusBadge,
} from '@/components/admin/admin-ui'

export const dynamic = 'force-dynamic'

export default async function AdminModelsPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/models')
  if (!hasAdminPermission(ctx.permissions, 'providers.read')) redirect('/admin')

  const db = getPrisma()
  const models = await db.aIModel.findMany({
    orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
    select: {
      id: true,
      displayName: true,
      providerModelId: true,
      status: true,
      contextWindow: true,
      maxOutputTokens: true,
      inputPricePerMTok: true,
      outputPricePerMTok: true,
      lastVerifiedAt: true,
      provider: { select: { key: true, name: true, costCurrency: true, status: true } },
    },
  })

  const operationalCount = models.filter((m) => m.status === 'OPERATIONAL').length
  const verifiedCount = models.filter((m) => Boolean(m.lastVerifiedAt)).length
  const uniqueProviders = new Set(models.map((m) => m.provider.key)).size

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="AI Registry"
        title="AI Models"
        description="Complete catalog of registered AI models across all providers, their context limits, pricing, and verification state."
        actions={
          <Link href="/admin/providers" className="omni-btn-primary text-xs">
            Manage Providers &amp; Verify Models
          </Link>
        }
      />

      <div data-motion-id="MOTION-000347" className="omni-card-stagger grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Registered Models"
          value={models.length}
          sublabel={`Across ${uniqueProviders} provider${uniqueProviders === 1 ? '' : 's'}`}
          icon={<Cpu className="h-5 w-5" />}
          tone="primary"
        />
        <KpiCard
          label="Operational"
          value={operationalCount}
          sublabel="Available for chat & plan entitlements"
          icon={<Layers className="h-5 w-5" />}
          tone="success"
        />
        <KpiCard
          label="Live Verified"
          value={verifiedCount}
          sublabel="Confirmed with live generation check"
          icon={<ShieldCheck className="h-5 w-5" />}
          tone="neutral"
        />
      </div>

      <AdminPanelCard title="Model Registry" description={`${models.length} registered models`}>
        {models.length === 0 ? (
          <AdminEmptyState
            icon={<Cpu className="h-5 w-5" />}
            title="No models registered"
            description="Configure a provider and run a live generation verification in Providers & Models."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/60 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                  <th className="px-4 py-2.5">Model</th>
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Context / Output</th>
                  <th className="px-4 py-2.5">Input / Output per 1M</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Last Verified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--omni-border)]">
                {models.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-[var(--omni-surface-2)]/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--omni-text)]">{m.displayName}</div>
                      <div className="font-mono text-xs text-[var(--omni-text-muted)]">{m.providerModelId}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--omni-text)]">
                      {m.provider.name}
                      <span className="ml-1.5 text-[var(--omni-text-muted)]">({m.provider.status})</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                      {m.contextWindow?.toLocaleString() ?? '—'} / {m.maxOutputTokens?.toLocaleString() ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[var(--omni-text)]">
                      {m.inputPricePerMTok?.toString() ?? '—'} / {m.outputPricePerMTok?.toString() ?? '—'}{' '}
                      <span className="text-[var(--omni-text-muted)]">{m.provider.costCurrency}</span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        tone={
                          m.status === 'OPERATIONAL'
                            ? 'success'
                            : m.status === 'DEGRADED'
                              ? 'danger'
                              : 'warning'
                        }
                        dot
                      >
                        {m.status}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                      {m.lastVerifiedAt ? m.lastVerifiedAt.toLocaleDateString() : 'Never'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanelCard>
    </div>
  )
}
