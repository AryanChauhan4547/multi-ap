'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { AnimatedSegmentedControl } from '@/components/motion/controls/AnimatedSegmentedControl'
import { CinematicSectionTransition } from '@/components/motion/CinematicSectionTransition'
import { ProceduralMotionSurface } from '@/components/motion/ProceduralMotionSurface'
import { useMotion } from '@/providers/MotionProvider'

interface PlanItem {
  id: string
  key: string
  name: string
  description?: string | null
  currency: string
  monthlyPriceMinor: number | null
  yearlyPriceMinor: number | null
  trialDays?: number
  monthlyTokenAllowance: string
  featureEntitlements: { features?: string[]; modelIds?: string[] } | null
}

function buildDynamicTierBullets(plan: PlanItem, models: ModelItem[]): { bullets: string[]; chatCount: number; imgCount: number } {
  const allowedIds = new Set(plan.featureEntitlements?.modelIds ?? [])
  const scopedModels =
    plan.key === 'ultra' && allowedIds.size === 0
      ? models
      : models.filter((m) => allowedIds.has(`${m.providerKey}:${m.providerModelId}`))
  const chatCount = scopedModels.filter((m) => !m.isImage).length
  const imgCount = scopedModels.filter((m) => m.isImage).length
  const providerCount = new Set(scopedModels.map((m) => m.providerName)).size
  const tokenStr = Number(plan.monthlyTokenAllowance || 0).toLocaleString('en-IN')

  if (plan.key === 'free') {
    return {
      chatCount,
      imgCount,
      bullets: [
        `${chatCount || allowedIds.size} live-verified chat models (0 broken redirects)`,
        `${tokenStr} monthly tokens with per-model daily quota protection`,
        'Always-Live Web Search & Effort / Reasoning / Speed controls',
        'No Image Studio generation, Compare Models, or 18+ Video access',
      ],
    }
  }
  if (plan.key === 'pro') {
    const firstImgName = scopedModels.find((m) => m.isImage)?.displayName
    return {
      chatCount,
      imgCount,
      bullets: [
        `${chatCount} verified chat models across ${providerCount || 5} live providers`,
        `${imgCount} Image Studio generator${imgCount === 1 && firstImgName ? ` (${firstImgName})` : imgCount === 1 ? '' : 's'} included`,
        'Compare Models (2–4 parallel models), Deep Research, Projects & Workflows',
        `${tokenStr} monthly tokens (10× Free) with priority Effort & Speed tuning`,
      ],
    }
  }
  if (plan.key === 'ultra') {
    return {
      chatCount,
      imgCount,
      bullets: [
        `All ${chatCount} verified Chat models + all ${imgCount} Image Studio engines`,
        'Compare Models Arena (up to 4 models + AI Consensus Verdict)',
        'Agents, Data Lab, Priority Auto-Failover & full 18+ Video Search',
        `${tokenStr} monthly tokens with maximum daily & weekly quota caps`,
      ],
    }
  }
  return {
    chatCount,
    imgCount,
    bullets: plan.featureEntitlements?.features ?? ['Standard workspace access'],
  }
}

function formatPlanAmount(minor: number, currency: string): string {
  const major = minor / 100
  const formatted = Number.isInteger(major)
    ? major.toLocaleString('en-IN')
    : major.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency === 'INR' ? `₹${formatted}` : `${currency} ${formatted}`
}

interface ActiveSubscription {
  id: string
  status: string
  billingInterval: string
  paymentProvider: string
  currentPeriodEndsAt: string | null
  cancelAtPeriodEnd: boolean
  planName: string
  planId: string
}

interface ModelItem {
  id: string
  displayName: string
  providerName: string
  providerKey: string
  providerModelId: string
  contextWindow: number | null
  inputPricePerMTok: string | null
  outputPricePerMTok: string | null
  currency: string
  isImage?: boolean
  isReasoning?: boolean
  requiredTier?: 'Free' | 'Pro' | 'Ultra'
  entitled: boolean
}

interface RazorpayPaymentResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface RazorpayFailureResponse {
  error?: {
    description?: string
    reason?: string
  }
}

interface RazorpayInstance {
  open: () => void
  on: (event: 'payment.failed', handler: (response: RazorpayFailureResponse) => void) => void
}

interface RazorpayOptions {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>
  modal?: {
    ondismiss?: () => void
  }
  theme?: {
    color?: string
  }
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance
  }
}

function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Checkout is only available in the browser.'))
  }
  if (window.Razorpay) return Promise.resolve()

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay checkout script.')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Razorpay checkout script.'))
    document.head.appendChild(script)
  })
}

export function PremiumSubscriptionClient({
  plans,
  models = [],
  currentSubscription,
  razorpayConfigured,
}: {
  plans: PlanItem[]
  models?: ModelItem[]
  currentSubscription: ActiveSubscription | null
  razorpayConfigured: boolean
}) {
  const router = useRouter()
  const { effectiveQuality } = useMotion()
  const isStaticMotion = effectiveQuality === 'static'
  const [interval, setInterval] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY')
  const [activeSection, setActiveSection] = useState<'plans' | 'models'>('plans')
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null)
  const [status, setStatus] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null)
  const [modelQuery, setModelQuery] = useState('')
  const [entitlementFilter, setEntitlementFilter] = useState<'all' | 'included' | 'chat' | 'image'>('all')
  const [providerFilter, setProviderFilter] = useState<string>('all')
  const plansGridRef = useRef<HTMLDivElement>(null)
  const sectionTabRef = useRef<HTMLDivElement>(null)
  const sectionBtnRefs = useRef<Record<'plans' | 'models', HTMLButtonElement | null>>({
    plans: null,
    models: null,
  })
  const [sectionPill, setSectionPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  const syncSectionPill = useCallback(() => {
    const btn = sectionBtnRefs.current[activeSection]
    if (!btn) return
    setSectionPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
  }, [activeSection])

  useEffect(() => {
    const raf = requestAnimationFrame(syncSectionPill)
    window.addEventListener('resize', syncSectionPill, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', syncSectionPill)
    }
  }, [syncSectionPill])

  // Bespoke GSAP 3D perspective card-fan opening entrance on mount
  useEffect(() => {
    if (isStaticMotion || activeSection !== 'plans') return
    const container = plansGridRef.current
    if (!container) return
    let cancelled = false
    let revert: (() => void) | null = null
    void import('gsap')
      .then((mod) => {
        if (cancelled) return
        const gsap = mod.default ?? mod.gsap
        if (!gsap || typeof gsap.context !== 'function') return
        const ctx = gsap.context(() => {
          const cards = container.querySelectorAll('[data-plan-card]')
          if (cards.length > 0) {
            gsap.fromTo(
              cards,
              { opacity: 0, y: 24, rotateX: -9, scale: 0.97 },
              {
                opacity: 1,
                y: 0,
                rotateX: 0,
                scale: 1,
                duration: 0.42,
                stagger: 0.065,
                ease: 'power3.out',
                clearProps: 'transform',
              },
            )
          }
        }, container)
        revert = () => ctx.revert()
      })
      .catch(() => {})
    return () => {
      cancelled = true
      revert?.()
    }
  }, [activeSection, isStaticMotion])

  const handleCardPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (isStaticMotion) return
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  const modelStats = useMemo(() => {
    const chatCount = models.filter((m) => !m.isImage).length
    const imageCount = models.filter((m) => m.isImage).length
    const providers = [...new Set(models.map((m) => m.providerName))].sort()
    return { chatCount, imageCount, providers }
  }, [models])

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase()
    return models.filter((m) => {
      if (entitlementFilter === 'included' && !m.entitled) return false
      if (entitlementFilter === 'chat' && m.isImage) return false
      if (entitlementFilter === 'image' && !m.isImage) return false
      if (providerFilter !== 'all' && m.providerName !== providerFilter) return false
      if (!q) return true
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.providerName.toLowerCase().includes(q) ||
        m.providerModelId.toLowerCase().includes(q)
      )
    })
  }, [models, modelQuery, entitlementFilter, providerFilter])

  async function handleCheckout(planId: string) {
    setBusyPlanId(planId)
    setStatus(null)
    try {
      const response = await fetch('/api/billing/razorpay/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planId, interval }),
      })
      const data = await response.json()
      if (!response.ok) {
        setStatus({ tone: 'error', text: data.error || 'Unable to start Razorpay checkout.' })
        setBusyPlanId(null)
        return
      }

      await loadRazorpayCheckout()
      if (!window.Razorpay) {
        setStatus({ tone: 'error', text: 'Razorpay SDK failed to initialize. Please disable blockers and retry.' })
        setBusyPlanId(null)
        return
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: 'OMNI AI',
        description: `${data.planName} (${interval === 'MONTHLY' ? 'Monthly' : 'Yearly'})`,
        order_id: data.orderId,
        theme: { color: '#1d5fd6' },
        modal: {
          ondismiss: () => {
            setBusyPlanId(null)
            setStatus({ tone: 'info', text: 'Checkout dismissed before completion.' })
          },
        },
        handler: async (payment) => {
          try {
            const verifyRes = await fetch('/api/billing/razorpay/verify', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(payment),
            })
            const verifyData = await verifyRes.json()
            if (!verifyRes.ok) {
              setStatus({ tone: 'error', text: verifyData.error || 'Payment verification failed.' })
            } else {
              setStatus({
                tone: 'success',
                text: `Payment ${verifyData.paymentId} verified. Your plan entitlements are activating now.`,
              })
              router.refresh()
            }
          } catch {
            setStatus({ tone: 'error', text: 'Network error while verifying payment signature.' })
          } finally {
            setBusyPlanId(null)
          }
        },
      })

      rzp.on('payment.failed', (resp) => {
        setBusyPlanId(null)
        setStatus({
          tone: 'error',
          text: resp.error?.description || resp.error?.reason || 'Payment failed or was declined.',
        })
      })

      rzp.open()
    } catch (err) {
      setStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Network error while initiating checkout.',
      })
      setBusyPlanId(null)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--ds-bg)] text-[var(--ds-text)]">
      <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-3 border-b border-[var(--ds-line)] bg-[var(--ds-bg)] px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Overview</span>
          </Link>
          <span className="h-4 w-px bg-[var(--omni-border-strong)]" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-[var(--omni-section-accent)]" />
            <h1 className="text-sm font-semibold tracking-tight text-[var(--omni-text)]">Plans &amp; Models</h1>
          </div>
        </div>
        <Link href="/billing" className="omni-btn-secondary h-8 px-3 text-xs">
          Billing &amp; History
        </Link>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Page Heading + Billing Interval Switch */}
        <section
          data-motion-id="MOTION-000405"
          className="relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-5 sm:p-6"
        >
          <ProceduralMotionSurface
            recipe="holographic-foil"
            intensity={0.58}
            className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-55"
          />
          <div data-motion-id="MOTION-000406" className="relative z-10">
            <span className="omni-badge text-[11px]">
              <Crown className="h-3 w-3 text-[var(--omni-section-accent)]" />
              Plans &amp; Entitlements
            </span>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--omni-text)] sm:text-3xl">
              Scale your workspace capacity
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[var(--omni-text-muted)]">
              Transparent subscription tiers for Chat, AI Studio, Deep Research, Workflows, Knowledge Base, Data Lab, and Agents.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <div
              ref={sectionTabRef}
              className="relative inline-flex rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface)] p-1"
              role="tablist"
              aria-label="Plans and models sections"
            >
              {sectionPill.ready && (
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(${sectionPill.left}px, 0, 0)`,
                    width: `${sectionPill.width}px`,
                    transition: isStaticMotion
                      ? 'none'
                      : 'transform 280ms cubic-bezier(0.34, 1.4, 0.64, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  className="pointer-events-none absolute inset-y-1 left-0 z-0 rounded-lg bg-[var(--ds-text)] shadow-sm"
                />
              )}
              <button
                ref={(el) => {
                  sectionBtnRefs.current.plans = el
                }}
                type="button"
                role="tab"
                aria-selected={activeSection === 'plans'}
                onClick={() => setActiveSection('plans')}
                className={`relative z-10 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  activeSection === 'plans'
                    ? 'text-[var(--ds-bg)]'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                Subscription Plans
              </button>
              <button
                ref={(el) => {
                  sectionBtnRefs.current.models = el
                }}
                type="button"
                role="tab"
                aria-selected={activeSection === 'models'}
                onClick={() => setActiveSection('models')}
                className={`relative z-10 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  activeSection === 'models'
                    ? 'text-[var(--ds-bg)]'
                    : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                }`}
              >
                Model Catalog ({models.length})
              </button>
            </div>

            {activeSection === 'plans' && (
              <div data-motion-id="MOTION-000195">
                <AnimatedSegmentedControl
                  ariaLabel="Billing interval"
                  value={interval}
                  onChange={setInterval}
                  options={[
                    { id: 'MONTHLY', label: 'Monthly' },
                    { id: 'YEARLY', label: 'Yearly · Save 20%' },
                  ]}
                />
              </div>
            )}
          </div>
        </section>

        {/* Current Subscription Card */}
        <section className="omni-ambient-panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="omni-top-hairline" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
              Current Subscription
            </p>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-semibold text-[var(--omni-text)]">
                {currentSubscription ? currentSubscription.planName : 'Free Workspace'}
              </h3>
              <span className="omni-badge font-mono text-[11px]">
                {currentSubscription ? currentSubscription.status : 'FREE'}
              </span>
            </div>
            {currentSubscription?.currentPeriodEndsAt && (
              <p suppressHydrationWarning className="text-xs text-[var(--omni-text-muted)]">
                {currentSubscription.cancelAtPeriodEnd ? 'Ends on ' : 'Renews on '}
                {new Date(currentSubscription.currentPeriodEndsAt).toLocaleDateString('en-IN')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link href="/workspace/usage" className="omni-btn-secondary h-9 px-3.5 text-xs">
              View Usage
            </Link>
            <Link href="/billing" className="omni-btn-secondary h-9 px-3.5 text-xs">
              Manage Billing
            </Link>
          </div>
        </section>

        {!razorpayConfigured && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
            Razorpay credentials (<code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>, <code>RAZORPAY_WEBHOOK_SECRET</code>) are not configured on the server yet. Checkout remains disabled until merchant keys are added.
          </div>
        )}

        {status && (
          <div
            role="status"
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
              status.tone === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : status.tone === 'error'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-[var(--omni-border-strong)] bg-[var(--omni-surface)] text-[var(--omni-text)]'
            }`}
          >
            {status.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : status.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--omni-accent)]" />
            )}
            <span>{status.text}</span>
          </div>
        )}

        {/* Two-Phase Closing -> Opening Vault-Fold Choreography between Plans & Model Catalog */}
        <CinematicSectionTransition
          activeKey={activeSection}
          variant="vault-fold"
          renderContent={(renderedSection) =>
            renderedSection === 'plans' ? (
              (() => {
                const tierPlans = plans.filter((p) => p.key !== 'free-trial')
                const displayPlans = tierPlans.length > 0 ? tierPlans : plans
                return (
                  <div ref={plansGridRef}>
                    {displayPlans.length > 0 ? (
                      <section className="grid gap-5 md:grid-cols-3 [perspective:1100px]">
                        {displayPlans.map((plan) => {
                          const amountMinor = interval === 'MONTHLY' ? plan.monthlyPriceMinor : plan.yearlyPriceMinor
                          const isPaid = typeof amountMinor === 'number' && amountMinor > 0
                          const monthlyEquivalentMinor =
                            isPaid && interval === 'YEARLY' ? Math.round(amountMinor / 12) : amountMinor
                          const tierMeta = buildDynamicTierBullets(plan, models)
                          const isCurrent =
                            (currentSubscription?.planId === plan.id && currentSubscription.status === 'ACTIVE') ||
                            (!currentSubscription && plan.key === 'free')
                          const features = tierMeta.bullets
                          const entitledModelCount = plan.featureEntitlements?.modelIds?.length ?? 0

                          return (
                            <article
                              key={plan.id}
                              data-plan-card="true"
                              data-motion-id="MOTION-000196"
                              onPointerMove={handleCardPointerMove}
                              className={`omni-premium-card-spotlight relative flex flex-col justify-between overflow-hidden rounded-xl border bg-[var(--ds-panel)] p-6 ${
                                isStaticMotion
                                  ? 'transition-colors'
                                  : 'transition-[transform,box-shadow,border-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-xl'
                              } ${
                                isCurrent
                                  ? 'border-[var(--ds-text)] ring-1 ring-[var(--ds-text)]/15'
                                  : 'border-[var(--ds-line)] hover:border-[var(--ds-line-strong)]'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h3 className="text-base font-semibold text-[var(--ds-text)]">{plan.name}</h3>
                                  {isCurrent ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      Active Plan
                                    </span>
                                  ) : null}
                                </div>

                                <div
                                  key={`${plan.id}-${interval}`}
                                  className={`mt-3 ${isStaticMotion ? '' : 'omni-price-flip-in'}`}
                                >
                            <p
                              className={`text-3xl font-semibold tracking-tight text-[var(--omni-text)] ${
                                isPaid ? 'font-mono tabular-nums' : 'font-sans'
                              }`}
                            >
                              {isPaid && monthlyEquivalentMinor
                                ? formatPlanAmount(monthlyEquivalentMinor, plan.currency)
                                : 'Free'}
                              {isPaid ? (
                                <span className="font-sans text-xs font-normal text-[var(--omni-text-muted)]">
                                  {' '}/ mo
                                </span>
                              ) : null}
                            </p>
                            <p className="mt-1 min-h-[1rem] text-[11px] text-[var(--omni-text-muted)]">
                              {isPaid && interval === 'YEARLY' && amountMinor
                                ? `Billed ${formatPlanAmount(amountMinor, plan.currency)} / yr (20% off)`
                                : isPaid
                                  ? 'Billed monthly via Razorpay / UPI'
                                  : '₹0 forever'}
                            </p>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="omni-badge font-mono text-[11px]">
                              {Number(plan.monthlyTokenAllowance).toLocaleString('en-IN')} tokens / mo
                            </span>
                            {tierMeta.chatCount > 0 && (
                              <span className="omni-badge font-mono text-[11px]">
                                {tierMeta.chatCount} chat
                              </span>
                            )}
                            {tierMeta.imgCount > 0 ? (
                              <span className="omni-badge font-mono text-[11px]">
                                {tierMeta.imgCount} image
                              </span>
                            ) : entitledModelCount > 0 ? (
                              <span className="omni-badge font-mono text-[11px]">
                                {entitledModelCount} models
                              </span>
                            ) : null}
                          </div>

                          <ul className="mt-5 space-y-2.5 border-t border-[var(--omni-border)] pt-4">
                            {features.length > 0 ? (
                              features.map((feat) => (
                                <li key={feat} className="flex items-start gap-2 text-xs text-[var(--omni-text-muted)]">
                                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                  <span>{feat}</span>
                                </li>
                              ))
                            ) : (
                              <li className="flex items-center gap-2 text-xs text-[var(--omni-text-muted)]">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--omni-section-accent)]" />
                                <span>Standard workspace access</span>
                              </li>
                            )}
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={isCurrent || !isPaid || !razorpayConfigured || busyPlanId === plan.id}
                          onClick={() => handleCheckout(plan.id)}
                          className={`mt-6 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            isCurrent || !isPaid
                              ? 'border border-[var(--ds-line-strong)] bg-[var(--ds-panel-2)] text-[var(--ds-text)]'
                              : 'bg-[var(--ds-text)] text-[var(--ds-bg)] hover:opacity-90'
                          }`}
                        >
                          <CreditCard className="h-4 w-4" />
                          {isCurrent
                            ? 'Current Plan'
                            : busyPlanId === plan.id
                              ? 'Opening Checkout…'
                              : isPaid
                                ? 'Upgrade with Razorpay / GPay'
                                : 'Included'}
                        </button>
                      </article>
                    )
                  })}
                </section>
              ) : (
                <section className="omni-tinted-card p-6 text-center">
                  <p className="text-sm font-medium text-[var(--omni-text)]">
                    No paid subscription plans are currently published in the catalog.
                  </p>
                  <p className="mt-1 text-xs text-[var(--omni-text-muted)]">
                    Plans configured in the Admin Plans manager will appear here automatically with server-enforced Razorpay &amp; Google Pay UPI pricing.
                  </p>
                </section>
              )}
                  </div>
                )
              })()
            ) : (
        <section id="models" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--omni-text)]">
                Live Model Entitlement Matrix
              </h2>
              <p className="text-xs text-[var(--omni-text-muted)]">
                {modelStats.chatCount} Chat models &amp; {modelStats.imageCount} Image Studio engines across{' '}
                {modelStats.providers.length} active providers — live from PostgreSQL.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--omni-text-subtle)]" />
                <Input
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                  placeholder="Filter models..."
                  className="omni-recessed-input h-8 rounded-xl pl-8 text-xs"
                  aria-label="Filter models"
                />
              </div>
              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                aria-label="Filter by provider"
                className="h-8 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] px-2.5 text-xs text-[var(--omni-text)]"
              >
                <option value="all">All Providers ({modelStats.providers.length})</option>
                {modelStats.providers.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <div className="inline-flex flex-wrap rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] p-0.5 text-xs">
                {(
                  [
                    ['all', `All (${models.length})`],
                    ['chat', `Chat (${modelStats.chatCount})`],
                    ['image', `Image (${modelStats.imageCount})`],
                    ['included', `Included (${models.filter((m) => m.entitled).length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEntitlementFilter(key)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                      entitlementFilter === key
                        ? 'bg-[var(--omni-surface-2)] text-[var(--omni-text)]'
                        : 'text-[var(--omni-text-muted)] hover:text-[var(--omni-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredModels.length > 0 ? (
            <div className="omni-tinted-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)]/50 text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--omni-text-subtle)]">
                      <th className="px-4 py-3">Model</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Context / Specs</th>
                      <th className="px-4 py-3">Minimum Tier</th>
                      <th className="px-4 py-3 text-right">Entitlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--omni-border)]">
                    {filteredModels.map((m) => (
                      <tr
                        key={m.id}
                        className="transition-colors hover:bg-[var(--omni-section-accent-soft)]/35"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--omni-text)]">{m.displayName}</p>
                          <p className="font-mono text-[11px] text-[var(--omni-text-subtle)]">
                            {m.providerModelId.replace(/:free$/i, '').replace(/^openrouter\/free$/i, 'openrouter/smart-router')}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--omni-text-muted)]">
                          {m.providerName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                              m.isImage
                                ? 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300'
                                : m.isReasoning
                                  ? 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                                  : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {m.isImage ? 'Image Gen' : m.isReasoning ? 'Reasoning Chat' : 'Chat'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono tabular-nums text-[var(--omni-text-muted)]">
                          {m.isImage ? 'Visual Engine' : m.contextWindow ? `${(m.contextWindow / 1000).toFixed(0)}k ctx` : 'Standard'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="rounded-md border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--omni-text-2)]">
                            {m.requiredTier ?? 'Ultra'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                              m.entitled
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                : 'border-[var(--omni-border)] bg-[var(--omni-surface-2)] text-[var(--omni-text-muted)]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                m.entitled ? 'bg-emerald-500' : 'bg-[var(--omni-text-subtle)]'
                              }`}
                            />
                            {m.entitled ? 'Included' : 'Upgrade Required'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="omni-tinted-card p-8 text-center text-xs text-[var(--omni-text-muted)]">
              No operational models match your filter.
            </div>
          )}
        </section>
            )
          }
        />

        {/* Payment Security Footer */}
        <footer className="omni-tinted-card flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-xs text-[var(--omni-text-muted)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>Server-verified Razorpay signatures &amp; idempotent webhook entitlement activation</span>
          </div>
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--omni-accent)]" />
            <span>Supports UPI &amp; Google Pay on eligible devices</span>
          </div>
          <span className="font-medium text-[var(--omni-text)]">Developed by Aryan Chauhan</span>
        </footer>
      </div>
    </div>
  )
}
