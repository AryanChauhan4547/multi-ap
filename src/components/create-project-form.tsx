'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
export function CreateProjectForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function create(form: FormData) {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: form.get('name'), description: form.get('description'), instructions: form.get('instructions') }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not create project.')
      router.refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Request failed.') }
    finally { setBusy(false) }
  }
  return <form action={create} className="mb-6 grid gap-3 rounded-xl border border-border p-5"><h3 className="font-semibold">Create project</h3><input aria-label="Project name" name="name" required maxLength={60} placeholder="Project name" className="rounded border p-3 text-black"/><input name="description" maxLength={240} placeholder="Project description" className="rounded border p-3 text-black"/><textarea name="instructions" maxLength={2000} placeholder="Project instructions (optional)" className="rounded border p-3 text-black"/><button disabled={busy} className="rounded bg-primary p-3 text-white">{busy ? 'Creating…' : 'Create project'}</button><p role="status">{error}</p></form>
}
