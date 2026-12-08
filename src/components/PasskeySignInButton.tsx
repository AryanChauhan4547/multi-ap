'use client'

import { useEffect, useState } from 'react'
import { signIn } from 'next-auth/react'
import { Fingerprint } from 'lucide-react'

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

export function PasskeySignInButton({ destination, disabled }: { destination: string; disabled?: boolean }) {
  const [supported, setSupported] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) {
        setSupported(typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined' && Boolean(navigator.credentials?.get))
      }
    })
    return () => {
      active = false
    }
  }, [])

  async function handlePasskeySignIn() {
    if (typeof window !== 'undefined' && (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(window.location.hostname) || window.location.hostname.includes(':'))) {
      setError(`WebAuthn Passkeys require http://localhost:${window.location.port || '3000'} instead of IP ${window.location.hostname}.`)
      return
    }
    if (!supported || busy || disabled) return
    setBusy(true)
    setError('')
    try {
      const chRes = await fetch('/api/auth/passkey/login', { cache: 'no-store' })
      const chData = await chRes.json()
      if (!chRes.ok || !chData.requestOptions) throw new Error(chData.error || 'Could not initialize passkey sign-in.')

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: toArrayBuffer(chData.requestOptions.challenge),
          rpId: chData.requestOptions.rpId,
          timeout: chData.requestOptions.timeout,
          userVerification: 'preferred',
        },
      })) as PublicKeyCredential | null

      if (!assertion) throw new Error('Passkey authentication canceled.')
      const resp = assertion.response as AuthenticatorAssertionResponse
      const verifyRes = await fetch('/api/auth/passkey/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          challengeId: chData.challengeId,
          credentialId: assertion.id,
          clientDataJSONBase64Url: toBase64Url(resp.clientDataJSON),
          authenticatorDataBase64Url: toBase64Url(resp.authenticatorData),
          signatureBase64Url: toBase64Url(resp.signature),
        }),
      })
      const verifyData = await verifyRes.json()
      if (!verifyRes.ok || !verifyData.passkeyToken) {
        throw new Error(verifyData.error || 'Passkey verification failed.')
      }

      const authRes = await signIn('passkey', {
        passkeyToken: verifyData.passkeyToken,
        redirect: false,
      })
      if (authRes?.error) throw new Error('Could not complete passkey session.')
      window.location.href = destination
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey sign-in failed or unsupported.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <button
        type="button"
        data-motion-id="MOTION-000301"
        disabled={busy || disabled || !supported}
        onClick={() => void handlePasskeySignIn()}
        className="omni-btn-secondary w-full inline-flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.98] disabled:opacity-50"
      >
        <Fingerprint className="h-4 w-4 text-sky-400" aria-hidden="true" />
        <span>{busy ? 'Waiting for Passkey…' : supported ? 'Sign in with Passkey' : 'Passkey unavailable on browser'}</span>
      </button>
      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}
