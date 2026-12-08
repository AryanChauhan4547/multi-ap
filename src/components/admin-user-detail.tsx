'use client'

import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, BarChart3, ClipboardList, CreditCard, Shield, User, X } from 'lucide-react'

type UserDetail = {
  id: string
  name: string | null
  email: string | null
  emailVerified: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isActive: boolean
  billingExempt: boolean
  createdAt: string
  subscriptions: Array<{
    id: string
    status: string
    trialEndsAt: string | null
    currentPeriodEndsAt: string | null
    plan: { id: string; name: string; key: string }
  }>
  usageSummary: {
    totalRequests: number
    totalTokens: number
    totalCost: number
    topModels: Array<{ model: string; count: number }>
  }
  recentActivity: Array<{
    id: string
    action: string
    targetType: string | null
    targetId: string | null
    createdAt: string
  }>
  permissions: string[]
}

type SubscriptionPlanOption = { id: string; key: string; name: string }

type Tab = 'profile' | 'subscriptions' | 'usage' | 'activity' | 'permissions' | 'audit'

type LogEntry = {
  id: string
  action: string
  targetType: string | null
  targetId: string | null
  metadata: unknown
  createdAt: string
}

function LogRow({ log }: { log: { id: string; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string } }) {
  const action = log.action.replaceAll('_', ' ')
  const target = (log.targetType ? log.targetType : '') + (log.targetId ? ' (' + log.targetId + ')' : '')
  const time = new Date(log.createdAt).toLocaleString()
  return (
    <tr key={log.id} className="border-b border-[var(--omni-border)]/50">
      <td className="px-3 py-2 text-sm font-medium text-[var(--omni-text)]">{action}</td>
      <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]">{target}</td>
      <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]"><time dateTime={log.createdAt}>{time}</time></td>
    </tr>
  )
}

function AuditLogRows({ logs }: { logs: Array<{ id: string; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string }> }) {
  return (
    <>
      {logs.map((log) => (
        <tr key={log.id} className="border-b border-[var(--omni-border)]/50">
          <td className="px-3 py-2 text-sm font-medium text-[var(--omni-text)]">{log.action.replaceAll('_', ' ')}</td>
          <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]">
            {(log.targetType ? log.targetType : '') + (log.targetId ? ' (' + log.targetId + ')' : '')}
          </td>
          <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]"><time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString()}</time></td>
        </tr>
      ))}
    </>
  )
}

export default function AdminUserDetail({
  userId,
  actorId,
  plans,
  onClose,
}: {
  userId: string
  actorId: string
  plans: SubscriptionPlanOption[]
  onClose: () => void
}) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const [user, setUser] = useState<UserDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const fetchUser = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users/" + userId, { cache: "no-store" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to load user")
      setUser(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user")
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    // State is already initialized to loading=true, error=null
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetchUser handles async fetch with proper cleanup
    void fetchUser()
  }, [fetchUser])

  async function updateUser(change: { role?: "USER" | "ADMIN"; isActive?: boolean }) {
    if (!user) return
    setBusy("update")
    try {
      const res = await fetch("/api/admin/users/" + userId, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(change),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Could not update user")
      await fetchUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update user")
    } finally {
      setBusy(null)
    }
  }

  async function grantSubscription(planId: string, status: "TRIALING" | "ACTIVE", periodDays: number) {
    setBusy("grant")
    try {
      const res = await fetch("/api/admin/users/" + userId + "/subscription", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ planId, status, periodDays }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Could not assign subscription")
      await fetchUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign subscription")
    } finally {
      setBusy(null)
    }
  }

  async function revokeSubscription(subscriptionId: string) {
    setBusy("revoke-" + subscriptionId)
    setError(null)
    try {
      const res = await fetch("/api/admin/subscriptions/" + subscriptionId + "/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ mode: "immediate" }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Could not revoke subscription")
      await fetchUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke subscription")
    } finally {
      setBusy(null)
    }
  }

  async function updatePermission(permission: string, granted: boolean) {
    setBusy("perm-" + permission)
    try {
      const res = await fetch("/api/admin/users/" + userId + "/permissions", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ permission, granted }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || "Could not update permission")
      await fetchUser()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update permission")
    } finally {
      setBusy(null)
    }
  }

  const tabs = [
    { key: "profile", label: "Profile", icon: <User className="h-3.5 w-3.5" /> },
    { key: "subscriptions", label: "Subscriptions", icon: <CreditCard className="h-3.5 w-3.5" /> },
    { key: "usage", label: "Usage", icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { key: "activity", label: "Activity", icon: <Activity className="h-3.5 w-3.5" /> },
    { key: "permissions", label: "Permissions", icon: <Shield className="h-3.5 w-3.5" /> },
    { key: "audit", label: "Audit Log", icon: <ClipboardList className="h-3.5 w-3.5" /> },
  ] as const

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="ds-panel w-full max-w-3xl animate-pulse p-6">
          <div className="mb-4 h-8 w-1/3 rounded bg-[var(--omni-surface-2)]" />
          <div className="h-4 w-full rounded bg-[var(--omni-surface-2)]" />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="ds-panel w-full max-w-3xl p-6">
          <p className="text-center text-[var(--omni-text-muted)]">Failed to load user</p>
          <button onClick={onClose} className="omni-btn-primary mt-4 w-full">Close</button>
        </div>
      </div>
    )
  }

  const canManage = userId !== actorId && user.role !== "SUPER_ADMIN"

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div data-motion-id="MOTION-000344" className="ds-panel omni-tab-enter flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[var(--omni-border)] bg-[var(--omni-surface)] p-4 sm:px-5">
          <div>
            <h2 className="text-xl font-semibold text-[var(--omni-text)]">{user.name || "Unnamed account"}</h2>
            <p className="text-sm text-[var(--omni-text-muted)]">{user.email || "No email"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={user.isActive ? "omni-badge border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "omni-badge border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"}>
                {user.isActive ? "Active" : "Inactive"}
              </span>
              <span className="omni-badge">
                {user.role}
              </span>
              {user.billingExempt && <span className="omni-badge border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">Billing Exempt</span>}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex overflow-x-auto border-b border-[var(--omni-border)] bg-[var(--omni-surface)] px-4">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={"flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors " + (activeTab === tab.key ? "border-[var(--omni-accent)] text-[var(--omni-accent)]" : "border-transparent text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]")}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {activeTab === "profile" && <ProfileTab user={user} canManage={canManage} busy={busy} onUpdate={updateUser} />}
          {activeTab === "subscriptions" && <SubscriptionsTab user={user} plans={plans} canManage={canManage} busy={busy} onGrant={grantSubscription} onRevoke={revokeSubscription} />}
          {activeTab === "usage" && <UsageTab user={user} />}
          {activeTab === "activity" && <ActivityTab user={user} />}
          {activeTab === "permissions" && <PermissionsTab user={user} canManage={canManage} busy={busy} onUpdate={updatePermission} />}
          {activeTab === "audit" && <AuditTab userId={userId} actorId={actorId} />}
        </div>
      </div>
    </div>
  )
}

function ProfileTab({ user, canManage, busy, onUpdate }: { user: UserDetail; canManage: boolean; busy: string | null; onUpdate: (change: { role?: "USER" | "ADMIN"; isActive?: boolean }) => void }) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
        <h3 className="font-semibold text-[var(--omni-text)]">Account Details</h3>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">User ID</dt><dd className="mt-1 break-all font-mono text-sm text-[var(--omni-text)]">{user.id}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Name</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{user.name || "—"}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Email</dt><dd className="mt-1 break-all text-sm text-[var(--omni-text)]">{user.email || "—"}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Email Verified</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{user.emailVerified ? new Date(user.emailVerified).toLocaleString() : "No"}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Role</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{user.role}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Account Status</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{user.isActive ? "Active" : "Inactive"}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Billing Exempt</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{user.billingExempt ? "Yes" : "No"}</dd></div>
          <div><dt className="text-xs font-medium text-[var(--omni-text-muted)]">Created</dt><dd className="mt-1 text-sm text-[var(--omni-text)]">{new Date(user.createdAt).toLocaleString()}</dd></div>
        </dl>
      </section>

      {canManage && (
        <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
          <h3 className="font-semibold text-[var(--omni-text)]">Account Actions</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm text-[var(--omni-text)]">
              <select value={user.role} disabled={!canManage || busy === "update"} onChange={(e) => onUpdate({ role: e.target.value as "USER" | "ADMIN" })} className="omni-input ml-auto min-w-[150px] py-2 text-xs">
                <option value="USER">User</option><option value="ADMIN">Admin</option><option value="SUPER_ADMIN" disabled>Super Admin</option>
              </select>
              <span className="text-[var(--omni-text-muted)]">Role</span>
            </label>
            <button className="omni-btn-secondary" disabled={!canManage || busy === "update"} onClick={() => onUpdate({ isActive: !user.isActive })}>
              {busy === "update" ? "Saving..." : user.isActive ? "Deactivate" : "Reactivate"}
            </button>
          </div>
          {!canManage && <p className="mt-3 text-xs text-[var(--omni-text-muted)]">Super Admin accounts cannot be modified.</p>}
        </section>
      )}
    </div>
  )
}

function SubscriptionsTab({ user, plans, canManage, busy, onGrant, onRevoke }: { user: UserDetail; plans: SubscriptionPlanOption[]; canManage: boolean; busy: string | null; onGrant: (planId: string, status: "TRIALING" | "ACTIVE", periodDays: number) => void; onRevoke: (subscriptionId: string) => void }) {
  const hasFreeTrial = plans.some((p) => p.key === "free-trial")
  const [grantDraft, setGrantDraft] = useState({ planId: plans[0]?.id || "", status: (hasFreeTrial ? "TRIALING" : "ACTIVE") as "TRIALING" | "ACTIVE", periodDays: 30 })

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
        <h3 className="font-semibold text-[var(--omni-text)]">Current Subscriptions</h3>
        {user.subscriptions.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--omni-text-muted)]">No active subscriptions</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--omni-border)]">
            {user.subscriptions.map((sub) => (
              <li key={sub.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--omni-text)]">{sub.plan.name}</p>
                    <p className="text-sm text-[var(--omni-text-muted)]">
                      {sub.status}{sub.trialEndsAt ? " · Trial ends " + new Date(sub.trialEndsAt).toLocaleDateString() : sub.currentPeriodEndsAt ? " · Period ends " + new Date(sub.currentPeriodEndsAt).toLocaleDateString() : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={sub.status === "ACTIVE" ? "omni-badge border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : sub.status === "TRIALING" ? "omni-badge border-[var(--omni-accent)]/30 bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]" : "omni-badge"}>
                      {sub.status}
                    </span>
                    {canManage && (sub.status === "ACTIVE" || sub.status === "TRIALING") && (
                      <button
                        type="button"
                        disabled={busy === "revoke-" + sub.id}
                        onClick={() => onRevoke(sub.id)}
                        className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-600 transition-colors hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                      >
                        {busy === "revoke-" + sub.id ? "Revoking..." : "Revoke"}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage && plans.length > 0 && (
        <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
          <h3 className="font-semibold text-[var(--omni-text)]">Assign Subscription</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <label className="text-sm font-medium text-[var(--omni-text-muted)]">Plan
              <select value={grantDraft.planId} onChange={(e) => setGrantDraft({ ...grantDraft, planId: e.target.value })} disabled={busy === "grant"} className="omni-input mt-1">
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-[var(--omni-text-muted)]">Type
              <select value={grantDraft.status} onChange={(e) => setGrantDraft({ ...grantDraft, status: e.target.value as "TRIALING" | "ACTIVE" })} disabled={busy === "grant"} className="omni-input mt-1">
                <option value="ACTIVE">Manual active</option><option value="TRIALING">Free trial</option>
              </select>
            </label>
            {grantDraft.status === "ACTIVE" && (
              <label className="text-sm font-medium text-[var(--omni-text-muted)]">Days
                <input type="number" min={1} max={366} value={grantDraft.periodDays} onChange={(e) => setGrantDraft({ ...grantDraft, periodDays: Number(e.target.value) })} disabled={busy === "grant"} className="omni-input mt-1 w-24" />
              </label>
            )}
            <button className="omni-btn-primary self-end" disabled={busy === "grant" || !grantDraft.planId} onClick={() => onGrant(grantDraft.planId, grantDraft.status, grantDraft.periodDays)}>
              {busy === "grant" ? "Assigning..." : "Assign access"}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

function UsageTab({ user }: { user: UserDetail }) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
        <h3 className="font-semibold text-[var(--omni-text)]">Usage Summary (30 days)</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          <StatCard label="Total Requests" value={user.usageSummary.totalRequests.toLocaleString()} icon={<BarChart3 className="h-4 w-4 text-[var(--omni-accent)]" />} />
          <StatCard label="Total Tokens" value={user.usageSummary.totalTokens.toLocaleString()} icon={<Activity className="h-4 w-4 text-[var(--omni-accent)]" />} />
          <StatCard label="Est. Cost" value={"$" + user.usageSummary.totalCost.toFixed(2)} icon={<CreditCard className="h-4 w-4 text-[var(--omni-accent)]" />} />
          <StatCard label="Top Model" value={user.usageSummary.topModels[0]?.model || "—"} icon={<Shield className="h-4 w-4 text-[var(--omni-accent)]" />} />
        </div>
      </section>

      {user.usageSummary.topModels.length > 0 && (
        <section className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-5">
          <h3 className="font-semibold text-[var(--omni-text)]">Top Models</h3>
          <table className="mt-4 w-full" role="table">
            <thead>
              <tr className="border-b border-[var(--omni-border)]">
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Model</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-[var(--omni-text-muted)]">Requests</th>
              </tr>
            </thead>
            <tbody>
              {user.usageSummary.topModels.map((m, i) => (
                <tr key={i} className="border-b border-[var(--omni-border)]/50">
                  <td className="px-3 py-2 font-mono text-sm text-[var(--omni-text)]">{m.model}</td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-[var(--omni-text)]">{m.count.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

function ActivityTab({ user }: { user: UserDetail }) {
  return (
    <div className="space-y-4">
      {user.recentActivity.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--omni-text-muted)]">No recent activity</p>
      ) : (
        <ul className="divide-y divide-[var(--omni-border)]">
          {user.recentActivity.map((activity) => (
            <li key={activity.id} className="py-3">
              <p className="font-medium text-[var(--omni-text)]">{activity.action.replaceAll("_", " ")}</p>
              <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
                {activity.targetType ? "Target: " + activity.targetType : ""}{activity.targetId ? " (" + activity.targetId + ")" : ""}
              </p>
              <time className="text-xs text-[var(--omni-text-muted)]">{new Date(activity.createdAt).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PermissionsTab({ user, canManage, busy, onUpdate }: { user: UserDetail; canManage: boolean; busy: string | null; onUpdate: (permission: string, granted: boolean) => void }) {
  const PERMISSIONS = [
    { key: "users.read", label: "View users", desc: "Read user accounts and profiles" },
    { key: "users.write", label: "Manage users", desc: "Modify roles, status, subscriptions" },
    { key: "plans.read", label: "View plans", desc: "Read subscription plans and entitlements" },
    { key: "plans.write", label: "Manage plans", desc: "Create, edit, delete plans" },
    { key: "providers.read", label: "View providers", desc: "Read AI providers and models" },
    { key: "providers.write", label: "Manage providers", desc: "Credentials, verification, pricing" },
    { key: "billing.read", label: "View billing", desc: "Read invoices, payments, history" },
    { key: "billing.write", label: "Manage billing", desc: "Refunds, subscriptions, reconciliation" },
    { key: "analytics.read", label: "View analytics", desc: "Usage, revenue, exports" },
    { key: "security.write", label: "Security", desc: "Rotate credentials, security settings" },
    { key: "settings.write", label: "Settings", desc: "Modify system configuration" },
    { key: "audit.read", label: "Audit logs", desc: "View immutable audit trails" },
    { key: "support.read", label: "View support", desc: "Read tickets and messages" },
    { key: "support.write", label: "Manage support", desc: "Assign, reply, close tickets" },
  ]

  return (
    <div className="space-y-4">
      {!canManage && user.role !== "SUPER_ADMIN" && (
        <p className="text-sm text-[var(--omni-text-muted)]">Only ADMIN role users can have delegated permissions. SUPER_ADMIN has all permissions implicitly.</p>
      )}
      <div className="rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4">
        {PERMISSIONS.map((perm) => {
          const granted = user.permissions.includes(perm.key)
          const isBusy = busy === "perm-" + perm.key
          return (
            <label key={perm.key} className="flex items-start gap-3 py-2">
              <input type="checkbox" checked={granted} disabled={!canManage || user.role === "SUPER_ADMIN" || isBusy} onChange={(e) => onUpdate(perm.key, e.target.checked)} className="mt-1 accent-[var(--omni-accent-solid)]" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-[var(--omni-text)]">{perm.label}</p>
                <p className="text-xs text-[var(--omni-text-muted)]">{perm.desc}</p>
              </div>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function AuditTab({ userId, actorId }: { userId: string; actorId: string }) {
  const [actorLogs, setActorLogs] = useState<Array<{ id: string; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string }>>([])
  const [targetLogs, setTargetLogs] = useState<Array<{ id: string; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string }>>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function loadLogs() {
      try {
        const res1 = await fetch("/api/admin/audit-logs?userId=" + userId, { cache: "no-store" })
        const res2 = await fetch("/api/admin/audit-logs?targetId=" + userId, { cache: "no-store" })
        const data1 = await res1.json()
        const data2 = await res2.json()
        if (active && res1.ok && res2.ok) {
          setActorLogs(data1.logs || [])
          setTargetLogs(data2.logs || [])
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadLogs()
    return () => { active = false }
  }, [userId, actorId])

  if (loading) return <p className="py-8 text-center text-sm text-[var(--omni-text-muted)]">Loading audit logs…</p>

  if (actorLogs.length === 0 && targetLogs.length === 0) return <p className="py-8 text-center text-sm text-[var(--omni-text-muted)]">No audit logs for this user</p>

  function renderLogTable(logs: Array<{ id: string; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string }>) {
    return logs.map((log) => (
      <tr key={log.id} className="border-b border-[var(--omni-border)]/50">
        <td className="px-3 py-2 text-sm font-medium text-[var(--omni-text)]">{log.action.replaceAll('_', ' ')}</td>
        <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]">
          {(log.targetType ? log.targetType : '') + (log.targetId ? ' (' + log.targetId + ')' : '')}
        </td>
        <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]"><time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString()}</time></td>
      </tr>
    ))
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]">
      {actorLogs.length > 0 && (
        <div className="border-b border-[var(--omni-border)]">
          <h4 className="px-4 py-3 text-sm font-medium text-[var(--omni-text-muted)]">Actions performed BY this user (actor)</h4>
          <table className="w-full" role="table">
            <thead>
              <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface)]">
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Action</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Target</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Time</th>
              </tr>
            </thead>
            <tbody>
              {renderLogTable(actorLogs)}
            </tbody>
          </table>
        </div>
      )}
      {targetLogs.length > 0 && (
        <div>
          <h4 className="px-4 py-3 text-sm font-medium text-[var(--omni-text-muted)]">Actions performed ON this user (target)</h4>
          <table className="w-full" role="table">
            <thead>
              <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface)]">
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Action</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Actor</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-[var(--omni-text-muted)]">Time</th>
              </tr>
            </thead>
            <tbody>
              {targetLogs.map((log) => (
                <tr key={log.id} className="border-b border-[var(--omni-border)]/50">
                  <td className="px-3 py-2 text-sm font-medium text-[var(--omni-text)]">{log.action.replaceAll('_', ' ')}</td>
                  <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]">
                    {log.metadata && typeof log.metadata === 'object' && 'actorEmail' in log.metadata
                      ? (log.metadata as { actorEmail?: string }).actorEmail || 'Unknown'
                      : 'Unknown'}
                  </td>
                  <td className="px-3 py-2 text-sm text-[var(--omni-text-muted)]"><time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString()}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
    <div className="ds-panel p-4">
      <div className="flex items-center gap-2.5">
        {icon}
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--omni-text-muted)]">{label}</p>
          <p className="truncate text-xl font-semibold tabular-nums text-[var(--omni-text)]">{value}</p>
        </div>
      </div>
    </div>
  )
}
