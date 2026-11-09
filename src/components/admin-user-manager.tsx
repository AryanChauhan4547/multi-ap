'use client'

import { FormEvent, useState } from 'react'

type ManagedUser = {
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
}

type SubscriptionPlanOption = { id: string; key: string; name: string }

type GrantDraft = { planId: string; status: 'TRIALING' | 'ACTIVE'; periodDays: string }

function defaultGrant(plans: SubscriptionPlanOption[]): GrantDraft {
  const firstPaid = plans.find((plan) => plan.key !== 'free-trial')
  return { planId: firstPaid?.id ?? plans[0]?.id ?? '', status: firstPaid ? 'ACTIVE' : 'TRIALING', periodDays: '30' }
}

export default function AdminUserManager({ actorId, initialUsers, initialTotal, plans }: { actorId: string; initialUsers: ManagedUser[]; initialTotal: number; plans: SubscriptionPlanOption[] }) {
  const [users, setUsers] = useState<ManagedUser[]>(initialUsers)
  const [query, setQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [total, setTotal] = useState(initialTotal)
  const [loading, setLoading] = useState(false)
  const [busyUser, setBusyUser] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [grants, setGrants] = useState<Record<string, GrantDraft>>({})

  async function loadUsers(search = appliedQuery, cursor: string | null = null, append = false) {
    setLoading(true)
    setMessage('')
    try {
      const params = new URLSearchParams()
      if (search) params.set('q', search)
      if (cursor) params.set('cursor', cursor)
      const response = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not load users.')
      setUsers((current) => append ? [...current, ...body.users] : body.users)
      setNextCursor(body.nextCursor)
      setTotal(body.total)
      setAppliedQuery(search)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load users.')
    } finally {
      setLoading(false)
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await loadUsers(query.trim())
  }

  async function updateUser(target: ManagedUser, change: { role?: 'USER' | 'ADMIN'; isActive?: boolean }) {
    setBusyUser(target.id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify(change),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not update the user.')
      await loadUsers(appliedQuery)
      setMessage('Account change saved. Existing sessions have been revoked.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update the user.')
    } finally {
      setBusyUser(null)
    }
  }

  function grantFor(userId: string) {
    return grants[userId] ?? defaultGrant(plans)
  }

  function updateGrant(userId: string, update: Partial<GrantDraft>) {
    setGrants((current) => ({ ...current, [userId]: { ...grantFor(userId), ...update } }))
  }

  async function grantSubscription(target: ManagedUser) {
    const draft = grantFor(target.id)
    setBusyUser(target.id)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/users/${target.id}/subscription`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          planId: draft.planId,
          status: draft.status,
          ...(draft.status === 'ACTIVE' ? { periodDays: Number(draft.periodDays) } : {}),
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not assign access.')
      await loadUsers(appliedQuery)
      setMessage(`${body.planName} access assigned. Existing sessions have been refreshed.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not assign access.')
    } finally {
      setBusyUser(null)
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">Owner-only</p><h2 className="mt-1 text-xl font-semibold">User management</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Search accounts, review access, and change USER/ADMIN roles or account status. Changes are audited and revoke sessions.</p></div>
        <span className="text-sm text-[var(--text-secondary)]">{total} account{total === 1 ? '' : 's'}</span>
      </div>

      <form onSubmit={search} className="mt-5 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="admin-user-search">Search users</label>
        <input id="admin-user-search" className="input min-w-[220px] flex-1" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} placeholder="Search by name or email" />
        <button className="btn-outline" type="submit" disabled={loading}>{loading ? 'Loading…' : 'Search'}</button>
      </form>

      {message && <p role="status" className="mt-3 text-sm text-[var(--text-secondary)]">{message}</p>}
      {loading && users.length === 0 ? <p className="mt-6 text-sm text-[var(--text-secondary)]">Loading accounts…</p> : users.length === 0 ? <p className="mt-6 text-sm text-[var(--text-secondary)]">No matching accounts.</p> : (
        <div className="mt-5 space-y-3">
          {users.map((target) => {
            const subscription = target.subscriptions[0]
            const self = target.id === actorId
            const busy = busyUser === target.id
            return (
              <article key={target.id} className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-[220px] flex-1">
                    <h3 className="font-medium">{target.name || 'Unnamed account'}</h3>
                    <p className="mt-0.5 break-all text-sm text-[var(--text-secondary)]">{target.email || 'No email address'}</p>
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      {target.emailVerified ? 'Verified' : 'Unverified'} · Created {new Date(target.createdAt).toLocaleDateString()}
                      {target.billingExempt ? ' · Platform billing exempt' : ''}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {subscription ? `${subscription.plan.name} · ${subscription.status}${subscription.trialEndsAt ? ` · trial ends ${new Date(subscription.trialEndsAt).toLocaleDateString()}` : ''}` : 'No subscription'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">Role
                      <select className="input mt-1 min-w-32" value={target.role} disabled={!target.canManage || busy} onChange={(event) => void updateUser(target, { role: event.target.value as 'USER' | 'ADMIN' })}>
                        <option value="USER">User</option><option value="ADMIN">Admin</option><option value="SUPER_ADMIN" disabled>Super Admin</option>
                      </select>
                    </label>
                    <button type="button" className={target.isActive ? 'btn-outline' : 'btn-secondary'} disabled={!target.canManage || busy} onClick={() => void updateUser(target, { isActive: !target.isActive })}>
                      {busy ? 'Saving…' : target.isActive ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </div>
                {!target.canManage && <p className="mt-3 text-xs text-[var(--text-secondary)]">{self ? 'Your own account cannot be changed here.' : 'The configured owner and Super Admin are protected.'}</p>}
                {target.canManage && plans.length > 0 && <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-[var(--border)] pt-4">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Plan
                    <select className="input mt-1 min-w-44" value={grantFor(target.id).planId} disabled={busy} onChange={(event) => updateGrant(target.id, { planId: event.target.value })}>
                      {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Access type
                    <select className="input mt-1 min-w-32" value={grantFor(target.id).status} disabled={busy} onChange={(event) => updateGrant(target.id, { status: event.target.value as 'TRIALING' | 'ACTIVE' })}>
                      <option value="ACTIVE">Manual active</option><option value="TRIALING">Free trial</option>
                    </select>
                  </label>
                  {grantFor(target.id).status === 'ACTIVE' && <label className="text-xs font-medium text-[var(--text-secondary)]">Days
                    <input className="input mt-1 w-24" type="number" min={1} max={366} value={grantFor(target.id).periodDays} disabled={busy} onChange={(event) => updateGrant(target.id, { periodDays: event.target.value })} />
                  </label>}
                  <button type="button" className="btn-secondary" disabled={busy || !grantFor(target.id).planId} onClick={() => void grantSubscription(target)}>{busy ? 'Saving…' : 'Assign access'}</button>
                </div>}
              </article>
            )
          })}
        </div>
      )}

      {nextCursor && <button className="btn-outline mt-5" type="button" onClick={() => void loadUsers(appliedQuery, nextCursor, true)} disabled={loading}>{loading ? 'Loading…' : 'Load more accounts'}</button>}
    </section>
  )
}
