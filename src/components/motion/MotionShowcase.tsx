'use client'

import { useEffect, useState } from 'react'
import { Activity, Gauge, Sliders } from 'lucide-react'
import { useMotion } from '@/providers/MotionProvider'
import { EFFECT_LIST, type EffectId, type MotionPreference } from '@/lib/motion'
import {
  BookFlip,
  FlashlightMode,
  FollowText,
  GlassShatter,
  LiquidGlass,
  PhotoTrail,
  PondRipple,
  PourScroll,
  SilkPage,
  SunsetScroll,
} from './index'

const PREF_OPTIONS: ReadonlyArray<{ id: MotionPreference; label: string }> = [
  { id: 'auto', label: 'Automatic' },
  { id: 'full', label: 'Full' },
  { id: 'reduced', label: 'Reduced' },
  { id: 'static', label: 'Static' },
]

export function MotionShowcase() {
  const {
    preference,
    setPreference,
    effectiveQuality,
    capabilities,
    frameMetrics,
    activeEffects,
    setMonitoringEnabled,
  } = useMotion()
  const [selectedId, setSelectedId] = useState<EffectId>('glass-shatter')

  useEffect(() => {
    setMonitoringEnabled(true)
    return () => setMonitoringEnabled(false)
  }, [setMonitoringEnabled])

  const selectedMeta = EFFECT_LIST.find((e) => e.id === selectedId) ?? EFFECT_LIST[0]!

  return (
    <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-panel)] p-5 sm:p-6">
      {/* Header + Quality Preference Controls */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ds-line)] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--ds-accent)]">
            <Sliders className="h-3.5 w-3.5" />
            <span>Shared Cinematic Interaction Engine · 10 Reusable Effects</span>
          </div>
          <h3 className="mt-1 text-lg font-semibold text-[var(--ds-text)]">
            Interactive Effect Registry & Real Frame-Pacing Inspector
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Motion quality preference"
            className="inline-flex rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] p-0.5"
          >
            {PREF_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreference(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  preference === opt.id
                    ? 'bg-[var(--ds-panel)] text-[var(--ds-text)] shadow-sm'
                    : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Real Measured Diagnostics Strip */}
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-2">
          <div className="text-[10px] font-mono uppercase text-[var(--ds-text-3)]">Effective Quality</div>
          <div className="mt-0.5 text-sm font-semibold capitalize text-[var(--ds-text)]">
            {effectiveQuality}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-2">
          <div className="text-[10px] font-mono uppercase text-[var(--ds-text-3)]">Device Tier</div>
          <div className="mt-0.5 text-sm font-semibold capitalize text-[var(--ds-text)]">
            {capabilities.tier}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-2">
          <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-[var(--ds-text-3)]">
            <Gauge className="h-3 w-3" /> Measured FPS
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
            {frameMetrics.sampleCount > 0 ? `${frameMetrics.currentFps} fps` : 'Sampling...'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-2">
          <div className="flex items-center gap-1 text-[10px] font-mono uppercase text-[var(--ds-text-3)]">
            <Activity className="h-3 w-3" /> Avg / P95 Frame
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
            {frameMetrics.sampleCount > 0
              ? `${frameMetrics.avgFrameMs} / ${frameMetrics.p95FrameMs}ms`
              : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--ds-line)] bg-[var(--ds-bg)] px-3 py-2">
          <div className="text-[10px] font-mono uppercase text-[var(--ds-text-3)]">Active / Dropped</div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--ds-text)]">
            {activeEffects} / {frameMetrics.droppedFrames}
          </div>
        </div>
      </div>

      {/* Effect Selector Pills (one active at a time to protect frame budget) */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {EFFECT_LIST.map((effect) => (
          <button
            key={effect.id}
            type="button"
            onClick={() => setSelectedId(effect.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              selectedId === effect.id
                ? 'border-[var(--ds-accent)] bg-[var(--ds-active)] text-[var(--ds-text)]'
                : 'border-[var(--ds-line)] bg-[var(--ds-bg)] text-[var(--ds-text-2)] hover:bg-[var(--ds-hover)] hover:text-[var(--ds-text)]'
            }`}
          >
            <span className="font-mono text-[10px] text-[var(--ds-text-3)]">{effect.number}</span>
            <span>{effect.name}</span>
          </button>
        ))}
      </div>

      {/* Active Effect Stage */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ds-text-2)]">
          <span>
            <strong className="text-[var(--ds-text)]">
              {selectedMeta.number} · {selectedMeta.name}:
            </strong>{' '}
            {selectedMeta.description}
          </span>
          <span className="font-mono text-[11px] text-[var(--ds-text-3)]">
            Surfaces: {selectedMeta.recommendedSurfaces.join(', ')}
          </span>
        </div>

        <div>
          {selectedId === 'glass-shatter' && (
            <GlassShatter
              frontContent={
                <div>
                  <div className="font-mono text-xs text-[var(--ds-accent)]">EFFECT 01 · GLASS SHATTER</div>
                  <h4 className="mt-1 text-base font-semibold text-[var(--ds-text)]">
                    User-Triggered Fracture Transition
                  </h4>
                  <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                    Click below to fracture this glass layer into bounded perspective shards and reveal the underlying panel.
                  </p>
                </div>
              }
              revealedContent={
                <div className="p-6">
                  <div className="font-mono text-xs text-[var(--ds-success)]">DESTINATION REVEALED</div>
                  <h4 className="mt-1 text-base font-semibold text-[var(--ds-text)]">
                    Safe Transition Complete
                  </h4>
                  <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                    The destination remains in the DOM and accessible even if Canvas or motion is disabled.
                  </p>
                </div>
              }
            />
          )}

          {selectedId === 'silk-page' && (
            <SilkPage className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-bg)] p-8">
              <div className="max-w-lg">
                <div className="font-mono text-xs text-[var(--ds-accent)]">EFFECT 02 · SILK PAGE</div>
                <h4 className="mt-1 text-lg font-semibold text-[var(--ds-text)]">
                  Spring-Damper Cloth Surface
                </h4>
                <p className="mt-1.5 text-xs text-[var(--ds-text-2)]">
                  Move your pointer across this surface to deform the silk mesh with natural inertia while foreground typography stays crisp and readable.
                </p>
              </div>
            </SilkPage>
          )}

          {selectedId === 'flashlight-mode' && (
            <FlashlightMode>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="text-xs font-semibold">Same-Origin & RBAC</div>
                  <p className="mt-1 text-[11px] text-zinc-300">
                    All authenticated routes verify session cookies and trusted origins.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="text-xs font-semibold">SSRF-Protected Proxy</div>
                  <p className="mt-1 text-[11px] text-zinc-300">
                    Public-host validation and bounded 12s / 20 MiB media streaming.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <div className="text-xs font-semibold">Credential Guardrails</div>
                  <p className="mt-1 text-[11px] text-zinc-300">
                    Prompt Intelligence blocks auto-expansion on detected API keys or tokens.
                  </p>
                </div>
              </div>
            </FlashlightMode>
          )}

          {selectedId === 'pour-scroll' && (
            <PourScroll>
              <div className="max-w-lg py-6">
                <div className="font-mono text-xs text-[var(--ds-accent)]">EFFECT 04 · POUR SCROLL</div>
                <h4 className="mt-1 text-base font-semibold text-[var(--ds-text)]">
                  Scroll-Synchronized Liquid Narrative
                </h4>
                <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                  Scroll the page naturally — the dual-harmonic liquid surface rises smoothly with zero scroll hijacking.
                </p>
              </div>
            </PourScroll>
          )}

          {selectedId === 'pond-ripple' && (
            <PondRipple className="min-h-[220px]">
              <div className="flex min-h-[220px] flex-col items-center justify-center p-6 text-center">
                <div className="font-mono text-xs text-[var(--ds-accent)]">EFFECT 05 · POND RIPPLE</div>
                <h4 className="mt-1 text-base font-semibold text-[var(--ds-text)]">
                  2D Wave-Equation Water Surface
                </h4>
                <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                  Move or click across the pond to propagate concentric ripples with smooth physical decay.
                </p>
              </div>
            </PondRipple>
          )}

          {selectedId === 'photo-trail' && <PhotoTrail />}

          {selectedId === 'sunset-scroll' && (
            <SunsetScroll>
              <div className="max-w-lg py-8">
                <div className="font-mono text-xs text-amber-200">EFFECT 07 · SUNSET SCROLL</div>
                <h4 className="mt-1 text-base font-semibold text-white">
                  Section-Scoped Atmospheric Narrative
                </h4>
                <p className="mt-1 text-xs text-white/85">
                  Transitions smoothly from daylight to twilight as you scroll without modifying your application theme.
                </p>
              </div>
            </SunsetScroll>
          )}

          {selectedId === 'follow-text' && (
            <div className="rounded-2xl border border-[var(--ds-line)] bg-[var(--ds-bg)] p-8 text-center">
              <div className="mb-2 font-mono text-xs text-[var(--ds-accent)]">EFFECT 08 · FOLLOW TEXT</div>
              <FollowText
                as="h3"
                text="Precision Prompt Intelligence"
                className="text-2xl font-bold tracking-tight text-[var(--ds-text)] sm:text-4xl"
              />
              <p className="mt-3 text-xs text-[var(--ds-text-2)]">
                Hover over the headline characters. Screen readers receive a clean, unbroken heading via sr-only.
              </p>
            </div>
          )}

          {selectedId === 'book-flip' && (
            <BookFlip
              pages={[
                {
                  id: 'p1',
                  label: 'Stage 01 · Question',
                  title: 'Start with a single word or complex query',
                  content:
                    'Universal Prompt Intelligence structures the research objective, defines verifiable scope, and eliminates ambiguity before retrieval begins.',
                },
                {
                  id: 'p2',
                  label: 'Stage 02 · Evidence',
                  title: 'Retrieve & deduplicate multi-connector sources',
                  content:
                    'Parallel connectors gather academic, reference, and web metadata with DOI/author preservation and bounded caching.',
                },
                {
                  id: 'p3',
                  label: 'Stage 03 · Report',
                  title: 'Export cited reports with source integrity checks',
                  content:
                    'Navigate section outlines, inspect linked passages, and export to Markdown, JSON, CSV, DOCX, or print-ready PDF.',
                },
              ]}
            />
          )}

          {selectedId === 'liquid-glass' && (
            <div
              className="relative overflow-hidden rounded-2xl border border-[var(--ds-line)] p-8"
              style={{
                background:
                  'radial-gradient(circle at 20% 30%, rgba(37, 99, 235, 0.28), transparent 45%), radial-gradient(circle at 80% 70%, rgba(124, 58, 237, 0.24), transparent 50%), var(--ds-bg)',
              }}
            >
              <LiquidGlass className="mx-auto max-w-md rounded-xl p-5">
                <div className="font-mono text-xs text-[var(--ds-accent)]">EFFECT 10 · LIQUID GLASS</div>
                <h4 className="mt-1 text-sm font-semibold text-[var(--ds-text)]">
                  Selective Translucent Overlay Surface
                </h4>
                <p className="mt-1 text-xs text-[var(--ds-text-2)]">
                  Used selectively for floating navigation, command palettes, and temporary popovers — with an opaque fallback in Static mode.
                </p>
              </LiquidGlass>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
