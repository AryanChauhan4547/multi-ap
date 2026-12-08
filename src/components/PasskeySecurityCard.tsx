'use client'

import { useEffect, useState } from 'react'
import { Fingerprint, KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react'

interface PasskeySummary {
  id: string
  credentialId: string
  label: string
  origin: string
  createdAt: string
}

function toArrayBuffer(base64url: string): ArrayBuffer {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  const bin = atob(padded)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function PasskeySecurityCard() {
  const [passkeys, setPasskeys] = useState<PasskeySummary[]>([])
  const [label, setLabel] = useState('MacBook Touch ID')
  const [webAuthnSupported, setWebAuthnSupported] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/auth/passkey', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return
        setWebAuthnSupported(typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined' && Boolean(navigator.credentials?.create))
        if (Array.isArray(d?.passkeys)) setPasskeys(d.passkeys)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function enrollPasskey() {
    if (typeof window !== 'undefined' && (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(window.location.hostname) || window.location.hostname.includes(':'))) {
      setError(`WebAuthn Passkeys require a domain name (e.g. http://localhost:${window.location.port || '3000'}) rather than an IP address (${window.location.hostname}).`)
      return
    }
    if (!webAuthnSupported) {
      setError('WebAuthn passkeys are not supported in this browser context.')
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const optRes = await fetch('/api/auth/passkey', { cache: 'no-store' })
      const optData = await optRes.json()
      if (!optRes.ok || !optData.creationOptions) throw new Error(optData.error || 'Could not initialize WebAuthn challenge.')

      const opts = optData.creationOptions
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: toArrayBuffer(opts.challenge),
          rp: opts.rp,
          user: {
            ...opts.user,
            id: toArrayBuffer(opts.user.id),
          },
          pubKeyCredParams: opts.pubKeyCredParams,
          timeout: opts.timeout,
          attestation: 'none',
        },
      })) as PublicKeyCredential | null

      if (!credential) throw new Error('Passkey creation canceled.')
      const resp = credential.response as AuthenticatorAttestationResponse
      const saveRes = await fetch('/api/auth/passkey', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          credentialId: credential.id,
          clientDataJSONBase64Url: toBase64Url(resp.clientDataJSON),
          attestationObjectBase64Url: toBase64Url(resp.attestationObject),
          label: label.trim() || 'Device Passkey',
        }),
      })
      const saved = await saveRes.json()
      if (!saveRes.ok) throw new Error(saved.error || 'Passkey verification failed.')
      setPasskeys(saved.passkeys ?? [])
      setStatus('Passkey challenge verified and credential registered.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey registration canceled or unsupported.')
    } finally {
      setBusy(false)
    }
  }

  async function removePasskey(id: string) {
    const res = await fetch(`/api/auth/passkey?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (res.ok) {
      const d = await res.json()
      setPasskeys(d.passkeys ?? [])
    }
  }

  return (
    <section data-motion-id="MOTION-000300" className="omni-card omni-section-settle space-y-4 p-5 sm:p-6" aria-label="Passkeys and WebAuthn Security">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--omni-accent-soft)] text-[var(--omni-accent)]">
            <Fingerprint className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--omni-text)]">
              Passkeys (WebAuthn) &amp; Hardware Credentials
            </h2>
            <p className="mt-0.5 text-xs text-[var(--omni-text-muted)]">
              Enroll hardware or platform passkeys verified with server-issued challenges and strict origin checks.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            webAuthnSupported
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
          }`}
        >
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          {webAuthnSupported ? 'WebAuthn Ready' : 'Browser Unsupported'}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Passkey device label…"
          aria-label="Passkey device label"
          maxLength={60}
          className="omni-input h-9 min-w-[200px] flex-1 py-1.5 text-xs"
        />
        <button
          type="button"
          disabled={busy || !webAuthnSupported}
          onClick={() => void enrollPasskey()}
          className="omni-btn-secondary h-9 px-3.5 text-xs"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? 'Waiting for Device…' : 'Register Passkey'}
        </button>
      </div>

      {status && <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{status}</p>}
      {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      {passkeys.length > 0 && (
        <div className="space-y-2">
          {passkeys.map((pk) => (
            <div
              key={pk.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]/40 px-3.5 py-2.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-[var(--omni-accent)]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate font-medium text-[var(--omni-text)]">{pk.label}</div>
                  <div className="truncate font-mono text-[11px] text-[var(--omni-text-muted)]">
                    {pk.origin} · {new Date(pk.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void removePasskey(pk.id)}
                aria-label={`Remove passkey ${pk.label}`}
                className="rounded-md p-1 text-[var(--omni-text-muted)] transition-colors hover:text-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
