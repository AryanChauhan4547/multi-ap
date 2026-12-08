'use client'

import React, { useState } from 'react'
import { Lock, RotateCcw, Save, Shield, ShieldCheck } from 'lucide-react'
import type { AdminPermission } from '@/lib/admin-permissions'
import {
  AdminEmptyState,
  AdminNoticeBanner,
  AdminPageHeader,
  AdminPanelCard,
  StatusBadge,
} from './admin-ui'

type AdminAccountRow = {
  id: string
  name: string | null
  email: string | null
  isActive: boolean
  hasCustomGrant: boolean
  permissions: AdminPermission[]
  note: string | null
  updatedAt: string | null
}

export function AdminRbacClient({
  superAdmin,
  initialDefaultPermissions,
  delegatablePermissions,
  ownerOnlyPermissions,
  permissionDescriptions,
  initialAdmins,
  initialSelectedAdminId = null,
}: {
  superAdmin: { id: string; name: string | null; email: string | null } | null
  initialDefaultPermissions: AdminPermission[]
  delegatablePermissions: readonly AdminPermission[]
  ownerOnlyPermissions: readonly AdminPermission[]
  permissionDescriptions: Record<AdminPermission, string>
  initialAdmins: AdminAccountRow[]
  initialSelectedAdminId?: string | null
}) {
  const [defaultPerms, setDefaultPerms] = useState<Set<AdminPermission>>(
    new Set(initialDefaultPermissions),
  )
  const [admins, setAdmins] = useState<AdminAccountRow[]>(initialAdmins)
  const matchedInitialAdmin = initialSelectedAdminId
    ? initialAdmins.find((a) => a.id === initialSelectedAdminId) ?? null
    : null
  const [selectedAdminId, setSelectedAdminId] = useState<string>(
    matchedInitialAdmin?.id ?? initialAdmins[0]?.id ?? '',
  )
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(
    initialSelectedAdminId && !matchedInitialAdmin
      ? {
          tone: 'info',
          text: 'The selected user is not a delegated ADMIN account. Promote them to ADMIN in Users first to assign per-admin overrides.',
        }
      : null,
  )

  const selectedAdmin = admins.find((a) => a.id === selectedAdminId) ?? null
  const [customPerms, setCustomPerms] = useState<Set<AdminPermission>>(
    new Set(selectedAdmin?.permissions ?? initialDefaultPermissions),
  )

  function selectAdmin(admin: AdminAccountRow) {
    setSelectedAdminId(admin.id)
    setCustomPerms(new Set(admin.permissions))
  }

  function togglePerm(set: Set<AdminPermission>, setter: (next: Set<AdminPermission>) => void, perm: AdminPermission) {
    const next = new Set(set)
    if (next.has(perm)) next.delete(perm)
    else next.add(perm)
    setter(next)
  }

  async function saveDefaults() {
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/rbac', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ defaultPermissions: [...defaultPerms] }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update RBAC defaults.')
      setNotice({ tone: 'success', text: 'Default ADMIN permissions updated and audited.' })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function saveCustomGrant() {
    if (!selectedAdmin) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${selectedAdmin.id}/permissions`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ permissions: [...customPerms] }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not update admin grant.')
      setAdmins((prev) =>
        prev.map((a) =>
          a.id === selectedAdmin.id
            ? { ...a, hasCustomGrant: true, permissions: body.permissions, updatedAt: body.updatedAt }
            : a,
        ),
      )
      setNotice({ tone: 'success', text: `Saved custom permissions for ${selectedAdmin.email}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  async function resetAdminGrant() {
    if (!selectedAdmin) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch(`/api/admin/users/${selectedAdmin.id}/permissions`, {
        method: 'DELETE',
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error || 'Could not reset permissions.')
      const fallback = [...defaultPerms]
      setCustomPerms(new Set(fallback))
      setAdmins((prev) =>
        prev.map((a) =>
          a.id === selectedAdmin.id ? { ...a, hasCustomGrant: false, permissions: fallback } : a,
        ),
      )
      setNotice({ tone: 'success', text: `${selectedAdmin.email} reset to role defaults.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Reset failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Owner-Only Governance"
        title="Roles & Delegated RBAC"
        description="Configure scoped permissions for delegated ADMIN accounts while preserving the single SUPER_ADMIN database constraint."
      />

      {notice && (
        <AdminNoticeBanner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} />
      )}

      {/* Single SUPER_ADMIN lock card */}
      <AdminPanelCard
        title="Single SUPER_ADMIN Anchor"
        description="Enforced at the PostgreSQL layer via partial unique index users_single_super_admin_idx."
      >
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--omni-accent)]/30 bg-[var(--omni-accent-soft)] p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-[var(--omni-accent)]" />
            <div>
              <p className="text-sm font-semibold text-[var(--omni-text)]">{superAdmin?.email ?? 'Not bootstrapped'}</p>
              <p className="text-xs text-[var(--omni-text-muted)]">
                Exclusive access to: {ownerOnlyPermissions.join(', ')}
              </p>
            </div>
          </div>
          <StatusBadge tone="primary" dot>
            SUPER_ADMIN · Immutable
          </StatusBadge>
        </div>
      </AdminPanelCard>

      <div data-motion-id="MOTION-000331" className="omni-card-stagger grid gap-6 lg:grid-cols-2">
        {/* Default ADMIN Role Policy */}
        <AdminPanelCard
          title="Default ADMIN Role Permissions"
          description="Applied to any ADMIN user without a per-user override."
          actions={
            <button
              type="button"
              disabled={busy}
              data-motion-id="MOTION-000332"
              onClick={saveDefaults}
              className="omni-btn-primary px-3 py-1.5 text-xs transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96]"
            >
              <Save className="h-3.5 w-3.5" /> Save Defaults
            </button>
          }
        >
          <div className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
            {delegatablePermissions.map((perm) => (
              <label
                key={perm}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3 transition-colors hover:border-[var(--omni-border-strong)]"
              >
                <input
                  type="checkbox"
                  checked={defaultPerms.has(perm)}
                  onChange={() => togglePerm(defaultPerms, setDefaultPerms, perm)}
                  className="mt-1 accent-[var(--omni-accent-solid)]"
                />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-[var(--omni-text)]">{perm}</p>
                  <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                    {permissionDescriptions[perm]}
                  </p>
                </div>
              </label>
            ))}
            {ownerOnlyPermissions.map((perm) => (
              <div
                key={perm}
                className="flex items-start gap-3 rounded-xl border border-dashed border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 p-3 opacity-65"
              >
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--omni-text-muted)]" />
                <div>
                  <p className="font-mono text-xs font-semibold text-[var(--omni-text)]">{perm} (Owner-only)</p>
                  <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
                    {permissionDescriptions[perm]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </AdminPanelCard>

        {/* Per-Admin Custom Overrides */}
        <AdminPanelCard
          title="Per-Admin Permission Overrides"
          description="Promote a user to ADMIN in Users & Accounts, then customize their exact capabilities here."
        >
          {admins.length === 0 ? (
            <AdminEmptyState
              icon={<Shield className="h-5 w-5" />}
              title="No delegated ADMIN accounts"
              description="Promote a verified USER to ADMIN in Users & Accounts to configure per-admin permissions."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {admins.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => selectAdmin(a)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selectedAdminId === a.id
                        ? 'border-[var(--omni-accent)] bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]'
                        : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)] hover:border-[var(--omni-border-strong)] hover:text-[var(--omni-text)]'
                    }`}
                  >
                    {a.email} {a.hasCustomGrant ? '· Custom' : ''}
                  </button>
                ))}
              </div>

              {selectedAdmin && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--omni-text-muted)]">
                      Editing: <strong className="text-[var(--omni-text)]">{selectedAdmin.email}</strong>
                    </span>
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={resetAdminGrant} className="omni-btn-secondary px-3 py-1.5 text-xs">
                        <RotateCcw className="h-3 w-3" /> Reset
                      </button>
                      <button type="button" disabled={busy} onClick={saveCustomGrant} className="omni-btn-primary px-3 py-1.5 text-xs">
                        <Save className="h-3 w-3" /> Save Override
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                    {delegatablePermissions.map((perm) => (
                      <label
                        key={perm}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-2.5 transition-colors hover:border-[var(--omni-border-strong)]"
                      >
                        <input
                          type="checkbox"
                          checked={customPerms.has(perm)}
                          onChange={() => togglePerm(customPerms, setCustomPerms, perm)}
                          className="mt-0.5 accent-[var(--omni-accent-solid)]"
                        />
                        <div>
                          <p className="font-mono text-xs font-semibold text-[var(--omni-text)]">{perm}</p>
                          <p className="text-[11px] text-[var(--omni-text-muted)]">
                            {permissionDescriptions[perm]}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </AdminPanelCard>
      </div>
    </div>
  )
}
