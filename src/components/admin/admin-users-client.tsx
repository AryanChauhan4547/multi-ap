'use client'

import React, { FormEvent, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle2,
  ExternalLink,
  MoreHorizontal,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserMinus,
  UserX,
  Users,
} from 'lucide-react'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'
import { usePresenceState } from '@/lib/motion/presence'

export type ManagedUserRow = {
  id: string
  name: string | null
  email: string | null
  emailVerified: string | null
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'
  isActive: boolean
  billingExempt: boolean
  createdAt: string
  canManage: boolean
  subscriptions: Array<{
    status: string
    trialEndsAt: string | null
    currentPeriodEndsAt: string | null
    plan: { name: string; key: string }
  }>
  _count?: { conversations: number; usageRecords: number }
}

type PlanOption = { id: string; key: string; name: string }

export function AdminUsersClient({
  actorId,
  isOwner,
  canWriteUsers,
  canWriteSubscriptions,
  initialUsers,
  initialTotal,
  initialNextCursor = null,
  plans,
}: {
  actorId: string
  isOwner: boolean
  canWriteUsers: boolean
  canWriteSubscriptions: boolean
  initialUsers: ManagedUserRow[]
  initialTotal: number
  initialNextCursor?: string | null
  plans: PlanOption[]
}) {
  const [users, setUsers] = useState<ManagedUserRow[]>(initialUsers)
  const [total, setTotal] = useState(initialTotal)
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null)

  const [grantTarget, setGrantTarget] = useState<ManagedUserRow | null>(null)
  const [grantOpen, setGrantOpen] = useState(false)
  const grantPresence = usePresenceState(grantOpen && Boolean(grantTarget), 180)
  const [grantPlanId, setGrantPlanId] = useState(
    plans.find((p) => p.key !== 'free-trial')?.id ?? plans[0]?.id ?? '',
  )
  const [grantStatus, setGrantStatus] = useState<'ACTIVE' | 'TRIALING'>(
    plans.some((p) => p.key !== 'free-trial') ? 'ACTIVE' : 'TRIALING',
  )
  const [grantDays, setGrantDays] = useState('30')

  const [openMenuUserId, setOpenMenuUserId] = useState<string | null>(null)

  function openGrantModal(user: ManagedUserRow) {
    setGrantTarget(user)
    setGrantOpen(true)
  }

  function closeGrantModal() {
    setGrantOpen(false)
  }

  async function fetchUsers(opts?: {
    q?: string
    role?: string
    status?: string
    cursor?: string | null
    append?: boolean
  }) {
    setLoading(true)
    try {
      const q = opts?.q ?? query.trim()
      const role = opts?.role ?? roleFilter
      const status = opts?.status ?? statusFilter
      const params = new URLSearchParams()
      if (q) params.set('q', q)
      if (role) params.set('role', role)
      if (status) params.set('status', status)
      if (opts?.cursor) params.set('cursor', opts.cursor)

      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not load users.')
      setUsers((prev) => (opts?.append ? [...prev, ...body.users] : body.users))
      setTotal(body.total)
      setNextCursor(body.nextCursor)
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to load users.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault()
    await fetchUsers({ q: query.trim() })
  }

  async function patchUser(
    target: ManagedUserRow,
    patch: { role?: 'USER' | 'ADMIN'; isActive?: boolean; billingExempt?: boolean },
  ) {
    setBusyId(target.id)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update account.')
      await fetchUsers()
      setNotice({
        tone: 'success',
        text: `Updated ${target.email ?? target.id}. Active sessions were invalidated.`,
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' })
    } finally {
      setBusyId(null)
    }
  }

  async function submitGrant(e: FormEvent) {
    e.preventDefault()
    if (!grantTarget || !grantPlanId) return
    setBusyId(grantTarget.id)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${grantTarget.id}/subscription`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          planId: grantPlanId,
          status: grantStatus,
          ...(grantStatus === 'ACTIVE' ? { periodDays: Number(grantDays) } : {}),
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not assign subscription.')
      setGrantOpen(false)
      await fetchUsers()
      setNotice({
        tone: 'success',
        text: `Assigned ${body.planName} (${body.status}) to ${grantTarget.email ?? grantTarget.id}.`,
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Assignment failed.' })
    } finally {
      setBusyId(null)
    }
  }

  async function removeUserDirectly(user: ManagedUserRow, mode: 'deactivate' | 'delete') {
    setOpenMenuUserId(null)
    setBusyId(user.id)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode,
          direct: true,
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not remove account.')
      const label = user.email ?? user.id
      await fetchUsers()
      setNotice({
        tone: 'success',
        text: body.message || (mode === 'delete' ? `Deleted account ${label}.` : `Deactivated account ${label}.`),
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Account removal failed.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div data-motion-id="MOTION-000349" className="omni-section-settle space-y-6">
      <AdminPageHeader
        eyebrow="Identity & Access"
        title="Users & Accounts"
        description="Search accounts, enforce suspensions, manage delegated ADMIN roles, and inspect per-user subscriptions and usage."
        actions={
          isOwner && (
            <Link
              href="/admin/rbac"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--sidebar)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] hover:border-[var(--primary)]/50"
            >
              <Shield className="h-3.5 w-3.5 text-[var(--primary)]" /> Delegated RBAC
            </Link>
          )
        }
      />

      {notice && (
        <div
          key={`${notice.tone}-${notice.text}`}
          data-motion-id="MOTION-000217"
          className="omni-tab-enter"
        >
          <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
        </div>
      )}

      <AdminPanelCard
        title="Account Directory"
        description={`${total.toLocaleString()} total account${total === 1 ? '' : 's'} matching filter`}
      >
        <form
          onSubmit={handleSearch}
          data-motion-id="MOTION-000250"
          className="mb-5 flex flex-wrap items-center gap-3"
        >
          <div className="omni-focus-sweep relative min-w-[240px] flex-1 rounded-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by email or name..."
              maxLength={100}
              className="omni-recessed-input h-9 w-full rounded-xl pl-9 pr-3 text-xs"
            />
          </div>
          <div className="omni-focus-sweep rounded-xl">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                void fetchUsers({ role: e.target.value })
              }}
              className="omni-recessed-input h-9 w-auto min-w-[140px] rounded-xl px-3 text-xs"
            >
              <option value="">All roles</option>
              <option value="USER">USER</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
          </div>
          <div className="omni-focus-sweep rounded-xl">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                void fetchUsers({ status: e.target.value })
              }}
              className="omni-recessed-input h-9 w-auto min-w-[150px] rounded-xl px-3 text-xs"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="verified">Email verified</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>
          <button type="submit" disabled={loading} className="ds-btn-primary h-9 cursor-pointer px-4 text-xs font-medium transition-transform duration-150 active:scale-[0.97]">
            {loading ? 'Searching…' : 'Search'}
          </button>
        </form>

        {users.length === 0 ? (
          <AdminEmptyState
            icon={<Users className="h-5 w-5" />}
            title="No accounts match"
            description="Adjust your search query or role/status filters."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--ds-line)]">
            <table className="min-w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 text-left text-[11px] font-medium text-[var(--ds-text-2)]">
                  <th className="px-4 py-2.5">Account</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Subscription</th>
                  <th className="px-4 py-2.5">Activity</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ds-line)] bg-[var(--ds-panel)]">
                {users.map((u, idx) => {
                  const sub = u.subscriptions[0]
                  const busy = busyId === u.id
                  const isSelf = u.id === actorId
                  return (
                    <tr
                      key={u.id}
                      style={{ animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                      className="omni-card-stagger transition-colors hover:bg-[var(--omni-surface-2)]/40"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[var(--omni-text)]">
                          {u.name || 'Unnamed user'}
                        </div>
                        <div className="text-xs text-[var(--omni-text-muted)]">
                          {u.email || 'No email'}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {u.emailVerified ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              <ShieldAlert className="h-3 w-3" /> Unverified
                            </span>
                          )}
                          {u.billingExempt && (
                            <span className="text-[10px] font-medium text-[var(--omni-section-accent)]">· Billing Exempt</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {isOwner && u.canManage ? (
                          <select
                            aria-label={`Role for ${u.email ?? u.id}`}
                            value={u.role}
                            disabled={busy}
                            onChange={(e) =>
                              void patchUser(u, { role: e.target.value as 'USER' | 'ADMIN' })
                            }
                            className="omni-recessed-input h-8 w-28 rounded-lg px-2 py-1 text-xs"
                          >
                            <option value="USER">USER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        ) : (
                          <StatusBadge
                            tone={
                              u.role === 'SUPER_ADMIN'
                                ? 'primary'
                                : u.role === 'ADMIN'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {u.role}
                          </StatusBadge>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge tone={u.isActive ? 'success' : 'danger'} dot>
                          {u.isActive ? 'Active' : 'Suspended'}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {sub ? (
                          <div>
                            <span className="font-medium text-[var(--omni-text)]">
                              {sub.plan.name}
                            </span>
                            <span className="block text-[var(--omni-text-muted)]">{sub.status}</span>
                          </div>
                        ) : (
                          <span className="text-[var(--omni-text-muted)]">No active plan</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[var(--omni-text-muted)]">
                        {u._count
                          ? `${u._count.conversations} chats · ${u._count.usageRecords} reqs`
                          : new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <Link
                            href={`/admin/users/${u.id}`}
                            className="omni-btn-secondary !px-2.5 !py-1.5 !text-xs"
                          >
                            Inspect <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canWriteSubscriptions && plans.length > 0 && u.canManage && isOwner && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openGrantModal(u)}
                              className="omni-btn-secondary !px-2.5 !py-1.5 !text-xs"
                            >
                              Grant Plan
                            </button>
                          )}
                          {(isOwner || canWriteUsers) && u.canManage && !isSelf && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void patchUser(u, { isActive: !u.isActive })}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                u.isActive
                                  ? 'border-rose-500/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-400'
                                  : 'border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400'
                              }`}
                            >
                              {u.isActive ? (
                                <>
                                  <UserX className="h-3 w-3" /> Suspend
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3 w-3" /> Reactivate
                                </>
                              )}
                            </button>
                          )}
                          {isOwner && u.canManage && !isSelf && (
                            <button
                              type="button"
                              aria-label={`Delete user ${u.email ?? u.id}`}
                              title="Delete user directly"
                              disabled={busy}
                              data-testid={`direct-delete-user-${u.id}`}
                              onClick={() => void removeUserDirectly(u, 'delete')}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-500 transition-colors hover:border-rose-500/60 hover:bg-rose-500/20 disabled:opacity-45"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Account actions for ${u.email ?? u.id}`}
                              disabled={busy}
                              onClick={() => setOpenMenuUserId((cur) => (cur === u.id ? null : u.id))}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-border-strong)] hover:text-[var(--omni-text)]"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                            {openMenuUserId === u.id && (
                              <div
                                role="menu"
                                className="absolute right-0 top-9 z-30 w-52 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-1.5 text-left text-xs shadow-xl"
                              >
                                <Link
                                  href={`/admin/users/${u.id}`}
                                  onClick={() => setOpenMenuUserId(null)}
                                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--omni-text)] hover:bg-[var(--omni-surface-2)]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" /> Inspect Account
                                </Link>
                                {isOwner && (
                                  <Link
                                    href={`/admin/rbac?userId=${u.id}`}
                                    onClick={() => setOpenMenuUserId(null)}
                                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-[var(--omni-surface-2)]"
                                  >
                                    <Shield className="h-3.5 w-3.5" /> Manage Permissions
                                  </Link>
                                )}
                                {canWriteSubscriptions && plans.length > 0 && u.canManage && isOwner && (
                                  <button
                                    type="button"
                                    onClick={() => { setOpenMenuUserId(null); openGrantModal(u) }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--background)]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Assign Subscription
                                  </button>
                                )}
                                {(isOwner || canWriteUsers) && u.canManage && !isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => { setOpenMenuUserId(null); void patchUser(u, { isActive: !u.isActive }) }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[var(--background)]"
                                  >
                                    {u.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                                    {u.isActive ? 'Suspend Account' : 'Reactivate Account'}
                                  </button>
                                )}
                                {isOwner && u.canManage && !isSelf && (
                                  <div className="my-1 border-t border-[var(--border)] pt-1">
                                    <button
                                      type="button"
                                      onClick={() => void removeUserDirectly(u, 'deactivate')}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-amber-500 hover:bg-amber-500/10"
                                    >
                                      <UserMinus className="h-3.5 w-3.5" /> Deactivate Account
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void removeUserDirectly(u, 'delete')}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-rose-500 hover:bg-rose-500/10"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" /> Delete Account
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {nextCursor && (
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchUsers({ cursor: nextCursor, append: true })}
              className="btn-outline"
            >
              {loading ? 'Loading…' : 'Load more accounts'}
            </button>
          </div>
        )}
      </AdminPanelCard>

      {/* Grant Subscription Modal */}
      {grantPresence.rendered && grantTarget && (
        <div
          data-motion-id="MOTION-000216"
          data-presence={grantPresence.phase}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 transition-opacity duration-150 ${
            grantPresence.phase === 'entered' ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={closeGrantModal}
        >
          <form
            onSubmit={submitGrant}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md space-y-4 rounded-lg border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-5 shadow-2xl transition-[opacity,transform] duration-150 ease-out ${
              grantPresence.phase === 'entered'
                ? 'translate-y-0 scale-100 opacity-100'
                : 'translate-y-1.5 scale-[0.985] opacity-0'
            }`}
          >
            <h3 className="text-lg font-semibold">Assign Manual Access</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Grant plan access to <span className="font-medium text-[var(--foreground)]">{grantTarget.email}</span>. Audited and enforced server-side.
            </p>
            <label className="block text-xs font-medium">
              Plan
              <select
                value={grantPlanId}
                onChange={(e) => setGrantPlanId(e.target.value)}
                className="input mt-1"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium">
              Access Status
              <select
                value={grantStatus}
                onChange={(e) => setGrantStatus(e.target.value as 'ACTIVE' | 'TRIALING')}
                className="input mt-1"
              >
                <option value="ACTIVE">Manual Active</option>
                <option value="TRIALING">Free Trial</option>
              </select>
            </label>
            {grantStatus === 'ACTIVE' && (
              <label className="block text-xs font-medium">
                Duration (Days, 1–366)
                <input
                  type="number"
                  min={1}
                  max={366}
                  required
                  value={grantDays}
                  onChange={(e) => setGrantDays(e.target.value)}
                  className="input mt-1"
                />
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={closeGrantModal} className="btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={busyId === grantTarget.id} className="btn-primary">
                {busyId === grantTarget.id ? 'Assigning…' : 'Assign Access'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
