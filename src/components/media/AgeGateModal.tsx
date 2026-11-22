'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

interface AgeGateModalProps {
  open: boolean
  onClose: () => void
  onVerify: (purpose: 'research' | 'educational' | 'personal') => void
}

export function AgeGateModal({ open, onClose, onVerify }: AgeGateModalProps) {
  const [purpose, setPurpose] = useState<'research' | 'educational' | 'personal'>('personal')
  const [confirmed, setConfirmed] = useState(false)

  return (
    <Dialog
      isOpen={open}
      onClose={onClose}
      title="Age Verification Required"
      description="This content is rated for mature audiences. Please confirm your age and select your purpose for access."
    >
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <Label>Access Purpose</Label>
          <div className="space-y-2">
            {['research', 'educational', 'personal'].map((p) => (
              <label key={p} className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="radio"
                  name="purpose"
                  value={p}
                  checked={purpose === p}
                  onChange={() => setPurpose(p as any)}
                  className="accent-primary"
                />
                <span className="text-sm capitalize">{p}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="confirm"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="accent-primary"
          />
          <Label htmlFor="confirm">I confirm I am 18 years or older</Label>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!confirmed} onClick={() => onVerify(purpose)}>Verify & Continue</Button>
      </div>
    </Dialog>
  )
}