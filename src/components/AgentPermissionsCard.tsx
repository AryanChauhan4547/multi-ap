'use client'

import { useEffect, useState } from 'react'
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react'

interface AgentPolicy {
  allowWebSearch: boolean
  allowBrowserAgent: boolean
  allowCodeSandbox: boolean
  allowKnowledgeRead: boolean
  requireApprovalForExternal: boolean
  updatedAt?: string
}

export function AgentPermissionsCard() {
  const [policy, setPolicy] = useState<AgentPolicy | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/agents/permissions', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.policy) setPolicy(d.policy)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function save(next: AgentPolicy) {
    setSaving(true)
    setNotice('')
    try {
      const res = await fetch('/api/agents/permissions', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          allowWebSearch: next.allowWebSearch,
          allowBrowserAgent: next.allowBrowserAgent,
          allowCodeSandbox: next.allowCodeSandbox,
          allowKnowledgeRead: next.allowKnowledgeRead,
          requireApprovalForExternal: next.requireApprovalForExternal,
        }),
      })
      const d = await res.json()
      if (res.ok && d.policy) {
        setPolicy(d.policy)
        setNotice('Server-enforced agent permissions updated.')
      }
    } finally {
      setSaving(false)
    }
  }

  if (!policy) return null

  const items: Array<{ key: keyof Omit<AgentPolicy, 'updatedAt'>; label: string; desc: string }> = [
    { key: 'allowWebSearch', label: 'Public Source Search Connectors', desc: 'Query Wikipedia, OpenAlex, arXiv, DOAJ, and World Bank.' },
    { key: 'allowBrowserAgent', label: 'Isolated Chromium Browser Agent', desc: 'Allow agents to open public HTTPS pages in sandboxed Chromium.' },
    { key: 'allowCodeSandbox', label: 'Docker Code Interpreter Sandbox', desc: 'Allow isolated --network=none container execution.' },
    { key: 'allowKnowledgeRead', label: 'Knowledge Base RAG Access', desc: 'Allow agents to cite user-owned indexed documents.' },
    { key: 'requireApprovalForExternal', label: 'Human Approval for External Actions', desc: 'Require explicit user confirmation before external/sensitive mutations.' },
  ]

  return (
    <section className="omni-card mt-6 space-y-4 p-5" aria-label="Agent Permission Dashboard">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
            <ShieldCheck className="h-4 w-4 text-[var(--omni-success)]" aria-hidden="true" />
            Agent Permission Dashboard
          </h2>
          <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
            Control which tools AI agents may invoke on your account. Browser &amp; sandbox toggles are enforced server-side.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void save({
              allowWebSearch: false,
              allowBrowserAgent: false,
              allowCodeSandbox: false,
              allowKnowledgeRead: false,
              requireApprovalForExternal: true,
            })
          }
          className="omni-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs text-[var(--omni-danger)]"
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Revoke Tool Access
        </button>
      </div>

      {notice && <p className="text-xs font-medium text-[var(--omni-success)]">{notice}</p>}

      <div data-motion-id="MOTION-000294" className="omni-card-stagger grid gap-2.5 sm:grid-cols-2">
        {items.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/30 p-3 text-xs transition-all duration-150 hover:-translate-y-px hover:border-[var(--omni-border-strong)]"
          >
            <div>
              <div className="flex items-center gap-1.5 font-medium text-[var(--omni-text)]">
                {saving && <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />}
                {item.label}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--omni-text-muted)]">
                {item.desc}
              </div>
            </div>
            <input
              type="checkbox"
              checked={policy[item.key]}
              disabled={saving}
              onChange={(e) => void save({ ...policy, [item.key]: e.target.checked })}
              className="mt-0.5 accent-[var(--omni-accent)]"
            />
          </label>
        ))}
      </div>
    </section>
  )
}
