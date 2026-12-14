'use client'

import React from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Coins,
  Cpu,
  CreditCard,
  Flag,
  Layers,
  LifeBuoy,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import {
  AdminBarChart,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanelCard,
  AdminTable,
  KpiCard,
  StatusBadge,
  formatCompactNumber,
} from './admin-ui'
import { SuccessCheckmarkDraw } from '@/components/motion/app-interactions/SuccessCheckmarkDraw'

export type OverviewPayload = {
  access: {
    users: boolean
    billing: boolean
    analytics: boolean
    providers: boolean
    support: boolean
    flags: boolean
    guests: boolean
    audit: boolean
    security: boolean
  }
  kpis: {
    totalUsers: number
    activeUsers: number
    verifiedUsers: number
    suspendedUsers: number
    newUsers7d: number
    activeSubs: number
    trialingSubs: number
    pastDueSubs: number
    totalRequests30d: number
    successRate30d: number | null
    billableUnits30d: string
    inputTokens30d: string
    outputTokens30d: string
    activeReservationCount: number
    activeReservedUnits: string
    operationalProviders: number
    operationalModels: number
    openTickets: number
    enabledFlags: number
    activeGuestSessions: number
  }
  providerSpend: Array<{
    providerKey: string
    currency: string
    totalCost: string
    requests: number
  }>
  gateways: {
    stripeConfigured: boolean
    razorpayConfigured: boolean
    resendConfigured: boolean
    credentialEncryptionConfigured: boolean
  }
  charts: {
    dailyUsage: Array<{ day: string; requests: number; tokens: string }>
    dailyUsers: Array<{ day: string; signups: number }>
  }
  recentAudit: Array<{
    id: string
    action: string
    targetType: string | null
    targetId: string | null
    actorEmail: string
    createdAt: string
  }>
}

export function AdminOverviewClient({
  data,
  isOwner,
}: {
  data: OverviewPayload
  isOwner: boolean
}) {
  const { access, kpis, providerSpend, gateways, charts, recentAudit } = data

  const alerts: Array<{ id: string; label: string; detail: string; href: string; tone: 'warning' | 'danger' }> = []
  if (access.billing && kpis.pastDueSubs > 0) {
    alerts.push({
      id: 'past-due',
      label: `${kpis.pastDueSubs} past-due ${kpis.pastDueSubs === 1 ? 'subscription' : 'subscriptions'}`,
      detail: 'Review payment status and grace periods.',
      href: '/admin/subscriptions',
      tone: 'warning',
    })
  }
  if (access.support && kpis.openTickets > 0) {
    alerts.push({
      id: 'open-tickets',
      label: `${kpis.openTickets} open support ${kpis.openTickets === 1 ? 'ticket' : 'tickets'}`,
      detail: 'Respond to pending customer inquiries.',
      href: '/admin/support',
      tone: 'warning',
    })
  }
  if ((access.security || access.providers) && !gateways.credentialEncryptionConfigured) {
    alerts.push({
      id: 'enc-key',
      label: 'Provider credential encryption key missing',
      detail: 'Configure PROVIDER_CREDENTIAL_ENCRYPTION_KEY in the server environment.',
      href: '/admin/providers',
      tone: 'danger',
    })
  }
  if ((access.providers || access.analytics) && kpis.operationalModels === 0) {
    alerts.push({
      id: 'no-models',
      label: 'No operational AI models',
      detail: 'Verify at least one provider and enable models for user requests.',
      href: '/admin/models',
      tone: 'warning',
    })
  }

  const managementLinks = [
    ...(access.users
      ? [
          {
            href: '/admin/users',
            label: 'Users',
            meta: `${kpis.totalUsers.toLocaleString()} total · ${kpis.suspendedUsers} suspended`,
            icon: Users,
            accentClass: 'ds-accent-admin-users',
          },
        ]
      : []),
    ...(access.billing
      ? [
          {
            href: '/admin/billing',
            label: 'Billing & Subscriptions',
            meta: `${kpis.activeSubs} paid · ${kpis.trialingSubs} trialing`,
            icon: CreditCard,
            accentClass: 'ds-accent-admin-billing',
          },
        ]
      : []),
    ...(access.providers
      ? [
          {
            href: '/admin/models',
            label: 'Models',
            meta: `${kpis.operationalModels} operational`,
            icon: Layers,
            accentClass: 'ds-accent-admin-ai',
          },
          {
            href: '/admin/providers',
            label: 'Providers',
            meta: `${kpis.operationalProviders} operational`,
            icon: Cpu,
            accentClass: 'ds-accent-admin-ai',
          },
        ]
      : []),
    ...(access.flags
      ? [
          {
            href: '/admin/feature-flags',
            label: 'Feature Flags',
            meta: `${kpis.enabledFlags} enabled`,
            icon: Flag,
            accentClass: 'ds-accent-admin-ai',
          },
        ]
      : []),
    ...(access.guests
      ? [
          {
            href: '/admin/guests',
            label: 'Guest Sessions',
            meta: `${kpis.activeGuestSessions} active`,
            icon: Activity,
            accentClass: 'ds-accent-admin-users',
          },
        ]
      : []),
    ...(isOwner
      ? [
          {
            href: '/admin/rbac',
            label: 'RBAC & Permissions',
            meta: 'Delegated admin roles',
            icon: Shield,
            accentClass: 'ds-accent-admin-security',
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      {/* A. Compact Platform Overview Header */}
      <AdminPageHeader
        title="Platform overview"
        description="Operational metrics across accounts, subscriptions, AI providers, usage metering, and governance."
        actions={
          <>
            {access.users && (
              <Link
                href="/admin/users"
                className="ds-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
              >
                <Users className="h-3.5 w-3.5 text-[var(--ds-text-2)]" strokeWidth={1.75} />
                Manage users
              </Link>
            )}
            {access.providers && (
              <Link
                href="/admin/providers"
                className="ds-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
              >
                <Cpu className="h-3.5 w-3.5" strokeWidth={1.75} />
                Providers &amp; models
              </Link>
            )}
          </>
        }
      />

      {/* B. Key Operational Metrics */}
      {(access.users || access.billing || access.analytics || access.providers) && (
        <div
          data-motion-id="MOTION-000317"
          className="omni-card-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          {access.users && (
            <KpiCard
              label="Total accounts"
              value={kpis.totalUsers.toLocaleString()}
              sublabel={`${kpis.activeUsers} active · ${kpis.newUsers7d} new in 7d`}
              icon={<Users className="h-4 w-4" strokeWidth={1.75} />}
            />
          )}
          {access.billing && (
            <KpiCard
              label="Active subscriptions"
              value={(kpis.activeSubs + kpis.trialingSubs).toLocaleString()}
              sublabel={`${kpis.activeSubs} paid · ${kpis.trialingSubs} trialing · ${kpis.pastDueSubs} past due`}
              icon={<Sparkles className="h-4 w-4" strokeWidth={1.75} />}
              tone={kpis.pastDueSubs > 0 ? 'warning' : 'neutral'}
            />
          )}
          {access.analytics && (
            <KpiCard
              label="AI requests (30d)"
              value={formatCompactNumber(kpis.totalRequests30d)}
              sublabel={
                kpis.successRate30d !== null
                  ? `${kpis.successRate30d}% success · ${formatCompactNumber(kpis.billableUnits30d)} tokens`
                  : 'No requests recorded in 30d'
              }
              icon={<Coins className="h-4 w-4" strokeWidth={1.75} />}
            />
          )}
          {(access.providers || access.analytics) && (
            <KpiCard
              label="Operational models"
              value={kpis.operationalModels.toLocaleString()}
              sublabel={
                access.analytics
                  ? `${kpis.operationalProviders} providers · ${kpis.activeReservationCount} active locks`
                  : `${kpis.operationalProviders} operational providers`
              }
              icon={<Cpu className="h-4 w-4" strokeWidth={1.75} />}
              tone={kpis.operationalModels > 0 ? 'success' : 'warning'}
            />
          )}
        </div>
      )}

      {/* C. Request Activity & Signups Analytics */}
      {(access.analytics || access.users) && (
        <div
          data-motion-id="MOTION-000318"
          className="omni-section-settle grid gap-4 lg:grid-cols-2"
        >
          {access.analytics && (
            <AdminPanelCard
              title="Request volume (14 days)"
              description="Daily recorded model requests across all providers."
              actions={
                <Link
                  href="/admin/analytics"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
                >
                  Analytics
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                </Link>
              }
            >
              <AdminBarChart
                data={charts.dailyUsage.map((r) => ({
                  label: r.day,
                  value: r.requests,
                  tooltip: `${r.day}: ${r.requests.toLocaleString()} requests (${formatCompactNumber(r.tokens)} tokens)`,
                }))}
                color="var(--ds-cyan)"
                emptyLabel="No AI requests recorded in the last 14 days."
              />
            </AdminPanelCard>
          )}

          {access.users && (
            <AdminPanelCard
              title="New registrations (14 days)"
              description="Daily account creations across Email and OAuth."
              actions={
                <Link
                  href="/admin/users"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
                >
                  Users
                  <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                </Link>
              }
            >
              <AdminBarChart
                data={charts.dailyUsers.map((r) => ({
                  label: r.day,
                  value: r.signups,
                  tooltip: `${r.day}: ${r.signups.toLocaleString()} signups`,
                }))}
                color="var(--ds-success)"
                emptyLabel="No new user registrations in the last 14 days."
              />
            </AdminPanelCard>
          )}
        </div>
      )}

      {/* D. Platform Health, Alerts & Provider Spend */}
      {(access.analytics || access.billing || access.security || access.providers) && (
        <div className="grid gap-4 lg:grid-cols-3">
          {access.analytics && (
            <div className="lg:col-span-2">
              <AdminTable
                toolbar={
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--ds-text)]">
                        Upstream provider spend (30d)
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--ds-text-2)]">
                        Grouped by provider and native billing currency.
                      </p>
                    </div>
                    <Link
                      href="/admin/usage"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
                    >
                      Usage
                      <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                    </Link>
                  </div>
                }
                headers={[
                  { label: 'Provider' },
                  { label: 'Requests', align: 'right' },
                  { label: 'Recorded cost', align: 'right' },
                ]}
                isEmpty={providerSpend.length === 0}
                emptyState={
                  <AdminEmptyState
                    icon={<Coins className="h-4 w-4" strokeWidth={1.75} />}
                    title="No provider costs recorded"
                    description="Spend appears once operational providers process requests with configured pricing."
                  />
                }
              >
                {providerSpend.map((row) => (
                  <tr
                    key={`${row.providerKey}:${row.currency}`}
                    className="transition-colors hover:bg-[var(--ds-hover)]"
                  >
                    <td className="px-4 py-2.5 font-medium capitalize text-[var(--ds-text)]">
                      {row.providerKey}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ds-text-2)]">
                      {row.requests.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-medium tabular-nums text-[var(--ds-text)]">
                      {Number(row.totalCost).toFixed(4)} {row.currency}
                    </td>
                  </tr>
                ))}
              </AdminTable>
            </div>
          )}

          {(access.billing || access.security || access.providers) && (
            <AdminPanelCard
              title="System status & alerts"
              description="Live configuration and items requiring attention."
            >
              <div className="space-y-2 text-[13px]">
                {access.billing && (
                  <>
                    <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/50 px-3 py-2">
                      <span className="flex shrink-0 items-center gap-2 text-[var(--ds-text)]">
                        <CreditCard className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} />
                        Stripe
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        <StatusBadge tone={gateways.stripeConfigured ? 'success' : 'neutral'} dot>
                          {gateways.stripeConfigured ? 'Configured' : 'Optional — test keys not set'}
                        </StatusBadge>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/50 px-3 py-2">
                      <span className="flex shrink-0 items-center gap-2 text-[var(--ds-text)]">
                        <CreditCard className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} />
                        Razorpay
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        <StatusBadge tone={gateways.razorpayConfigured ? 'success' : 'neutral'} dot>
                          {gateways.razorpayConfigured ? 'Configured' : 'Optional — test keys not set'}
                        </StatusBadge>
                      </span>
                    </div>
                  </>
                )}
                {(access.security || access.support || access.users) && (
                  <div className="flex items-center justify-between rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/50 px-3 py-2">
                    <span className="flex items-center gap-2 text-[var(--ds-text)]">
                      <LifeBuoy className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} />
                      Email (Resend)
                    </span>
                    <StatusBadge tone={gateways.resendConfigured ? 'success' : 'neutral'} dot>
                      {gateways.resendConfigured ? 'Configured' : 'Local Inbox active'}
                    </StatusBadge>
                  </div>
                )}
                {(access.security || access.providers) && (
                  <div className="flex items-center justify-between rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel-2)]/50 px-3 py-2">
                    <span className="flex items-center gap-2 text-[var(--ds-text)]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--ds-text-3)]" strokeWidth={1.75} />
                      Credential vault
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SuccessCheckmarkDraw visible={gateways.credentialEncryptionConfigured} size={15} />
                      <StatusBadge
                        tone={gateways.credentialEncryptionConfigured ? 'success' : 'danger'}
                        dot
                      >
                        {gateways.credentialEncryptionConfigured ? 'Configured' : 'Key missing'}
                      </StatusBadge>
                    </div>
                  </div>
                )}

                {alerts.length > 0 && (
                  <div className="space-y-1.5 border-t border-[var(--ds-line)] pt-2.5">
                    {alerts.map((alert) => (
                      <Link
                        key={alert.id}
                        href={alert.href}
                        className="flex items-start gap-2 rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] px-3 py-2 transition-colors hover:border-[var(--ds-line-strong)] hover:bg-[var(--ds-hover)]"
                      >
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            alert.tone === 'danger' ? 'text-[var(--ds-danger)]' : 'text-[var(--ds-warning)]'
                          }`}
                          strokeWidth={1.75}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--ds-text)]">{alert.label}</p>
                          <p className="text-[11px] text-[var(--ds-text-3)]">{alert.detail}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </AdminPanelCard>
          )}
        </div>
      )}

      {/* E. Management Directory */}
      {managementLinks.length > 0 && (
        <section aria-labelledby="admin-mgmt-heading">
          <h2 id="admin-mgmt-heading" className="mb-2.5 text-[13px] font-semibold text-[var(--ds-text)]">
            Management
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {managementLinks.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`ds-tool-row ${item.accentClass} group px-3 py-2.5`}
                >
                  <span className="ds-tool-icon-box" aria-hidden="true">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[var(--ds-text)]">{item.label}</p>
                    <p className="truncate text-xs text-[var(--ds-text-3)]">{item.meta}</p>
                  </div>
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                    strokeWidth={1.75}
                  />
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {/* F. Recent Administrative Activity */}
      {access.audit && (
        <AdminTable
          toolbar={
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--ds-text)]">Recent audit activity</h2>
                <p className="mt-0.5 text-xs text-[var(--ds-text-2)]">
                  Latest 10 immutable governance and authentication events.
                </p>
              </div>
              <Link
                href="/admin/audit"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ds-text-2)] transition-colors hover:text-[var(--ds-text)]"
              >
                Full audit log
                <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
              </Link>
            </div>
          }
          headers={[
            { label: 'Action' },
            { label: 'Target' },
            { label: 'Actor' },
            { label: 'Timestamp', align: 'right' },
          ]}
          isEmpty={recentAudit.length === 0}
          emptyState={
            <AdminEmptyState
              icon={<LifeBuoy className="h-4 w-4" strokeWidth={1.75} />}
              title="No audit events yet"
              description="Authentication and administrative actions will appear here automatically."
            />
          }
        >
          {recentAudit.map((event) => (
            <tr key={event.id} className="transition-colors hover:bg-[var(--ds-hover)]">
              <td className="px-4 py-2.5">
                <StatusBadge tone="neutral">{event.action}</StatusBadge>
              </td>
              <td className="px-4 py-2.5 text-xs text-[var(--ds-text-2)]">
                {event.targetType ? (
                  <span>
                    {event.targetType}
                    {event.targetId ? (
                      <span className="ml-1 font-mono text-[11px] text-[var(--ds-text-3)]">
                        {event.targetId.slice(0, 12)}
                      </span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-[var(--ds-text-3)]">—</span>
                )}
              </td>
              <td className="max-w-[220px] truncate px-4 py-2.5 text-xs text-[var(--ds-text-2)]">
                {event.actorEmail}
              </td>
              <td suppressHydrationWarning className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
                {new Date(event.createdAt).toLocaleString()}
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </div>
  )
}
