'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ProviderCredentialForm({
  providerKey,
  providerName,
  configured,
  environmentManaged,
  encryptionReady,
}: {
  providerKey: string
  providerName: string
  configured: boolean
  environmentManaged: boolean
  encryptionReady: boolean
}) {
  const router = useRouter()
  const [credential, setCredential] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (providerKey === 'bedrock') {
    return <p className="mt-4 rounded-xl border border-[var(--border)] p-4 text-sm leading-6 text-[var(--text-secondary)]">
      Authentication uses the AWS SDK default credential chain (IAM role, web identity, or deployment credentials). Set <code>AWS_REGION</code> and grant the server identity least-privilege Bedrock model-list and streaming invocation permissions. Do not paste AWS credentials into this form.
    </p>
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/providers/${providerKey}/credential`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ credential }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not save the provider credential.')
      setCredential('')
      setMessage(`${providerName} credential saved securely. Run a real model test before using it.`)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the provider credential.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/providers/${providerKey}/credential`, { method: 'DELETE', cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not remove the provider credential.')
      setMessage(`${providerName} database credential removed.`)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not remove the provider credential.')
    } finally {
      setBusy(false)
    }
  }

  if (environmentManaged) {
    return <p className="mt-4 text-xs text-[var(--text-secondary)]">Credential source: deployment environment. Change or rotate it in the deployment secret manager.</p>
  }

  return (
    <form onSubmit={save} className="mt-4 rounded-xl border border-[var(--border)] p-4">
      <label className="block text-sm font-medium" htmlFor={`credential-${providerKey}`}>
        {configured ? 'Replace provider credential' : 'Add provider credential'}
        <input
          id={`credential-${providerKey}`}
          className="input mt-1.5"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={4096}
          value={credential}
          onChange={(event) => setCredential(event.target.value)}
          placeholder={configured ? 'Stored credential is never shown' : 'Paste the provider API key'}
          disabled={!encryptionReady || busy}
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-secondary" disabled={!encryptionReady || busy || credential.length < 8}>{busy ? 'Saving…' : configured ? 'Rotate credential' : 'Save credential'}</button>
        {configured && <button type="button" className="btn-outline" onClick={remove} disabled={busy}>Remove stored credential</button>}
        {!encryptionReady && <p className="text-xs text-[var(--warning)]">Set PROVIDER_CREDENTIAL_ENCRYPTION_KEY on the server to enable encrypted storage.</p>}
      </div>
      {message && <p role="status" className="mt-3 text-xs text-[var(--text-secondary)]">{message}</p>}
    </form>
  )
}
