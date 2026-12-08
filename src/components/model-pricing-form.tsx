'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ModelPricingForm({
  modelId,
  displayName,
  inputPrice,
  outputPrice,
  currency,
}: {
  modelId: string
  displayName: string
  inputPrice: string | null
  outputPrice: string | null
  currency: string
}) {
  const router = useRouter()
  const [input, setInput] = useState(inputPrice ?? '')
  const [output, setOutput] = useState(outputPrice ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/models/${encodeURIComponent(modelId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ inputPricePerMTok: input || null, outputPricePerMTok: output || null }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not save model prices.')
      setMessage(`Prices saved in ${currency} per million tokens.`)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save model prices.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} data-motion-id="MOTION-000309" className="omni-section-settle mt-2 flex flex-wrap items-end gap-2.5 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3">
      <p className="w-full text-xs text-[var(--omni-text-muted)]">{displayName} pricing · {currency} per 1M tokens</p>
      <label className="text-xs font-medium text-[var(--omni-text)]">Input
        <input className="omni-input mt-1 w-36 py-1.5 text-xs" inputMode="decimal" maxLength={16} placeholder="Unknown" value={input} onChange={(event) => setInput(event.target.value)} aria-label={`${displayName} input price per million tokens`} />
      </label>
      <label className="text-xs font-medium text-[var(--omni-text)]">Output
        <input className="omni-input mt-1 w-36 py-1.5 text-xs" inputMode="decimal" maxLength={16} placeholder="Unknown" value={output} onChange={(event) => setOutput(event.target.value)} aria-label={`${displayName} output price per million tokens`} />
      </label>
      <button type="submit" className="omni-btn-secondary px-3 py-1.5 text-xs" disabled={busy}>{busy ? 'Saving…' : 'Save prices'}</button>
      {message && <p role="status" className="w-full text-xs text-[var(--omni-text-muted)]">{message}</p>}
    </form>
  )
}
