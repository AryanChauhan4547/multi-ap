import { redirect } from 'next/navigation'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { AdminPageHeader, AdminPanelCard, KpiCard, StatusBadge } from '@/components/admin/admin-ui'
import { Database, HeartPulse, Server, ShieldCheck } from 'lucide-react'

export const dynamic = 'force-dynamic'

async function checkDatabaseHealth(db: ReturnType<typeof getPrisma>) {
  const startedAt = Date.now()
  try {
    await db.$queryRaw`SELECT 1`
    return { dbHealthy: true, latencyMs: Date.now() - startedAt }
  } catch {
    return { dbHealthy: false, latencyMs: null as number | null }
  }
}

export default async function AdminHealthPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/health')
  if (!hasAdminPermission(ctx.permissions, 'analytics.read')) redirect('/admin')

  const db = getPrisma()
  const { dbHealthy, latencyMs } = await checkDatabaseHealth(db)

  const now = new Date()
  const [users, conversations, usageRecords, expiredReservations, providers] = await Promise.all([
    db.user.count(),
    db.conversation.count(),
    db.usageRecord.count(),
    db.usageReservation.count({ where: { expiresAt: { lte: now } } }),
    db.provider.findMany({
      select: { key: true, name: true, status: true, lastVerifiedAt: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const envChecks: Array<{
    label: string
    ok: boolean
    fallbackLabel: string
    fallbackTone: 'warning' | 'neutral'
  }> = [
    {
      label: 'DATABASE_URL',
      ok: Boolean(process.env.DATABASE_URL),
      fallbackLabel: 'Unconfigured',
      fallbackTone: 'warning',
    },
    {
      label: 'AUTH_SECRET',
      ok: Boolean(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
      fallbackLabel: 'Unconfigured',
      fallbackTone: 'warning',
    },
    {
      label: 'OWNER_EMAIL',
      ok: Boolean(process.env.OWNER_EMAIL),
      fallbackLabel: 'Unconfigured',
      fallbackTone: 'warning',
    },
    {
      label: 'PROVIDER_CREDENTIAL_ENCRYPTION_KEY',
      ok: Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY),
      fallbackLabel: 'Unconfigured',
      fallbackTone: 'warning',
    },
    {
      label: 'STRIPE_SECRET_KEY + WEBHOOK',
      ok: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      fallbackLabel: 'Optional — test keys not set',
      fallbackTone: 'neutral',
    },
    {
      label: 'RAZORPAY_KEY_ID + SECRET',
      ok: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      fallbackLabel: 'Optional — test keys not set',
      fallbackTone: 'neutral',
    },
    {
      label: 'RESEND_API_KEY + RESEND_FROM',
      ok: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM),
      fallbackLabel: 'Local Inbox active',
      fallbackTone: 'neutral',
    },
  ]

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Governance & Telemetry"
        title="System Health"
        description="Live PostgreSQL connectivity, runtime diagnostics, and environment readiness without exposing secret values."
      />

      <div data-motion-id="MOTION-000346" className="omni-card-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="PostgreSQL Status"
          value={dbHealthy ? 'Healthy' : 'Unavailable'}
          sublabel={latencyMs !== null ? `Query latency: ${latencyMs} ms` : 'Check DATABASE_URL'}
          icon={<Database className="h-5 w-5" />}
          tone={dbHealthy ? 'success' : 'danger'}
        />
        <KpiCard
          label="Node.js Runtime"
          value={process.version}
          sublabel={`${process.env.NODE_ENV ?? 'development'} · RSS ${Math.round(process.memoryUsage().rss / (1024 * 1024))} MB`}
          icon={<Server className="h-5 w-5" />}
        />
        <KpiCard
          label="Core Table Rows"
          value={(users + conversations + usageRecords).toLocaleString()}
          sublabel={`${users} users · ${conversations} chats · ${usageRecords} usage`}
          icon={<HeartPulse className="h-5 w-5" />}
        />
        <KpiCard
          label="Expired Reservations"
          value={expiredReservations}
          sublabel="Stale locks eligible for cleanup"
          icon={<ShieldCheck className="h-5 w-5" />}
          tone={expiredReservations > 0 ? 'warning' : 'success'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanelCard title="Environment Readiness" description="Boolean presence check only; secret values are never read into UI.">
          <div className="divide-y divide-[var(--omni-border)] text-sm">
            {envChecks.map((item) => (
              <div key={item.label} className="flex items-center justify-between py-2.5">
                <span className="font-mono text-xs text-[var(--omni-text)]">{item.label}</span>
                <StatusBadge tone={item.ok ? 'success' : item.fallbackTone} dot>
                  {item.ok ? 'Configured' : item.fallbackLabel}
                </StatusBadge>
              </div>
            ))}
          </div>
        </AdminPanelCard>

        <AdminPanelCard title="Provider Health" description="Persisted AI provider verification statuses.">
          {providers.length === 0 ? (
            <p className="text-xs text-[var(--omni-text-muted)]">No providers registered yet.</p>
          ) : (
            <div className="divide-y divide-[var(--omni-border)] text-sm">
              {providers.map((p) => {
                const truthfulStatus =
                  p.status === 'OPERATIONAL' && !p.lastVerifiedAt ? 'CONFIGURED_UNVERIFIED' : p.status
                return (
                <div key={p.key} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-medium text-[var(--omni-text)]">{p.name}</span>
                    <span className="block text-[11px] text-[var(--omni-text-subtle)]">
                      {p.lastVerifiedAt ? `Verified ${p.lastVerifiedAt.toLocaleDateString()}` : 'Never verified'}
                    </span>
                  </div>
                  <StatusBadge
                    tone={truthfulStatus === 'OPERATIONAL' ? 'success' : truthfulStatus === 'DEGRADED' || truthfulStatus === 'DISABLED' ? 'danger' : 'warning'}
                    dot
                  >
                    {truthfulStatus}
                  </StatusBadge>
                </div>
                )
              })}
            </div>
          )}
        </AdminPanelCard>
      </div>
    </div>
  )
}
