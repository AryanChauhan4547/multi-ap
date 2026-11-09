'use client'

export default function ChatGenerationControls({ busy, pausePending, pauseDisabled, resumeDisabled, sendDisabled, sendLabel, onPause, onResume }: {
  busy: boolean; pausePending: boolean; pauseDisabled: boolean; resumeDisabled: boolean; sendDisabled: boolean; sendLabel: string; onPause: () => void; onResume: () => void
}) {
  return <div className="flex flex-wrap items-center gap-2" aria-label="Generation controls">
    <button type="button" className="btn-outline" disabled={!busy || pausePending || pauseDisabled} onClick={onPause} title="Stop generation and save progress">{pausePending ? 'Pausing…' : 'Pause'}</button>
    <button type="button" className="btn-outline" disabled={busy || pausePending || resumeDisabled} onClick={onResume} title="Continue the saved reply or unanswered request in a new model request">Resume</button>
    <button type="submit" className="btn-primary" disabled={busy || pausePending || sendDisabled}>{busy ? 'Generating…' : sendLabel}</button>
  </div>
}
