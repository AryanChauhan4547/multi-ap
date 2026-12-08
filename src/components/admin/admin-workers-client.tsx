'use client'

import { useEffect, useState } from 'react'

export default function AdminWorkersClient() {
  const [data, setData] = useState<any>(null)
  const [gpuAction, setGpuAction] = useState<string | null>(null)

  async function load() {
    const res = await fetch('/api/admin/workers')
    if (res.ok) setData(await res.json())
  }
  useEffect(() => { (async () => { await load() })() }, [])

  async function retry(id: string) {
    await fetch(`/api/admin/jobs/${id}/retry`, { method: 'POST' })
    load()
  }
  async function cancel(id: string) {
    await fetch(`/api/admin/jobs/${id}/cancel`, { method: 'POST' })
    load()
  }
  async function gpu(action: 'start' | 'stop') {
    if (!confirm(`Confirm ${action} cloud GPU worker?`)) return
    setGpuAction(action)
    await fetch('/api/admin/gpu-worker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    setGpuAction(null)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Hybrid AI & Workers</h1>
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">Local jobs</div>
          <div className="text-2xl font-bold">{data?.usageSummary?.localJobs ?? 0}</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">Cloud jobs</div>
          <div className="text-2xl font-bold">{data?.usageSummary?.cloudJobs ?? 0}</div>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Workers</h2>
        <table className="w-full text-sm">
          <thead><tr><th>ID</th><th>Name</th><th>Type</th><th>Status</th><th>Last Heartbeat</th><th>Active/Max</th><th>Models</th></tr></thead>
          <tbody>
            {(data?.workers ?? []).map((w: any) => (
              <tr key={w.id} className="border-t">
                <td>{w.id}</td>
                <td>{w.name}</td>
                <td>{w.type ?? 'LOCAL'}</td>
                <td>{w.status}</td>
                <td>{w.lastHeartbeatAt ? new Date(w.lastHeartbeatAt).toLocaleString() : '-'}</td>
                <td>{w.activeJobs}/{w.maxConcurrentJobs}</td>
                <td>{(w.ollamaModels ?? []).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Job Queue</h2>
        <table className="w-full text-sm">
          <thead><tr><th>ID</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {(data?.recentJobs ?? []).map((j: any) => (
              <tr key={j.id} className="border-t">
                <td className="font-mono text-xs">{j.id.slice(0, 8)}</td>
                <td>{j.type}</td>
                <td>{j.status}</td>
                <td className="space-x-2">
                  {(j.status === 'FAILED' || j.status === 'CANCELLED') && (
                    <button onClick={() => retry(j.id)} className="text-blue-600">Retry</button>
                  )}
                  {['QUEUED', 'CLAIMED', 'RUNNING'].includes(j.status) && (
                    <button onClick={() => cancel(j.id)} className="text-red-600">Cancel</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-x-2">
        <button onClick={() => gpu('start')} disabled={gpuAction !== null} className="rounded bg-green-600 px-3 py-1 text-white">Start Cloud GPU</button>
        <button onClick={() => gpu('stop')} disabled={gpuAction !== null} className="rounded bg-red-600 px-3 py-1 text-white">Stop Cloud GPU</button>
      </section>
    </div>
  )
}
