'use client'

import { useMemo, useRef, useState } from 'react'
import { Download } from 'lucide-react'

interface ChartDatum {
  label: string
  value: number
}

interface ChartSpec {
  type?: 'bar' | 'line' | 'pie'
  title?: string
  unit?: string
  data: ChartDatum[]
}

const PALETTE = ['#06b6d4', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#3b82f6']

export function ChatChartCard({ rawJson }: { rawJson: string }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const spec = useMemo<ChartSpec | null>(() => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<ChartSpec>
      if (!Array.isArray(parsed.data) || parsed.data.length === 0) return null
      const cleanData = parsed.data
        .filter((d) => d && typeof d.label === 'string' && typeof d.value === 'number' && Number.isFinite(d.value))
        .slice(0, 24)
      if (!cleanData.length) return null
      return {
        type: parsed.type === 'line' || parsed.type === 'pie' ? parsed.type : 'bar',
        title: typeof parsed.title === 'string' ? parsed.title : 'Data Chart',
        unit: typeof parsed.unit === 'string' ? parsed.unit : '',
        data: cleanData,
      }
    } catch {
      return null
    }
  }, [rawJson])

  if (!spec) {
    return (
      <pre className="my-4 overflow-x-auto rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 font-mono text-xs">
        {rawJson}
      </pre>
    )
  }

  const maxVal = Math.max(1, ...spec.data.map((d) => d.value))
  const totalVal = Math.max(1, spec.data.reduce((s, d) => s + Math.max(0, d.value), 0))

  function exportSvg() {
    if (!svgRef.current) return
    const serialized = new XMLSerializer().serializeToString(svgRef.current)
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'omni-chart.svg'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div
      data-motion-id="MOTION-000271"
      className="omni-card-stagger my-4 overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] shadow-xs transition-[box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--omni-border-strong)] hover:shadow-md"
    >
      <div className="flex items-center justify-between border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-2 text-xs">
        <span className="font-semibold text-[var(--omni-text)]">{spec.title}</span>
        <div className="flex items-center gap-2">
          {hoveredIdx !== null && spec.data[hoveredIdx] && (
            <span className="omni-tab-enter rounded bg-[var(--omni-accent-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--omni-accent)]">
              {spec.data[hoveredIdx].label}: {spec.data[hoveredIdx].value}{spec.unit ? ` ${spec.unit}` : ''}
            </span>
          )}
          <button
            type="button"
            onClick={exportSvg}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[var(--omni-surface)] active:scale-[0.96]"
          >
            <Download className="h-3 w-3" /> SVG
          </button>
        </div>
      </div>

      <div data-motion-id="MOTION-000272" className="bg-[var(--omni-surface-2)] p-4">
        {spec.type === 'pie' ? (
          <div className="flex flex-wrap items-center justify-center gap-6">
            <svg ref={svgRef} viewBox="0 0 220 220" className="h-48 w-48">
              {(() => {
                let acc = 0
                return spec.data.map((d, i) => {
                  const frac = Math.max(0, d.value) / totalVal
                  const startAngle = acc * 2 * Math.PI - Math.PI / 2
                  acc += frac
                  const endAngle = acc * 2 * Math.PI - Math.PI / 2
                  const large = frac > 0.5 ? 1 : 0
                  const x1 = 110 + 90 * Math.cos(startAngle)
                  const y1 = 110 + 90 * Math.sin(startAngle)
                  const x2 = 110 + 90 * Math.cos(endAngle)
                  const y2 = 110 + 90 * Math.sin(endAngle)
                  const path = `M 110 110 L ${x1} ${y1} A 90 90 0 ${large} 1 ${x2} ${y2} Z`
                  return (
                    <path
                      key={d.label}
                      d={path}
                      fill={PALETTE[i % PALETTE.length]}
                      opacity={hoveredIdx === null || hoveredIdx === i ? 0.92 : 0.45}
                      className="cursor-pointer transition-[opacity,transform,filter] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        transformOrigin: '110px 110px',
                        transform: hoveredIdx === i ? 'scale(1.04)' : 'scale(1)',
                      }}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  )
                })
              })()}
            </svg>
            <div className="space-y-1.5 text-xs">
              {spec.data.map((d, i) => (
                <div
                  key={d.label}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    hoveredIdx === i ? 'translate-x-1 bg-[var(--omni-surface)] shadow-xs' : 'hover:bg-[var(--omni-surface)]/60'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
                  <span className="text-[var(--omni-text)]">{d.label}</span>
                  <span className="font-mono text-[var(--omni-text-muted)]">{d.value}{spec.unit}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <svg ref={svgRef} viewBox="0 0 560 220" className="w-full max-h-60">
            <line x1="40" y1="180" x2="540" y2="180" stroke="var(--omni-border-strong)" strokeWidth="1" />
            <line x1="40" y1="20" x2="40" y2="180" stroke="var(--omni-border-strong)" strokeWidth="1" />
            {spec.type === 'line' && (
              <polyline
                fill="none"
                stroke="#06b6d4"
                strokeWidth="2.5"
                points={spec.data
                  .map((d, i) => {
                    const x = 60 + (i * 460) / Math.max(1, spec.data.length - 1)
                    const y = 175 - (Math.max(0, d.value) / maxVal) * 145
                    return `${x},${y}`
                  })
                  .join(' ')}
              />
            )}
            {spec.data.map((d, i) => {
              const slotW = 480 / spec.data.length
              const barW = Math.min(48, slotW * 0.62)
              const xCenter = spec.type === 'line'
                ? 60 + (i * 460) / Math.max(1, spec.data.length - 1)
                : 50 + i * slotW + slotW / 2
              const barH = (Math.max(0, d.value) / maxVal) * 145
              const y = 180 - barH
              const color = PALETTE[i % PALETTE.length]
              return (
                <g
                  key={d.label}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  {spec.type === 'bar' ? (
                    <rect
                      x={xCenter - barW / 2}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="4"
                      fill={color}
                      opacity={hoveredIdx === i ? 1 : 0.85}
                      className="transition-[opacity,transform,filter] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        transformOrigin: `${xCenter}px 180px`,
                        transform: hoveredIdx === i ? 'scaleY(1.03)' : 'scaleY(1)',
                      }}
                    />
                  ) : (
                    <circle
                      cx={xCenter}
                      cy={y}
                      r={hoveredIdx === i ? 7 : 5}
                      fill={color}
                      className="transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    />
                  )}
                  <text x={xCenter} y={Math.max(14, y - 6)} textAnchor="middle" fill="var(--omni-text)" fontSize="11" fontFamily="monospace">
                    {d.value}
                  </text>
                  <text x={xCenter} y="198" textAnchor="middle" fill="var(--omni-text-muted)" fontSize="11">
                    {d.label.slice(0, 12)}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
      </div>
    </div>
  )
}
