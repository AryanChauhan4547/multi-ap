'use client'

import { ClipboardEvent, FormEvent, KeyboardEvent, useRef, useState } from 'react'
import { AttachmentButtons, AttachmentCards, type DisplayAttachment } from '@/components/chat-attachments'
import { type ChatAttachment, MAX_MESSAGE_CHARS } from '@/lib/chat-attachments'
import ChatGenerationControls from '@/components/chat-generation-controls'

interface ChatComposerProps {
  prompt: string
  setPrompt: (p: string) => void
  attachments: ChatAttachment[]
  setAttachments: React.Dispatch<React.SetStateAction<ChatAttachment[]>>
  busy: boolean
  recommending: boolean
  pausePending: boolean
  onSend: (event?: FormEvent<HTMLFormElement>, explicitModelId?: string, continuation?: any) => void
  onPause: () => void
  onResume: () => void
  modelId: string
  selectedNeedsConsent: boolean
  trainingConsent: boolean
  setTrainingConsent: (b: boolean) => void
  imageEnabled: boolean
  onFiles: (files: File[]) => void
  onKeyDown: (e: KeyboardEvent<HTMLFormElement>) => void
  onPaste: (e: ClipboardEvent<HTMLFormElement>) => void
  onDragOver: (e: React.DragEvent<HTMLFormElement>) => void
  onDragLeave: (e: React.DragEvent<HTMLFormElement>) => void
  onDrop: (e: React.DragEvent<HTMLFormElement>) => void
  dragging: boolean
}

export function ChatComposer({
  prompt,
  setPrompt,
  attachments,
  setAttachments,
  busy,
  recommending,
  pausePending,
  onSend,
  onPause,
  onResume,
  modelId,
  selectedNeedsConsent,
  trainingConsent,
  setTrainingConsent,
  imageEnabled,
  onFiles,
  onKeyDown,
  onPaste,
  onDragOver,
  onDragLeave,
  onDrop,
  dragging,
}: ChatComposerProps) {
  const [readingFiles, setReadingFiles] = useState(false)
  const [fileProgress, setFileProgress] = useState('')
  const filesAbortRef = useRef<AbortController | null>(null)

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSend(e) }}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border bg-[var(--background)] p-3 focus-within:ring-2 focus-within:ring-[var(--primary)]/30 ${dragging ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30' : 'border-[var(--border)]'}`}
    >
      {!!attachments.length && (
        <AttachmentCards
          attachments={attachments as DisplayAttachment[]}
          onRemove={(idx) => setAttachments((cur: ChatAttachment[]) => cur.filter((_, i: number) => i !== idx))}
          disabled={busy || recommending || readingFiles}
        />
      )}
      <textarea
        className="min-h-24 w-full resize-y bg-transparent px-2 py-1 text-sm leading-6 outline-none placeholder:text-[var(--text-secondary)]"
        placeholder={!modelId ? 'Select a model…' : 'Message OmniAI Studio…'}
        value={prompt}
        onChange={(e) => { setPrompt(e.target.value) }}
        maxLength={MAX_MESSAGE_CHARS}
        disabled={busy || recommending}
        aria-label="Message"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AttachmentButtons
            disabled={busy || recommending || readingFiles}
            imageEnabled={imageEnabled}
            onFiles={onFiles}
          />
          <span className="text-[10px] text-[var(--text-secondary)]">
            {readingFiles ? 'Reading files…' : 'Enter to send · Shift+Enter for newline'}
          </span>
        </div>
        <ChatGenerationControls
          busy={busy}
          pausePending={pausePending}
          pauseDisabled={recommending || readingFiles}
          resumeDisabled={false}
          sendDisabled={!modelId || (selectedNeedsConsent && !trainingConsent) || (!prompt.trim() && !attachments.length) || recommending || readingFiles}
          sendLabel={recommending ? 'Choosing model…' : 'Send'}
          onPause={onPause}
          onResume={onResume}
        />
      </div>
      <div className="flex items-center justify-between px-2 text-[10px] text-[var(--text-secondary)]">
        <span>PDF·Word·PowerPoint·Excel·OpenDocument·RTF·EPUB·Text/code</span>
        <span aria-live="polite">{prompt.length.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()} characters</span>
      </div>
      {readingFiles && (
        <div className="flex items-center justify-between px-2 text-xs text-[var(--primary)]">
          <p role="status">{fileProgress}</p>
          <button type="button" onClick={() => filesAbortRef.current?.abort()} className="underline">Cancel</button>
        </div>
      )}
    </form>
  )
}