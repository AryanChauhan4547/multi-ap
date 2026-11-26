'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export function AccountSettingsForm({ initialName, initialEmail }: { initialName: string; initialEmail: string }) {
  const router = useRouter()
  const [saved, setSaved] = useState({ name: initialName, email: initialEmail })
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null)
  const changed = name.trim() !== saved.name || email.trim() !== saved.email
  const inputClass = 'mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-primary'

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!changed || saving) return
    setSaving(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/auth/update-profile', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() === saved.name ? undefined : name.trim(),
          email: email.trim() === saved.email ? undefined : email.trim(),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save profile.')
      const profile = { name: result.user.name ?? '', email: result.user.email ?? '' }
      setSaved(profile)
      setName(profile.name)
      setEmail(profile.email)
      setFeedback({ error: false, message: 'Profile updated.' })
      router.refresh()
    } catch (error) {
      setFeedback({ error: true, message: error instanceof Error ? error.message : 'Could not save profile.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="profile-heading" className="mt-6 overflow-hidden rounded-2xl border border-border bg-[var(--sidebar)]">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 id="profile-heading" className="font-semibold">Profile details</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">Manage your display name and account email.</p>
      </div>
      <form onSubmit={save} className="px-5 py-5 sm:px-6">
        <fieldset disabled={saving} className="grid gap-5 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-medium">
            Display name
            <input className={inputClass} autoComplete="name" value={name} onChange={event => setName(event.target.value)} maxLength={100} required={name !== saved.name} />
          </label>
          <label className="min-w-0 text-sm font-medium">
            Email address
            <input className={inputClass} type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required={email !== saved.email} />
          </label>
        </fieldset>
        {feedback && <p role={feedback.error ? 'alert' : 'status'} className={`mt-4 text-sm ${feedback.error ? 'text-[var(--destructive)]' : 'text-[var(--primary)]'}`}>{feedback.message}</p>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Link href="/workspace/chat" className="text-sm text-[var(--primary)] hover:underline">Open chat history</Link>
          <div className="flex gap-2">
            {changed && <button type="button" disabled={saving} onClick={() => { setName(saved.name); setEmail(saved.email); setFeedback(null) }} className="rounded-lg border border-border px-3 py-2 text-sm">Discard changes</button>}
            <button type="submit" disabled={saving || !changed} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button>
          </div>
        </div>
      </form>
    </section>
  )
}
