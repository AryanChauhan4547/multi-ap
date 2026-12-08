'use client'

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, lazy, Suspense } from 'react'
import Link from 'next/link'
import { AnimatedChartMorph } from '@/components/motion/app-interactions/AnimatedChartMorph'
import { AnimatedNumber } from '@/components/motion/app-interactions/AnimatedNumber'
import { AnimatedSegmentedControl } from '@/components/motion/controls/AnimatedSegmentedControl'
import { ProceduralMotionSurface } from '@/components/motion/ProceduralMotionSurface'
import { useMotion } from '@/providers/MotionProvider'

const InteractiveVoxelField = lazy(() =>
  import('@/components/motion/webgl/InteractiveVoxelField').then((m) => ({ default: m.InteractiveVoxelField })),
)
const LazyDataFlowParticles = lazy(() =>
  import('@/components/motion/app-interactions/DataFlowParticles').then((m) => ({
    default: m.DataFlowParticles,
  })),
)
import {
  ArrowLeft,
  BarChart3,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { escapeCsvCell } from '@/lib/csv-escape'
import { evaluateExcelFormula, runReadOnlyDatasetSql, type SqlQueryResult } from '@/lib/sql-lite-query'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'

type Row = Record<string, string | number>

interface SavedSession {
  id: string
  fileName: string
  headers: string[]
  rows: Row[]
  transforms: string[]
  savedAt: string
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function parseCsvOrTsv(text: string, delimiter: string): { headers: string[]; rows: Row[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (!lines.length) return { headers: [], rows: [] }
  const headers = parseDelimitedLine(lines[0], delimiter).filter(Boolean)
  const rows: Row[] = []
  for (let i = 1; i < Math.min(lines.length, 5001); i++) {
    const cells = parseDelimitedLine(lines[i], delimiter)
    const row: Row = {}
    headers.forEach((h, idx) => {
      const raw = cells[idx] ?? ''
      const num = Number(raw)
      row[h] = raw !== '' && !Number.isNaN(num) ? num : raw
    })
    rows.push(row)
  }
  return { headers, rows }
}

const SAMPLE_CSV = `Model,Latency_ms,Throughput_tps,Context_k,Category
Qwen 3.5 4B,420,48,128,Local
Qwen 3.5 397B,1150,74,128,Cloud
Claude Sonnet,890,82,200,Cloud
GPT-4o,760,95,128,Cloud
Gemini Flash,510,120,1000,Cloud`

export function DataLabClient() {
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [undoStack, setUndoStack] = useState<Array<{ rows: Row[]; label: string }>>([])
  const [transforms, setTransforms] = useState<string[]>([])
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>([])
  const [filterText, setFilterText] = useState('')
  const [sortCol, setSortCol] = useState('')
  const [chartType, setChartType] = useState<'bar' | 'line' | 'scatter' | 'histogram'>('bar')
  const [xCol, setXCol] = useState('')
  const [yCol, setYCol] = useState('')
  const [question, setQuestion] = useState('')
  const [aiAnswer, setAiAnswer] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')
  const [sqlInput, setSqlInput] = useState('SELECT * FROM dataset LIMIT 10')
  const [sqlResult, setSqlResult] = useState<SqlQueryResult | null>(null)
  const [formulaInput, setFormulaInput] = useState('=AVERAGE(Latency_ms)')
  const [formulaOut, setFormulaOut] = useState<{ result: string; explanation: string; error?: string } | null>(null)

  useEffect(() => {
    fetch('/api/data-lab/sessions', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then((d) => {
        if (Array.isArray(d.sessions)) setSavedSessions(d.sessions)
      })
      .catch(() => {})
  }, [])

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setStatusMessage('')
    setAiAnswer('')
    if (file.size > 5_000_000) {
      setError('File size must be under 5 MB.')
      return
    }
    try {
      let parsed: { headers: string[]; rows: Row[] }
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.ods')) {
        const buf = await file.arrayBuffer()
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)))
        const ext = file.name.endsWith('.ods') ? 'ods' : 'xlsx'
        const res = await fetch('/api/data-lab/parse-xlsx', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ extension: ext, base64: b64 }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Spreadsheet parse failed')
        parsed = parseCsvOrTsv(data.extractedText || '', /\t/.test(data.extractedText || '') ? '\t' : ',')
      } else {
        const text = await file.text()
        if (file.name.endsWith('.json')) {
          const json = JSON.parse(text)
          const rawArr = Array.isArray(json) ? json : Array.isArray(json.data) ? json.data : []
          const arr = rawArr.filter(
            (item: unknown): item is Record<string, unknown> =>
              Boolean(item) && typeof item === 'object' && !Array.isArray(item),
          )
          const keySet = new Set<string>()
          for (const item of arr.slice(0, 50)) {
            for (const k of Object.keys(item)) keySet.add(k)
          }
          const keys = [...keySet]
          const normalizedRows: Row[] = arr.slice(0, 5000).map((item: Record<string, unknown>) => {
            const out: Row = {}
            for (const k of keys) {
              const val = item[k]
              out[k] = typeof val === 'number' || typeof val === 'string' ? val : val == null ? '' : JSON.stringify(val)
            }
            return out
          })
          parsed = { headers: keys, rows: normalizedRows }
        } else if (file.name.endsWith('.tsv')) {
          parsed = parseCsvOrTsv(text, '\t')
        } else {
          parsed = parseCsvOrTsv(text, ',')
        }
      }
      if (!parsed.headers.length || !parsed.rows.length) {
        setError('No rows or columns detected in this file.')
        return
      }
      setFileName(file.name)
      setHeaders(parsed.headers)
      setRows(parsed.rows)
      setUndoStack([])
      setTransforms([])
      setXCol(parsed.headers[0] ?? '')
      const firstNum = parsed.headers.find((h) => typeof parsed.rows[0]?.[h] === 'number')
      setYCol(firstNum ?? parsed.headers[1] ?? parsed.headers[0] ?? '')
    } catch {
      setError('Could not parse file. Upload valid CSV, TSV, or JSON.')
    }
  }

  function loadSampleDataset() {
    setError('')
    setStatusMessage('')
    setAiAnswer('')
    const parsed = parseCsvOrTsv(SAMPLE_CSV, ',')
    setFileName('model-benchmarks-sample.csv')
    setHeaders(parsed.headers)
    setRows(parsed.rows)
    setUndoStack([])
    setTransforms([])
    setXCol(parsed.headers[0] ?? '')
    setYCol(parsed.headers[1] ?? '')
  }

  function applyTransform(label: string, fn: (current: Row[]) => Row[]) {
    const next = fn(rows)
    setUndoStack((prev) => [...prev.slice(-9), { rows, label }])
    setRows(next)
    setTransforms((prev) => [...prev, label])
    setStatusMessage(`Applied "${label}" (${rows.length} → ${next.length} rows).`)
  }

  function undoTransform() {
    const last = undoStack.at(-1)
    if (!last) return
    setRows(last.rows)
    setUndoStack((prev) => prev.slice(0, -1))
    setTransforms((prev) => prev.slice(0, -1))
    setStatusMessage(`Undid "${last.label}".`)
  }

  async function saveSession() {
    if (!rows.length || saving) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/data-lab/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fileName: fileName || 'dataset.csv',
          headers: headers.slice(0, 50),
          rows: rows.slice(0, 500),
          transforms: transforms.slice(-20),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save session.')
      setSavedSessions(data.sessions ?? [])
      setStatusMessage(
        rows.length > 500
          ? 'Session saved (first 500 rows persisted in snapshot).'
          : 'Session saved cleanly.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSaving(false)
    }
  }

  function reopenSession(session: SavedSession) {
    setError('')
    setAiAnswer('')
    setFileName(session.fileName)
    setHeaders(session.headers)
    setRows(session.rows)
    setTransforms(session.transforms ?? [])
    setUndoStack([])
    setXCol(session.headers[0] ?? '')
    const firstNum = session.headers.find((h) => typeof session.rows[0]?.[h] === 'number')
    setYCol(firstNum ?? session.headers[1] ?? session.headers[0] ?? '')
    setStatusMessage(`Reopened "${session.fileName}".`)
  }

  async function deleteSession(id: string) {
    const res = await fetch(`/api/data-lab/sessions?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      const data = await res.json()
      setSavedSessions(data.sessions ?? [])
    }
  }

  const columnStats = useMemo(() => {
    return headers.map((col) => {
      let missing = 0
      const nums: number[] = []
      for (const r of rows) {
        const v = r[col]
        if (v === '' || v === undefined || v === null) missing++
        else if (typeof v === 'number' && Number.isFinite(v)) nums.push(v)
      }
      const isNum = nums.length > (rows.length - missing) * 0.5 && nums.length > 0
      const min = isNum ? Math.min(...nums) : undefined
      const max = isNum ? Math.max(...nums) : undefined
      const avg = isNum ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : undefined
      return { name: col, type: isNum ? 'number' : 'string', missing, min, max, avg }
    })
  }, [headers, rows])

  const dataQuality = useMemo(() => {
    const seen = new Set<string>()
    let duplicateCount = 0
    for (const r of rows) {
      const key = JSON.stringify(r)
      if (seen.has(key)) duplicateCount++
      else seen.add(key)
    }
    const missingTotal = columnStats.reduce((sum, c) => sum + c.missing, 0)
    let outlierCount = 0
    for (const c of columnStats) {
      if (c.type !== 'number') continue
      const vals = rows
        .map((r) => r[c.name])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
        .sort((a, b) => a - b)
      if (vals.length < 4) continue
      const q1 = vals[Math.floor(vals.length * 0.25)]
      const q3 = vals[Math.floor(vals.length * 0.75)]
      const iqr = q3 - q1
      if (iqr > 0) {
        const low = q1 - 1.5 * iqr
        const high = q3 + 1.5 * iqr
        outlierCount += vals.filter((v) => v < low || v > high).length
      }
    }
    return { duplicateCount, missingTotal, outlierCount }
  }, [rows, columnStats])

  const filteredRows = useMemo(() => {
    let list = rows
    if (filterText.trim()) {
      const q = filterText.toLowerCase()
      list = list.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(q)))
    }
    if (sortCol) {
      list = [...list].sort((a, b) =>
        String(a[sortCol] ?? '').localeCompare(String(b[sortCol] ?? ''), undefined, { numeric: true }),
      )
    }
    return list
  }, [rows, filterText, sortCol])

  const chartData = useMemo(() => {
    if (!xCol || !yCol) return []
    return filteredRows.slice(0, 12).map((r) => ({
      label: String(r[xCol] ?? '').slice(0, 14),
      xNum: Number(r[xCol]) || 0,
      value: Number(r[yCol]) || 0,
    }))
  }, [filteredRows, xCol, yCol])

  const histogramBins = useMemo(() => {
    const vals = filteredRows.map((r) => Number(r[yCol])).filter((v) => Number.isFinite(v))
    if (!vals.length) return []
    const min = Math.min(...vals)
    const max = Math.max(...vals)
    const binCount = Math.min(6, Math.max(2, vals.length))
    const span = Math.max(1e-6, max - min)
    const bins = Array.from({ length: binCount }, (_, idx) => ({
      label: `${Math.round(min + (span * idx) / binCount)}`,
      count: 0,
    }))
    for (const v of vals) {
      const b = Math.min(binCount - 1, Math.floor(((v - min) / span) * binCount))
      bins[b].count++
    }
    return bins
  }, [filteredRows, yCol])

  const maxChartVal = Math.max(1, ...chartData.map((d) => Math.abs(d.value)))
  const maxBinCount = Math.max(1, ...histogramBins.map((b) => b.count))

  async function askAi(e: FormEvent) {
    e.preventDefault()
    if (!question.trim() || !rows.length || analyzing) return
    setAnalyzing(true)
    setError('')
    try {
      const res = await fetch('/api/data-lab/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          fileName,
          rowCount: rows.length,
          columns: columnStats.slice(0, 50),
          sampleRows: filteredRows.slice(0, 10),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Analysis failed.')
      setAiAnswer(data.answer)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(filteredRows, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileName || 'datalab'}-export.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function exportCsv() {
    const headerLine = headers.map((h) => escapeCsvCell(h)).join(',')
    const lines = filteredRows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(','))
    const blob = new Blob([[headerLine, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileName || 'datalab'}-safe-export.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function exportStoryMarkdown() {
    const md = `# Data Story: ${fileName || 'Dataset'}\n\n- Rows: ${rows.length} (Filtered: ${filteredRows.length})\n- Columns: ${headers.join(', ')}\n- Transforms Applied: ${transforms.length ? transforms.join(', ') : 'None'}\n\n## AI Analyst Findings\n${aiAnswer || 'Run Ask AI Analyst to include generated findings.'}\n`
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileName || 'data-story'}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--ds-bg)] text-[var(--ds-text)]">
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)] ring-1 ring-inset ring-[var(--omni-section-accent)]/25">
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </span>
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--omni-text)]">Data Lab</h1>
            {rows.length > 0 && (
              <span className="rounded-full bg-[var(--omni-section-accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--omni-section-accent)]">
                {rows.length} rows
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={loadSampleDataset} className="omni-btn-secondary h-8 px-2.5 sm:px-3 text-xs">
            <span className="hidden sm:inline">Load Sample</span>
            <span className="sm:hidden">Sample</span>
          </button>
          <label className="omni-gradient-btn h-8 cursor-pointer rounded-xl px-3 text-xs">
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload Dataset</span>
            <span className="sm:hidden">Upload</span>
            <input type="file" accept=".csv,.tsv,.json,.xlsx,.ods" onChange={handleFile} className="hidden" />
          </label>
          {rows.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void saveSession()}
                disabled={saving}
                className="omni-btn-secondary h-8 px-2.5 sm:px-3 text-xs"
              >
                <Save className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{saving ? 'Saving…' : 'Save'}</span>
              </button>
              <button type="button" onClick={exportCsv} className="omni-btn-secondary hidden h-8 px-3 text-xs sm:inline-flex">
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button type="button" onClick={exportJson} className="omni-btn-secondary hidden h-8 px-3 text-xs md:inline-flex">
                <Download className="h-3.5 w-3.5" />
                JSON
              </button>
              <button type="button" onClick={exportStoryMarkdown} className="omni-btn-secondary hidden h-8 px-3 text-xs lg:inline-flex">
                <Download className="h-3.5 w-3.5" />
                Story .md
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div
          data-motion-id="MOTION-000242"
          className="relative flex h-24 items-center overflow-hidden rounded-xl border border-[var(--ds-line)] bg-[var(--ds-panel)] px-2"
        >
          <div data-motion-id="MOTION-000399" className="pointer-events-none absolute inset-0 opacity-65">
            <ProceduralMotionSurface recipe="magnetic-fieldlines" intensity={0.75} className="h-full w-full" />
          </div>
          <div data-motion-id="MOTION-000400" className="relative z-10 w-full">
            <Suspense fallback={null}>
              <LazyDataFlowParticles
                sourceLabel={fileName || 'Structured Input'}
                targetLabel={rows.length > 0 ? `${rows.length.toLocaleString()} Rows · SQL Ready` : 'Analytics & SQL'}
                className="w-full border-0 bg-transparent"
              />
            </Suspense>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
            {error}
          </p>
        )}
        {statusMessage && !error && (
          <p
            role="status"
            className="rounded-xl border border-[var(--omni-section-accent)]/30 bg-[var(--omni-section-accent-soft)] px-4 py-2.5 text-xs font-medium text-[var(--omni-text)]"
          >
            {statusMessage}
          </p>
        )}

        {savedSessions.length > 0 && (
          <section className="omni-tinted-card space-y-2.5 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
              Saved Sessions ({savedSessions.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {savedSessions.map((s) => (
                <div
                  key={s.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] px-2.5 py-1.5 text-xs transition-colors hover:border-[var(--omni-section-accent)]/50"
                >
                  <button
                    type="button"
                    onClick={() => reopenSession(s)}
                    className="font-medium text-[var(--omni-text)] hover:text-[var(--omni-section-accent)]"
                  >
                    {s.fileName} ({s.rows.length} rows)
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSession(s.id)}
                    aria-label={`Delete ${s.fileName}`}
                    className="text-[var(--omni-text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {!rows.length ? (
          <div className="omni-ambient-panel border-dashed px-6 py-14 text-center">
            <div className="omni-top-hairline" aria-hidden="true" />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--omni-section-accent-soft)] text-[var(--omni-section-accent)]">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-[var(--omni-text)]">Upload a structured dataset</h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-[var(--omni-text-muted)]">
              Clean rows, evaluate Excel formulas, run read-only SQL queries, generate charts, and ask natural-language questions.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {['CSV', 'TSV', 'JSON', 'XLSX', 'ODS'].map((fmt) => (
                <span
                  key={fmt}
                  className="rounded-md border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--omni-text-muted)]"
                >
                  {fmt}
                </span>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <label className="omni-gradient-btn h-9 cursor-pointer rounded-xl px-4 text-xs">
                <Upload className="h-3.5 w-3.5" />
                Upload File
                <input type="file" accept=".csv,.tsv,.json,.xlsx,.ods" onChange={handleFile} className="hidden" />
              </label>
              <button type="button" onClick={loadSampleDataset} className="omni-btn-secondary h-9 px-4 text-xs">
                Try Sample Dataset
              </button>
            </div>
            <Suspense fallback={null}>
              <InteractiveVoxelField className="mx-auto mt-6 max-w-md min-h-[150px]" gridSize={6} />
            </Suspense>
          </div>
        ) : (
          <>
            {/* Dataset KPI Strip */}
            <div data-motion-id="MOTION-000186" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div
                style={isStaticMotion ? undefined : { animationDelay: '0ms' }}
                className={`omni-tinted-card relative overflow-hidden p-4 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
              >
                <div className="omni-top-hairline" aria-hidden="true" />
                <p className="text-[11px] font-medium text-[var(--omni-text-muted)]">Active Dataset</p>
                <p className="mt-1 truncate text-sm font-semibold text-[var(--omni-text)]">{fileName}</p>
              </div>
              <div
                style={isStaticMotion ? undefined : { animationDelay: '40ms' }}
                className={`omni-tinted-card p-4 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
              >
                <p className="text-[11px] font-medium text-[var(--omni-text-muted)]">Rows (Filtered / Total)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[var(--omni-section-accent)]">
                  <AnimatedNumber value={filteredRows.length} /> / <AnimatedNumber value={rows.length} />
                </p>
              </div>
              <div
                style={isStaticMotion ? undefined : { animationDelay: '80ms' }}
                className={`omni-tinted-card p-4 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
              >
                <p className="text-[11px] font-medium text-[var(--omni-text-muted)]">Detected Columns</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[var(--omni-text)]">
                  <AnimatedNumber value={headers.length} />
                </p>
              </div>
              <div
                style={isStaticMotion ? undefined : { animationDelay: '120ms' }}
                className={`omni-tinted-card p-4 ${isStaticMotion ? '' : 'omni-card-stagger'}`}
              >
                <p className="text-[11px] font-medium text-[var(--omni-text-muted)]">Data Quality</p>
                <p className="mt-1 text-xs font-medium text-[var(--omni-text)]">
                  {dataQuality.missingTotal} missing · {dataQuality.duplicateCount} dup · {dataQuality.outlierCount} outliers
                </p>
              </div>
            </div>

            {/* Transform Bar */}
            <section
              data-motion-id="MOTION-000188"
              className="omni-tinted-card flex flex-wrap items-center justify-between gap-2.5 p-3.5"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                  Transforms
                </span>
                <button
                  type="button"
                  onClick={() =>
                    applyTransform('Deduplicate rows', (cur) => [
                      ...new Map(cur.map((r) => [JSON.stringify(r), r])).values(),
                    ])
                  }
                  className={`omni-btn-secondary h-8 px-2.5 text-xs ${
                    isStaticMotion
                      ? ''
                      : 'transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.96]'
                  }`}
                >
                  Deduplicate
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyTransform('Drop incomplete rows', (cur) =>
                      cur.filter((r) => headers.every((h) => r[h] !== '' && r[h] != null)),
                    )
                  }
                  className={`omni-btn-secondary h-8 px-2.5 text-xs ${
                    isStaticMotion
                      ? ''
                      : 'transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.96]'
                  }`}
                >
                  Drop Missing
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyTransform('Trim whitespace', (cur) =>
                      cur.map((r) => {
                        const copy: Row = {}
                        for (const h of headers) copy[h] = typeof r[h] === 'string' ? (r[h] as string).trim() : r[h]
                        return copy
                      }),
                    )
                  }
                  className={`omni-btn-secondary h-8 px-2.5 text-xs ${
                    isStaticMotion
                      ? ''
                      : 'transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.96]'
                  }`}
                >
                  Trim Text
                </button>
              </div>
              {undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={undoTransform}
                  className={`omni-btn-secondary h-8 px-2.5 text-xs ${
                    isStaticMotion
                      ? ''
                      : 'transition-transform duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.96]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo ({undoStack.length})
                </button>
              )}
            </section>

            {/* Chart + AI Analyst */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="omni-ambient-panel min-w-0 space-y-4 p-5">
                <div className="omni-top-hairline" aria-hidden="true" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
                    <BarChart3 className="h-4 w-4 text-[var(--omni-section-accent)]" />
                    <span>Chart Workspace</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <select
                      value={xCol}
                      onChange={(e) => setXCol(e.target.value)}
                      className="omni-recessed-input rounded-lg px-2 py-1 text-xs"
                    >
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          X: {h}
                        </option>
                      ))}
                    </select>
                    <select
                      value={yCol}
                      onChange={(e) => setYCol(e.target.value)}
                      className="omni-recessed-input rounded-lg px-2 py-1 text-xs"
                    >
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          Y: {h}
                        </option>
                      ))}
                    </select>
                    <AnimatedSegmentedControl
                      ariaLabel="Chart type"
                      value={chartType}
                      onChange={(v) => setChartType(v)}
                      options={[
                        { id: 'bar', label: 'Bar' },
                        { id: 'line', label: 'Line' },
                        { id: 'scatter', label: 'Scatter' },
                        { id: 'histogram', label: 'Hist' },
                      ]}
                    />
                  </div>
                </div>

                <div
                  key={`chart-view-${chartType}`}
                  data-motion-id="MOTION-000187"
                  className={isStaticMotion ? undefined : 'omni-tab-enter'}
                >
                {chartType === 'bar' && (
                  <AnimatedChartMorph
                    ariaLabel="Data Lab bar chart"
                    points={chartData.map((d) => ({
                      label: String(d.label).slice(0, 10),
                      value: Math.abs(d.value),
                    }))}
                  />
                )}

                {chartType === 'line' && (
                  <div className="h-48 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-4">
                    <svg viewBox="0 0 400 150" className="h-full w-full overflow-visible" role="img" aria-label="Line chart">
                      {chartData.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          className="text-[var(--omni-section-accent)]"
                          points={chartData
                            .map(
                              (d, i) =>
                                `${(i / Math.max(1, chartData.length - 1)) * 380 + 10},${
                                  130 - Math.round((Math.abs(d.value) / maxChartVal) * 110)
                                }`,
                            )
                            .join(' ')}
                        />
                      )}
                      {chartData.map((d, i) => {
                        const x = chartData.length > 1 ? (i / (chartData.length - 1)) * 380 + 10 : 200
                        const y = 130 - Math.round((Math.abs(d.value) / maxChartVal) * 110)
                        return (
                          <g key={i}>
                            <circle cx={x} cy={y} r="4" className="fill-[var(--omni-section-accent)]">
                              <title>{`${d.label}: ${d.value}`}</title>
                            </circle>
                            <text x={x} y="146" textAnchor="middle" className="fill-[var(--omni-text-muted)] text-[9px]">
                              {d.label.slice(0, 8)}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                )}

                {chartType === 'scatter' && (
                  <div className="h-48 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-4">
                    <svg viewBox="0 0 400 150" className="h-full w-full overflow-visible" role="img" aria-label="Scatter chart">
                      {chartData.map((d, i) => {
                        const maxX = Math.max(1, ...chartData.map((c) => Math.abs(c.xNum)))
                        const x =
                          maxX > 0 && d.xNum !== 0
                            ? Math.round((Math.abs(d.xNum) / maxX) * 360) + 20
                            : ((i + 0.5) / Math.max(1, chartData.length)) * 380 + 10
                        const y = 130 - Math.round((Math.abs(d.value) / maxChartVal) * 110)
                        return (
                          <circle key={i} cx={x} cy={y} r="5" className="fill-[var(--omni-section-accent)] opacity-85">
                            <title>{`${d.label}: (${d.xNum}, ${d.value})`}</title>
                          </circle>
                        )
                      })}
                    </svg>
                  </div>
                )}

                {chartType === 'histogram' && (
                  <div
                    className="flex h-48 items-end gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-4"
                    role="img"
                    aria-label="Histogram chart"
                  >
                    {histogramBins.map((b, idx) => (
                      <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t bg-[var(--omni-section-accent)]/85 transition-all"
                          style={{ height: `${Math.max(4, Math.round((b.count / maxBinCount) * 130))}px` }}
                          title={`≥ ${b.label}: ${b.count}`}
                        />
                        <span className="text-[10px] text-[var(--omni-text-muted)]">
                          ≥{b.label} ({b.count})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                </div>
              </section>

              <section className="omni-ambient-panel min-w-0 space-y-4 p-5">
                <div className="omni-top-hairline" aria-hidden="true" />
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--omni-text)]">
                  <Sparkles className="h-4 w-4 text-[var(--omni-section-accent)]" />
                  <span>Ask AI Analyst</span>
                </div>
                <form onSubmit={askAi} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="e.g., What are the top trends or anomalies in this dataset?"
                    className="omni-recessed-input min-w-[180px] flex-1 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={analyzing || !question.trim()}
                    className="omni-gradient-btn h-9 rounded-xl px-4 text-xs"
                  >
                    {analyzing ? 'Analyzing…' : 'Ask'}
                  </button>
                </form>
                <InlineAutoEnhance
                  value={question}
                  onApply={setQuestion}
                  workspace="data-lab"
                  context={
                    headers.length > 0
                      ? {
                          domainNotes: `Dataset columns: ${headers.slice(0, 12).join(', ')} (${rows.length} rows)`,
                        }
                      : undefined
                  }
                  disabled={analyzing}
                  compact
                />
                {aiAnswer ? (
                  <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3.5 text-xs leading-relaxed text-[var(--omni-text)]">
                    {aiAnswer}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--omni-border)] px-4 py-8 text-center text-xs text-[var(--omni-text-muted)]">
                    Ask a question about trends, outliers, or correlations across your columns.
                  </div>
                )}
              </section>
            </div>

            {/* Explorer, SQL, Formulas & Table */}
            <section className="omni-ambient-panel min-w-0 space-y-4 p-5">
              <div className="omni-top-hairline" aria-hidden="true" />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="omni-recessed-input flex min-w-[200px] flex-1 max-w-sm items-center gap-2 rounded-xl px-3 py-1.5">
                  <Search className="h-3.5 w-3.5 text-[var(--omni-text-muted)]" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter rows…"
                    className="w-full bg-transparent text-xs outline-none"
                  />
                </div>
                <select
                  value={sortCol}
                  onChange={(e) => setSortCol(e.target.value)}
                  className="omni-recessed-input rounded-xl px-3 py-1.5 text-xs"
                >
                  <option value="">Sort by…</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              {headers.length > 0 && rows.length > 0 && (
                <div className="grid gap-3 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-canvas)] p-3.5 text-xs md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--omni-text)]">Read-Only Dataset SQL</div>
                    <div className="flex gap-1.5">
                      <input
                        value={sqlInput}
                        onChange={(e) => setSqlInput(e.target.value)}
                        className="omni-recessed-input h-8 flex-1 rounded-lg px-2.5 font-mono text-[11px]"
                        aria-label="Dataset SQL query"
                      />
                      <button
                        type="button"
                        onClick={() => setSqlResult(runReadOnlyDatasetSql(headers, rows, sqlInput))}
                        className="omni-btn-secondary h-8 shrink-0 px-2.5 text-[11px]"
                      >
                        Run SQL
                      </button>
                    </div>
                    {sqlResult?.error && <p className="text-[11px] text-rose-500">{sqlResult.error}</p>}
                    {sqlResult && !sqlResult.error && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Matched {sqlResult.rows.length} rows across {sqlResult.headers.length} columns.
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-[var(--omni-text)]">Excel Formula Evaluator</div>
                    <div className="flex gap-1.5">
                      <input
                        value={formulaInput}
                        onChange={(e) => setFormulaInput(e.target.value)}
                        className="omni-recessed-input h-8 flex-1 rounded-lg px-2.5 font-mono text-[11px]"
                        aria-label="Excel formula"
                      />
                      <button
                        type="button"
                        onClick={() => setFormulaOut(evaluateExcelFormula(rows, formulaInput))}
                        className="omni-btn-secondary h-8 shrink-0 px-2.5 text-[11px]"
                      >
                        Evaluate
                      </button>
                    </div>
                    {formulaOut?.error && <p className="text-[11px] text-rose-500">{formulaOut.error}</p>}
                    {formulaOut && !formulaOut.error && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Result: <strong>{formulaOut.result}</strong> — {formulaOut.explanation}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {headers.length > 0 && rows.length > 0 && (
                <div className="grid gap-2 text-[11px] sm:grid-cols-3" aria-label="Advanced Data Profiler">
                  {headers.slice(0, 3).map((col) => {
                    const vals = rows.map((r) => r[col])
                    const nums = vals.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v))
                    const missing = vals.filter((v) => v === '' || v === null || v === undefined).length
                    const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : null
                    return (
                      <div key={col} className="rounded-lg border border-[var(--omni-border)] bg-[var(--omni-canvas)] px-3 py-2">
                        <div className="font-semibold text-[var(--omni-text)]">{col}</div>
                        <div className="font-mono text-[var(--omni-text-muted)]">
                          {nums.length
                            ? `min ${Math.min(...nums)} · max ${Math.max(...nums)} · mean ${avg}`
                            : `${new Set(vals.map(String)).size} distinct values`}{' '}
                          · {missing} empty
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-[var(--omni-border)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--omni-surface-2)]/60">
                    <tr className="border-b border-[var(--omni-border)] text-[var(--omni-text-muted)]">
                      {headers.map((h) => (
                        <th key={h} className="px-3 py-2.5 font-medium whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.slice(0, 25).map((r, i) => (
                      <tr key={i} className="border-b border-[var(--omni-border)]/50 last:border-b-0">
                        {headers.map((h) => (
                          <td key={h} className="px-3 py-2 text-[var(--omni-text)] whitespace-nowrap">
                            {String(r[h] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
