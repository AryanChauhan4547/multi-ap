'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRightIcon,
  Bars3Icon,
  BoltIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleStackIcon,
  CodeBracketIcon,
  CommandLineIcon,
  DocumentTextIcon,
  MoonIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'

const navItems = [
  { label: 'Product', href: '#product' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Security', href: '#security' },
]

const featureCards = [
  {
    icon: ScaleIcon,
    eyebrow: 'Compare clearly',
    title: 'See more than one answer at a time.',
    description: 'Run a prompt across the models you choose and compare latency, usage, and output in one focused workspace.',
    accent: 'indigo',
  },
  {
    icon: BoltIcon,
    eyebrow: 'Route intelligently',
    title: 'The right model for the task.',
    description: 'Set a routing profile around quality, speed, or budget. OmniAI explains the route before you send.',
    accent: 'amber',
  },
  {
    icon: CircleStackIcon,
    eyebrow: 'Keep context close',
    title: 'Projects that remember what matters.',
    description: 'Organize conversations, documents, and instructions into durable workspaces with clear boundaries.',
    accent: 'emerald',
  },
]

const workflowSteps = [
  { number: '01', title: 'Connect', description: 'Bring your approved provider accounts or use a platform connection.' },
  { number: '02', title: 'Compose', description: 'Start with a conversation, project, comparison, or agent.' },
  { number: '03', title: 'Understand', description: 'Track sources, latency, tokens, and cost as you work.' },
]

const plans = [
  { name: 'Starter', price: '$0', description: 'For exploring a multi-model workflow.', features: ['Core model access', 'Conversation history', 'Personal projects'], action: 'Start free', featured: false },
  { name: 'Pro', price: '$24', description: 'For builders who want more control.', features: ['Everything in Starter', 'Model comparison', 'Consensus and Auto Mode', 'Usage analytics'], action: 'Choose Pro', featured: true },
  { name: 'Team', price: 'Custom', description: 'For teams with shared context and governance.', features: ['Everything in Pro', 'Shared projects and agents', 'Centralized controls', 'Priority support'], action: 'Talk to us', featured: false },
]

function LogoMark() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary)] text-white shadow-lg shadow-indigo-200 dark:shadow-indigo-950/40" aria-hidden="true">
      <SparklesIcon className="h-5 w-5" />
    </span>
  )
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(false)

  function toggleTheme() {
    const nextMode = !darkMode
    setDarkMode(nextMode)
    document.documentElement.classList.toggle('dark', nextMode)
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[640px] bg-[radial-gradient(circle_at_70%_10%,rgba(91,92,226,0.16),transparent_42%),radial-gradient(circle_at_10%_30%,rgba(124,110,230,0.09),transparent_34%)]" />

      <header className="relative z-20 border-b border-[var(--border)]/70 bg-[var(--background)]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
          <Link href="/" className="flex items-center gap-3" aria-label="OmniAI Studio home">
            <LogoMark />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">OmniAI <span className="text-[var(--text-secondary)]">Studio</span></span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary navigation">
            {navItems.map((item) => <a key={item.label} href={item.href} className="text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--foreground)]">{item.label}</a>)}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button onClick={toggleTheme} className="btn-ghost h-9 w-9 p-0 text-[var(--text-secondary)]" aria-label={darkMode ? 'Use light theme' : 'Use dark theme'}>
              {darkMode ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
            </button>
            <Link href="/workspace" className="btn-ghost">Sign in</Link>
            <Link href="/workspace" className="btn-primary">Open workspace <ArrowRightIcon className="ml-2 h-4 w-4" /></Link>
          </div>

          <button onClick={() => setMenuOpen((open) => !open)} className="btn-ghost h-10 w-10 p-0 md:hidden" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
            {menuOpen ? <XMarkIcon className="h-5 w-5" /> : <Bars3Icon className="h-5 w-5" />}
          </button>
        </div>
        {menuOpen && (
          <div className="border-t border-[var(--border)] bg-[var(--sidebar)] px-5 py-4 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navItems.map((item) => <a key={item.label} onClick={() => setMenuOpen(false)} href={item.href} className="rounded-lg px-3 py-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--background)] hover:text-[var(--foreground)]">{item.label}</a>)}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-4">
                <Link href="/workspace" className="btn-outline">Sign in</Link>
                <Link href="/workspace" className="btn-primary">Open workspace</Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <section className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 px-5 pb-24 pt-20 sm:px-8 sm:pt-28 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:px-10 lg:pb-32">
        <div className="max-w-2xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--sidebar)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
            A clearer way to work with AI
          </div>
          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.06] tracking-[-0.055em] sm:text-6xl lg:text-[72px]">One workspace.<br /><span className="text-[var(--primary)]">Every useful model.</span></h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-[var(--text-secondary)] sm:text-lg sm:leading-8">Bring your models, context, and AI workflows together. Compare answers, route work intelligently, and build a system that stays understandable as it grows.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/guest" className="btn-primary h-12 px-5">Try Without Login <ArrowRightIcon className="ml-2 h-4 w-4" /></Link>
            <Link href="/auth/signin" className="btn-outline h-12 px-5">Sign Up / Log In</Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-[var(--text-secondary)]">
            <span className="flex items-center gap-2"><CheckIcon className="h-4 w-4 text-[var(--success)]" />No credit card required</span>
            <span className="flex items-center gap-2"><CheckIcon className="h-4 w-4 text-[var(--success)]" />Your keys, your control</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[560px] lg:ml-auto">
          <div className="absolute -inset-5 rounded-[32px] bg-indigo-200/25 blur-3xl dark:bg-indigo-950/25" />
          <div className="relative rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-2 shadow-2xl shadow-indigo-900/10">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[var(--success)]" /><span className="text-xs font-medium">Comparison workspace</span></div>
              <span className="rounded-md bg-[var(--background)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">Draft</span>
            </div>
            <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-3">
              {['Model A', 'Model B', 'Model C'].map((model, index) => <div key={model} className={`rounded-xl border border-[var(--border)] p-3 ${index === 0 ? 'bg-indigo-50/70 dark:bg-indigo-950/20' : 'bg-[var(--background)]'}`}><div className="mb-4 flex items-center justify-between"><span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">{model}</span><span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" /></div><div className="space-y-2"><div className="h-2 w-4/5 rounded bg-[var(--border)]" /><div className="h-2 w-full rounded bg-[var(--border)]" /><div className="h-2 w-3/5 rounded bg-[var(--border)]" /></div><div className="mt-8 flex justify-between text-[9px] text-[var(--text-secondary)]"><span>Ready</span><span>—</span></div></div>)}
            </div>
            <div className="m-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)] p-4"><div className="flex items-center gap-2 text-xs font-medium"><CommandLineIcon className="h-4 w-4 text-[var(--primary)]" /> Add a prompt to compare selected models</div><div className="mt-3 h-9 rounded-lg border border-[var(--border)] bg-[var(--sidebar)]" /></div>
          </div>
          <div className="absolute -bottom-6 -left-5 hidden rounded-xl border border-[var(--border)] bg-[var(--sidebar)] p-3 shadow-xl sm:block"><div className="flex items-center gap-2"><div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><ShieldCheckIcon className="h-4 w-4" /></div><div><p className="text-[10px] font-semibold">Usage visible</p><p className="text-[9px] text-[var(--text-secondary)]">Tokens · latency · cost</p></div></div></div>
        </div>
      </section>

      <section id="product" className="border-y border-[var(--border)] bg-[var(--sidebar)] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">Designed for signal</p><h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">AI gets more useful when the system around it is clear.</h2><p className="mt-4 text-base leading-7 text-[var(--text-secondary)]">OmniAI Studio gives every interaction a home, every provider a boundary, and every decision enough context to be understood.</p></div>
          <div className="mt-12 grid gap-4 lg:grid-cols-3">{featureCards.map((feature) => { const Icon = feature.icon; return <article key={feature.title} className="group rounded-2xl border border-[var(--border)] bg-[var(--background)] p-6 transition-transform hover:-translate-y-1"><div className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.accent === 'indigo' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300' : feature.accent === 'amber' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}><Icon className="h-5 w-5" /></div><p className="mt-8 text-xs font-semibold uppercase tracking-[0.13em] text-[var(--text-secondary)]">{feature.eyebrow}</p><h3 className="mt-3 text-xl font-semibold tracking-[-0.025em]">{feature.title}</h3><p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">{feature.description}</p><a href="#how-it-works" className="mt-6 inline-flex items-center text-sm font-medium text-[var(--primary)]">Explore the workflow <ArrowRightIcon className="ml-1.5 h-4 w-4 transition-transform group-hover:translate-x-1" /></a></article> })}</div>
        </div>
      </section>

      <section id="how-it-works" className="mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">A calmer workflow</p><h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">From first prompt to repeatable system.</h2><p className="mt-5 max-w-md text-base leading-7 text-[var(--text-secondary)]">Start small, then add structure only where it helps. OmniAI Studio is built to make the next good decision obvious.</p></div><div className="grid gap-3">{workflowSteps.map((step) => <div key={step.number} className="flex gap-5 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-5 sm:p-6"><span className="font-mono text-sm text-[var(--primary)]">{step.number}</span><div><h3 className="font-semibold">{step.title}</h3><p className="mt-1.5 text-sm leading-6 text-[var(--text-secondary)]">{step.description}</p></div></div>)}</div></section>

      <section id="security" className="border-y border-[var(--border)] bg-[var(--sidebar)] py-16 sm:py-20"><div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10"><div className="flex max-w-2xl gap-4"><ShieldCheckIcon className="mt-1 h-7 w-7 shrink-0 text-[var(--primary)]" /><div><h2 className="text-2xl font-semibold tracking-[-0.03em]">Built for control, not mystery.</h2><p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">Provider credentials stay separated from workspace content. Usage is visible. Sensitive actions can require approval. The foundation is designed to make responsible AI operations easier to audit.</p></div></div><Link href="/workspace" className="btn-outline shrink-0">View workspace <ArrowRightIcon className="ml-2 h-4 w-4" /></Link></div></section>

      <section id="pricing" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-10"><div className="text-center"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">Simple starting points</p><h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Choose the shape of your workspace.</h2><p className="mx-auto mt-4 max-w-xl text-base text-[var(--text-secondary)]">Plans are designed around how much structure and collaboration you need. Upgrade when the work asks for it.</p></div><div className="mx-auto mt-12 grid max-w-5xl gap-4 lg:grid-cols-3">{plans.map((plan) => <article key={plan.name} className={`relative rounded-2xl border p-6 ${plan.featured ? 'border-[var(--primary)] bg-indigo-50/50 shadow-xl shadow-indigo-900/10 dark:bg-indigo-950/20' : 'border-[var(--border)] bg-[var(--sidebar)]'}`}>{plan.featured && <span className="absolute -top-3 left-6 rounded-full bg-[var(--primary)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white">Most popular</span>}<h3 className="font-semibold">{plan.name}</h3><p className="mt-3 text-sm text-[var(--text-secondary)]">{plan.description}</p><p className="mt-6 text-3xl font-semibold tracking-[-0.04em]">{plan.price}{plan.price.startsWith('$') && <span className="text-sm font-normal text-[var(--text-secondary)]"> / month</span>}</p><ul className="mt-6 space-y-3 border-t border-[var(--border)] pt-6">{plan.features.map((feature) => <li key={feature} className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><CheckIcon className="h-4 w-4 text-[var(--success)]" />{feature}</li>)}</ul><Link href="/workspace" className={plan.featured ? 'btn-primary mt-8 w-full' : 'btn-outline mt-8 w-full'}>{plan.action}</Link></article>)}</div></section>

      <footer className="border-t border-[var(--border)]"><div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10"><div className="flex items-center gap-2"><LogoMark /><span>© 2026 OmniAI Studio</span></div><div className="flex flex-wrap gap-5"><a href="#product" className="hover:text-[var(--foreground)]">Product</a><a href="#security" className="hover:text-[var(--foreground)]">Security</a><a href="#pricing" className="hover:text-[var(--foreground)]">Pricing</a><Link href="/workspace" className="hover:text-[var(--foreground)]">Workspace</Link></div></div></footer>
    </main>
  )
}
