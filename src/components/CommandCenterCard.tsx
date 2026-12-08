'use client'

import { useCallback, useEffect, useState } from 'react'
import { Activity, CheckCircle2, Cpu, ListTodo, Plus, RefreshCw, RotateCcw, XCircle } from 'lucide-react'
import { estimateRequestCost } from '@/lib/cost-estimator'

interface CommandCenterResponse {
  checkedAt: string
  runtime: {
    ollamaReady: boolean
    ffmpegReady: boolean
    localImageReady: boolean
    localWanReady: boolean
    cpuCount: number
    loadAvg1m: number
    memoryUsedMb: number
    memoryTotalMb: number
  }
  modelsCount: number
  connectors: Array<{
    key: string
    name: string
    status: string
    keyRequired: boolean
  }>
  jobs: Array<{
    id: string
    kind: string
    title: string
    status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled'
    progress: number
    attempts: number
    createdAt: string
    durationMs?: number
    error?: string
  }>
}

export function CommandCenterCard() {
  const [data, setData] = useState<CommandCenterResponse | null>(null)
  const [mcpServers, setMcpServers] = useState<Array<{ id: string; name: string; transport: string; status: string; tools: string[] }>>([])
  const [insights, setInsights] = useState<{
    forecast?: { totalTokens30d: number; projectedNext30dTokens: number; confirmedCost30d: number; estimatedNext30dCost: number; note: string }
    leaderboard?: Array<{ displayName: string; provider: string; samples: number; avgRating: number; avgLatencyMs: number }>
  } | null>(null)
  const [referral, setReferral] = useState<{ myCode: string; referralsCount: number; creditsAwarded: number; alreadyClaimed: boolean } | null>(null)
  const [claimCode, setClaimCode] = useState('')
  const [claimMsg, setClaimMsg] = useState('')
  const [showcase, setShowcase] = useState<Array<{ id: string; title: string; summary: string; kind: string; authorName: string }>>([])
  const [pubTitle, setPubTitle] = useState('')
  const [pubSummary, setPubSummary] = useState('')
  const [pubConsent, setPubConsent] = useState(false)
  const [costSample, setCostSample] = useState('Analyze this 20-page research report and draft an executive summary.')
  const [loading, setLoading] = useState(true)
  const [jobTitle, setJobTitle] = useState('')
  const [busyJob, setBusyJob] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/command-center')
      if (res.ok) {
        const json = (await res.json()) as CommandCenterResponse
        setData(json)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/command-center').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/mcp/hub').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/analytics/insights').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/referrals').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/community/showcase').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([ccJson, mcpJson, insJson, refJson, showJson]) => {
        if (!active) return
        if (ccJson) setData(ccJson as CommandCenterResponse)
        if (Array.isArray(mcpJson?.localServers)) setMcpServers(mcpJson.localServers)
        if (insJson) setInsights(insJson)
        if (refJson?.myCode) setReferral(refJson)
        if (Array.isArray(showJson?.entries)) setShowcase(showJson.entries)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function mutateJob(payload: { action: 'enqueue'; kind: 'workflow'; title: string } | { action: 'cancel' | 'retry'; jobId: string }) {
    setBusyJob(true)
    try {
      await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      await refresh()
      if (payload.action === 'enqueue') setJobTitle('')
    } finally {
      setBusyJob(false)
    }
  }

  return (
    <section data-motion-id="MOTION-000299" className="omni-card omni-section-settle p-5 space-y-5 mt-6" aria-label="AI Command Center and Background Job Queue">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'var(--omni-text)' }}>
            <Activity className="h-4 w-4 text-sky-400" aria-hidden="true" />
            AI Command Center &amp; Background Job Queue
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--omni-text-muted)' }}>
            Live host runtimes, operational model/connector counts, and durable per-user job tracking.
          </p>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="omni-btn-secondary h-8 px-3 text-xs inline-flex items-center gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh Telemetry
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {[
              { label: 'Ollama / Qwen 3.5', ok: data.runtime.ollamaReady },
              { label: 'FFmpeg 9.0', ok: data.runtime.ffmpegReady },
              { label: 'Local Z-Image', ok: data.runtime.localImageReady },
              { label: 'Local Wan 2.2', ok: data.runtime.localWanReady },
            ].map((item, idx) => (
              <div key={`runtime-${idx}-${item.label}`} className="rounded-lg border p-2.5 flex items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                <span className="truncate font-medium" style={{ color: 'var(--omni-text)' }}>{item.label}</span>
                {item.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" /> : <XCircle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />}
              </div>
            ))}
            <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="flex items-center gap-1 font-medium" style={{ color: 'var(--omni-text)' }}>
                <Cpu className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                {data.runtime.cpuCount} CPUs · load {data.runtime.loadAvg1m}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--omni-text-muted)' }}>
                RAM {Math.round(data.runtime.memoryUsedMb / 1024)}/{Math.round(data.runtime.memoryTotalMb / 1024)} GB
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border p-3.5 space-y-2.5" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="text-xs font-semibold flex items-center justify-between" style={{ color: 'var(--omni-text)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <ListTodo className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Background Jobs ({data.jobs.length})
                </span>
                <span style={{ color: 'var(--omni-text-muted)' }}>{data.modelsCount} Operational Models</span>
              </div>
              <div className="flex gap-2">
                <input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Queue workflow checkpoint label…"
                  className="omni-input h-8 px-2.5 text-xs flex-1"
                />
                <button
                  type="button"
                  disabled={busyJob || !jobTitle.trim()}
                  onClick={() => mutateJob({ action: 'enqueue', kind: 'workflow', title: jobTitle.trim() })}
                  className="omni-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Enqueue
                </button>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {data.jobs.length === 0 ? (
                  <p className="text-xs py-2" style={{ color: 'var(--omni-text-muted)' }}>No background jobs recorded yet.</p>
                ) : (
                  data.jobs.slice(0, 8).map((job, idx) => (
                    <div key={`job-${idx}-${job.id}`} className="rounded border px-2.5 py-1.5 text-xs flex items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                      <div className="min-w-0">
                        <div className="truncate font-medium" style={{ color: 'var(--omni-text)' }}>
                          [{job.kind}] {job.title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                          {job.status} · {Math.round(job.progress * 100)}%{job.durationMs ? ` · ${job.durationMs}ms` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(job.status === 'queued' || job.status === 'running') && (
                          <button type="button" onClick={() => mutateJob({ action: 'cancel', jobId: job.id })} className="omni-btn-secondary h-7 px-2 text-[11px]">
                            Cancel
                          </button>
                        )}
                        {(job.status === 'failed' || job.status === 'canceled') && (
                          <button type="button" onClick={() => mutateJob({ action: 'retry', jobId: job.id })} className="omni-btn-secondary h-7 px-2 text-[11px] inline-flex items-center gap-1">
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-lg border p-3.5 space-y-2" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>
                Source Connectors ({data.connectors.filter((c) => c.status === 'ready').length}/{data.connectors.length} Ready)
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto text-[11px]">
                {data.connectors.map((c, idx) => (
                  <div key={`connector-${idx}-${c.key}`} className="rounded border px-2 py-1 flex items-center justify-between gap-1.5" style={{ borderColor: 'var(--omni-border)' }}>
                    <span className="truncate" style={{ color: 'var(--omni-text)' }}>{c.name}</span>
                    <span className={c.status === 'ready' ? 'text-emerald-400' : 'text-amber-400'}>
                      {c.status === 'ready' ? 'ready' : 'key needed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border p-3.5 space-y-2" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>
                MCP Integration Hub ({mcpServers.filter((s) => s.status === 'connected').length}/{mcpServers.length} Bridges Active)
              </div>
              <div className="space-y-1.5 text-[11px]">
                {mcpServers.map((s, idx) => (
                  <div key={`mcp-${idx}-${s.id}`} className="rounded border px-2.5 py-1.5 flex items-center justify-between gap-2" style={{ borderColor: 'var(--omni-border)' }}>
                    <div className="min-w-0">
                      <div className="truncate font-medium" style={{ color: 'var(--omni-text)' }}>{s.name}</div>
                      <div className="truncate" style={{ color: 'var(--omni-text-muted)' }}>{s.tools.join(', ')}</div>
                    </div>
                    <span className={s.status === 'connected' ? 'text-emerald-400 shrink-0' : 'text-amber-400 shrink-0'}>{s.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border p-3.5 space-y-2" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="text-xs font-semibold" style={{ color: 'var(--omni-text)' }}>
                Pre-Request Cost Estimator (Local vs Cloud)
              </div>
              <input
                value={costSample}
                onChange={(e) => setCostSample(e.target.value)}
                placeholder="Paste draft prompt to estimate token & USD cost…"
                className="omni-input h-8 px-2.5 text-xs w-full"
              />
              <div className="space-y-1 text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>
                <div>Qwen 3.5 4B (Local): <span className="text-emerald-400 font-mono">{estimateRequestCost({ promptChars: costSample.length, isLocal: true }).label}</span></div>
                <div>Cloud Reference ($2.50/$10 per MTok): <span className="font-mono" style={{ color: 'var(--omni-text)' }}>{estimateRequestCost({ promptChars: costSample.length, inputPricePerMTok: 2.5, outputPricePerMTok: 10 }).label}</span></div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border p-3.5 space-y-2 text-xs" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="font-semibold" style={{ color: 'var(--omni-text)' }}>Usage Forecasting &amp; Model Quality Leaderboard</div>
              {insights?.forecast && (
                <div className="text-[11px] space-y-0.5" style={{ color: 'var(--omni-text-muted)' }}>
                  <div>Confirmed 30d: <span className="font-mono">{insights.forecast.totalTokens30d.toLocaleString()} tok</span> · Est. next 30d: <span className="font-mono text-sky-400">{insights.forecast.projectedNext30dTokens.toLocaleString()} tok (~${insights.forecast.estimatedNext30dCost})</span></div>
                  <div className="opacity-80">{insights.forecast.note}</div>
                </div>
              )}
              {insights?.leaderboard && insights.leaderboard.length > 0 ? (
                <div className="space-y-1 text-[11px]">
                  {insights.leaderboard.slice(0, 5).map((m, idx) => (
                    <div key={`leaderboard-${idx}-${m.displayName}`} className="rounded border px-2 py-1 flex items-center justify-between" style={{ borderColor: 'var(--omni-border)' }}>
                      <span>{m.displayName} ({m.samples} evals)</span>
                      <span className="font-mono text-emerald-400">★ {m.avgRating} · {m.avgLatencyMs}ms</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px]" style={{ color: 'var(--omni-text-muted)' }}>Rate model comparison outputs in Multi-chat to populate verified leaderboard rankings.</p>
              )}
            </div>

            <div className="rounded-lg border p-3.5 space-y-2.5 text-xs" style={{ borderColor: 'var(--omni-border)' }}>
              <div className="font-semibold" style={{ color: 'var(--omni-text)' }}>Referral Credits &amp; Community Showcase</div>
              {referral && (
                <div className="text-[11px] space-y-1.5">
                  <div>
                    Your verified code: <code className="font-mono text-sky-400">{referral.myCode}</code> ({referral.referralsCount} referrals · {referral.creditsAwarded} credits)
                  </div>
                  <div className="flex gap-1.5">
                    <input value={claimCode} onChange={(e) => setClaimCode(e.target.value)} placeholder="Claim friend code (OMNI-XXXXXXXX)…" className="omni-input h-8 px-2 text-xs flex-1" />
                    <button
                      type="button"
                      disabled={referral.alreadyClaimed || !claimCode.trim()}
                      onClick={async () => {
                        const r = await fetch('/api/referrals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: claimCode.trim().toUpperCase() }) })
                        const d = await r.json()
                        if (r.ok) {
                          setClaimMsg(`Claimed ${d.code}!`)
                          setClaimCode('')
                          const refreshed = await fetch('/api/referrals')
                          if (refreshed.ok) {
                            const refJson = await refreshed.json()
                            if (refJson?.myCode) setReferral(refJson)
                          }
                        } else {
                          setClaimMsg(d.error || 'Claim failed')
                        }
                      }}
                      className="omni-btn-secondary h-8 px-2.5 text-xs"
                    >
                      {referral.alreadyClaimed ? 'Claimed' : 'Claim'}
                    </button>
                  </div>
                  {claimMsg && <div className="text-emerald-400">{claimMsg}</div>}
                </div>
              )}
              <div className="pt-2 border-t space-y-2 text-[11px]" style={{ borderColor: 'var(--omni-border)' }}>
                <div className="flex gap-1.5">
                  <input value={pubTitle} onChange={(e) => setPubTitle(e.target.value)} placeholder="Showcase title…" className="omni-input h-8 px-2 text-xs flex-1" />
                  <input value={pubSummary} onChange={(e) => setPubSummary(e.target.value)} placeholder="Short public summary…" className="omni-input h-8 px-2 text-xs flex-1" />
                  <button
                    type="button"
                    disabled={!pubConsent || !pubTitle.trim() || !pubSummary.trim()}
                    onClick={async () => {
                      const r = await fetch('/api/community/showcase', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({ action: 'publish', kind: 'project', title: pubTitle.trim(), summary: pubSummary.trim(), authorized: true }),
                      })
                      const d = await r.json()
                      if (r.ok && Array.isArray(d.entries)) {
                        setShowcase(d.entries)
                        setPubTitle('')
                        setPubSummary('')
                        setPubConsent(false)
                      }
                    }}
                    className="omni-btn-secondary h-8 px-2.5 text-xs"
                  >
                    Publish
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--omni-text-muted)' }}>
                  <input type="checkbox" checked={pubConsent} onChange={(e) => setPubConsent(e.target.checked)} />
                  Opt-in to publish publicly to Community Showcase ({showcase.length} entries)
                </label>
                {showcase.length > 0 ? (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                    {showcase.slice(0, 6).map((entry) => (
                      <div key={entry.id} className="rounded border px-2.5 py-1.5" style={{ borderColor: 'var(--omni-border)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium" style={{ color: 'var(--omni-text)' }}>{entry.title}</span>
                          <span className="shrink-0 font-mono text-[10px]" style={{ color: 'var(--omni-text-muted)' }}>
                            {entry.kind} · {entry.authorName}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2" style={{ color: 'var(--omni-text-muted)' }}>{entry.summary}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'var(--omni-text-muted)' }}>No showcase entries published yet.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
