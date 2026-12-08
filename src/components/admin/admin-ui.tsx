'use client'

import React from 'react'

export function AdminPageHeader({
  eyebrow: _eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  void _eyebrow
  return (
    <div
      data-motion-id="MOTION-000311"
      className="omni-section-settle flex flex-col gap-3 border-b border-[var(--ds-line)] pb-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ds-text)] sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[var(--ds-text-2)]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export type BadgeTone = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'neutral'

const TONE_CLASSES: Record<BadgeTone, string> = {
  default: 'border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]',
  primary: 'border-[var(--ds-info)]/30 bg-[var(--ds-info-soft)] text-[var(--ds-info)]',
  success: 'border-[var(--ds-success)]/30 bg-[var(--ds-success-soft)] text-[var(--ds-success)]',
  warning: 'border-[var(--ds-warning)]/30 bg-[var(--ds-warning-soft)] text-[var(--ds-warning)]',
  danger: 'border-[var(--ds-danger)]/30 bg-[var(--ds-danger-soft)] text-[var(--ds-danger)]',
  neutral: 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)]',
}

export function StatusBadge({
  children,
  tone = 'default',
  dot = false,
}: {
  children: React.ReactNode
  tone?: BadgeTone
  dot?: boolean
}) {
  const dotColor =
    tone === 'success'
      ? 'bg-[var(--ds-success)]'
      : tone === 'warning'
        ? 'bg-[var(--ds-warning)]'
        : tone === 'danger'
          ? 'bg-[var(--ds-danger)]'
          : tone === 'primary'
            ? 'bg-[var(--ds-info)]'
            : 'bg-[var(--ds-text-3)]'

  return (
    <span
      data-motion-id="MOTION-000316"
      className={`omni-scale-in inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${TONE_CLASSES[tone]}`}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />}
      {children}
    </span>
  )
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  tone = 'neutral',
  trend,
}: {
  label: string
  value: string | number
  sublabel?: string
  icon?: React.ReactNode
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral'
  trend?: { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
}) {
  const iconTone =
    tone === 'success'
      ? 'text-[var(--ds-success)]'
      : tone === 'warning'
        ? 'text-[var(--ds-warning)]'
        : tone === 'danger'
          ? 'text-[var(--ds-danger)]'
          : 'text-[var(--ds-text-3)]'

  return (
    <div
      data-motion-id="MOTION-000313"
      className="omni-card-stagger ds-panel p-4 transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ds-line-strong)] hover:shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-[var(--ds-text-2)]">{label}</p>
        {icon && <span className={`shrink-0 ${iconTone}`} aria-hidden="true">{icon}</span>}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[var(--ds-text)]">
          {value}
        </p>
        {trend && <StatusBadge tone={trend.tone}>{trend.label}</StatusBadge>}
      </div>
      {sublabel && (
        <p className="mt-1.5 truncate text-xs text-[var(--ds-text-3)]">{sublabel}</p>
      )}
    </div>
  )
}

export function AdminPanelCard({
  title,
  description,
  actions,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
  noPadding?: boolean
}) {
  return (
    <section
      data-motion-id="MOTION-000312"
      className={`ds-panel overflow-hidden transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--ds-line-strong)] hover:shadow-sm ${className}`}
    >
      {(title || description || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ds-line)] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-[var(--ds-text)]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--ds-text-2)]">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4 sm:p-5'}>{children}</div>
    </section>
  )
}

export function AdminEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)]/40 px-5 py-8 text-center">
      {icon && (
        <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-md border border-[var(--ds-line)] bg-[var(--ds-panel)] text-[var(--ds-text-3)]">
          {icon}
        </div>
      )}
      <p className="text-[13px] font-medium text-[var(--ds-text)]">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--ds-text-2)]">
        {description}
      </p>
      {action && <div className="mt-3.5">{action}</div>}
    </div>
  )
}

export function AdminNoticeBanner({
  tone = 'info',
  message,
  onDismiss,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error'
  message: string
  onDismiss?: () => void
}) {
  if (!message) return null
  const styles =
    tone === 'success'
      ? 'border-[var(--ds-success)]/30 bg-[var(--ds-success-soft)] text-[var(--ds-success)]'
      : tone === 'warning'
        ? 'border-[var(--ds-warning)]/30 bg-[var(--ds-warning-soft)] text-[var(--ds-warning)]'
        : tone === 'error'
          ? 'border-[var(--ds-danger)]/30 bg-[var(--ds-danger-soft)] text-[var(--ds-danger)]'
          : 'border-[var(--ds-info)]/30 bg-[var(--ds-info-soft)] text-[var(--ds-info)]'

  return (
    <div
      role="status"
      data-motion-id="MOTION-000315"
      className={`omni-tab-enter flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[13px] ${styles}`}
    >
      <span className="font-medium">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer text-xs font-medium underline underline-offset-2 opacity-80 hover:opacity-100"
        >
          Dismiss
        </button>
      )}
    </div>
  )
}

export type AdminTableHeader = {
  label: React.ReactNode
  align?: 'left' | 'right' | 'center'
  className?: string
}

export function AdminTable({
  headers,
  toolbar,
  footer,
  loading = false,
  isEmpty = false,
  emptyState,
  children,
}: {
  headers: AdminTableHeader[]
  toolbar?: React.ReactNode
  footer?: React.ReactNode
  loading?: boolean
  isEmpty?: boolean
  emptyState?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div
      data-motion-id="MOTION-000314"
      className="ds-panel overflow-hidden [&_tbody_tr]:transition-colors [&_tbody_tr]:duration-150 [&_tbody_tr:hover]:bg-[var(--ds-panel-2)]/50"
    >
      {toolbar && (
        <div className="border-b border-[var(--ds-line)] px-4 py-3">{toolbar}</div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[var(--ds-line)] bg-[var(--ds-panel-2)]/70 text-[11px] font-medium text-[var(--ds-text-2)]">
              {headers.map((col, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className={`sticky top-0 whitespace-nowrap px-4 py-2.5 font-medium ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  } ${col.className ?? ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ds-line)] bg-[var(--ds-panel)]">
            {loading ? (
              <tr>
                <td colSpan={headers.length} className="px-4 py-8 text-center text-xs text-[var(--ds-text-3)]">
                  Loading records…
                </td>
              </tr>
            ) : isEmpty ? (
              <tr>
                <td colSpan={headers.length} className="p-4">
                  {emptyState ?? (
                    <AdminEmptyState
                      title="No records found"
                      description="Adjust filters or try again once new activity is recorded."
                    />
                  )}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
      {footer && (
        <div className="border-t border-[var(--ds-line)] bg-[var(--ds-panel-2)]/40 px-4 py-2.5">
          {footer}
        </div>
      )}
    </div>
  )
}

export type ChartDatum = {
  label: string
  value: number
  tooltip?: string
}

export function AdminBarChart({
  data,
  color = 'var(--ds-info)',
  emptyLabel = 'No data recorded for this period.',
  height = 160,
  valueFormatter = (v) => v.toLocaleString(),
}: {
  data: ChartDatum[]
  color?: string
  emptyLabel?: string
  height?: number
  valueFormatter?: (value: number) => string
}) {
  const hasNonZero = data.some((d) => d.value > 0)
  if (!data.length || !hasNonZero) {
    return (
      <div
        className="flex items-center justify-center rounded-md border border-dashed border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)]/40 px-4 text-center text-xs text-[var(--ds-text-3)]"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    )
  }

  const maxVal = Math.max(...data.map((d) => d.value), 1)
  const midVal = Math.round(maxVal / 2)
  const yTicks =
    maxVal <= 1
      ? [
          { y: 10, val: maxVal },
          { y: 118, val: 0 },
        ]
      : [
          { y: 10, val: maxVal },
          { y: 64, val: midVal },
          { y: 118, val: 0 },
        ]
  const vbWidth = 520
  const vbHeight = 144
  const padLeft = 42
  const padRight = 10
  const padTop = 10
  const padBottom = 26
  const plotW = vbWidth - padLeft - padRight
  const plotH = vbHeight - padTop - padBottom
  const labelPerBar = data.length <= 6
  const slotW = labelPerBar ? plotW / data.length : 0
  const gap = data.length > 20 ? 3 : 6
  const barW = labelPerBar
    ? Math.max(16, Math.min(48, slotW * 0.45))
    : Math.max(4, Math.min(28, (plotW - gap * (data.length - 1)) / data.length))
  const totalBarsW = labelPerBar ? plotW : barW * data.length + gap * (data.length - 1)
  const startX = padLeft + Math.max(0, (plotW - totalBarsW) / 2)

  const formatShortLabel = (lbl: string, maxLen = 12) =>
    /^\d{4}-\d{2}-\d{2}$/.test(lbl) ? lbl.slice(5) : lbl.length > maxLen ? `${lbl.slice(0, maxLen - 1)}…` : lbl

  const midIdx = Math.floor((data.length - 1) / 2)

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${vbWidth} ${vbHeight}`}
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label="Bar chart"
      >
        {/* Horizontal gridlines + Y-axis labels */}
        {yTicks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={padLeft}
              x2={vbWidth - padRight}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--ds-line)"
              strokeDasharray={tick.val === 0 ? undefined : '2 3'}
            />
            <text
              x={padLeft - 6}
              y={tick.y + 3}
              textAnchor="end"
              fill="var(--ds-text-3)"
              fontSize="10"
              className="tabular-nums"
            >
              {valueFormatter(tick.val)}
            </text>
          </g>
        ))}

        {/* Bars */}
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(3, (d.value / maxVal) * plotH) : 1
          const x = labelPerBar
            ? padLeft + i * slotW + (slotW - barW) / 2
            : startX + i * (barW + gap)
          const y = padTop + plotH - h
          return (
            <g key={`${d.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={2}
                fill={d.value > 0 ? color : 'var(--ds-panel-3)'}
                fillOpacity={d.value > 0 ? 0.9 : 0.6}
                className="transition-opacity duration-150 hover:opacity-100"
              >
                <title>{d.tooltip ?? `${d.label}: ${valueFormatter(d.value)}`}</title>
              </rect>
              {labelPerBar && (
                <text
                  x={x + barW / 2}
                  y={vbHeight - 6}
                  textAnchor="middle"
                  fill="var(--ds-text-3)"
                  fontSize="10"
                >
                  {formatShortLabel(d.label, 14)}
                </text>
              )}
            </g>
          )
        })}

        {/* X-axis labels for dense series */}
        {!labelPerBar && (
          <>
            <text x={startX} y={vbHeight - 6} textAnchor="start" fill="var(--ds-text-3)" fontSize="10">
              {formatShortLabel(data[0]?.label ?? '')}
            </text>
            {data.length > 2 && (
              <text
                x={startX + totalBarsW / 2}
                y={vbHeight - 6}
                textAnchor="middle"
                fill="var(--ds-text-3)"
                fontSize="10"
              >
                {formatShortLabel(data[midIdx]?.label ?? '')}
              </text>
            )}
            {data.length > 1 && (
              <text
                x={startX + totalBarsW}
                y={vbHeight - 6}
                textAnchor="end"
                fill="var(--ds-text-3)"
                fontSize="10"
              >
                {formatShortLabel(data[data.length - 1]?.label ?? '')}
              </text>
            )}
          </>
        )}
      </svg>
    </div>
  )
}

export { formatCompactNumber } from '@/lib/format-number'
