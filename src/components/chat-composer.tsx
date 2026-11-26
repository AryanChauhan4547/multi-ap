'use client'

import { ClipboardEvent, FormEvent, KeyboardEvent, type ReactNode } from 'react'
import { AttachmentButtons, AttachmentCards, type DisplayAttachment } from '@/components/chat-attachments'
import { type ChatAttachment, MAX_MESSAGE_CHARS } from '@/lib/chat-attachments'
import { VoiceInput } from '@/components/VoiceInput'
import ChatGenerationControls from '@/components/chat-generation-controls'

interface ChatComposerProps {
  modelControls: ReactNode
  onTranscript: (text: string) => void
  readingFiles: boolean
  prompt: string
  setPrompt: (p: string) => void
  attachments: ChatAttachment[]
  setAttachments: React.Dispatch<React.SetStateAction<ChatAttachment[]>>
  busy: boolean
  recommending: boolean
  onSend: (event: FormEvent<HTMLFormElement>) => void
  modelId: string
  selectedNeedsConsent: boolean
  trainingConsent: boolean
  videoEnabled: boolean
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
  modelControls,
  onTranscript,
  readingFiles,
  prompt,
  setPrompt,
  attachments,
  setAttachments,
  busy,
  recommending,
  onSend,
  modelId,
  selectedNeedsConsent,
  trainingConsent,
  videoEnabled,
  imageEnabled,
  onFiles,
  onKeyDown,
  onPaste,
  onDragOver,
  onDragLeave,
  onDrop,
  dragging,
}: ChatComposerProps) {
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSend(e) }}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`mx-auto flex max-w-3xl flex-col gap-2 rounded-2xl border bg-sidebar p-3 shadow-sm focus-within:border-primary/60 ${dragging ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30' : 'border-[var(--border)]'}`}
    >
      {!!attachments.length && (
        <AttachmentCards
          attachments={attachments as DisplayAttachment[]}
          onRemove={(idx) => setAttachments((cur: ChatAttachment[]) => cur.filter((_, i: number) => i !== idx))}
          disabled={busy || recommending || readingFiles}
        />
      )}
      <textarea
        className="min-h-14 max-h-48 w-full resize-none [field-sizing:content] bg-transparent px-1 py-1 text-[15px] leading-6 outline-none placeholder:text-[var(--text-secondary)]"
        placeholder={!modelId ? 'Select a model…' : 'Message OmniAI Studio…'}
        value={prompt}
        onChange={(e) => { setPrompt(e.target.value) }}
        maxLength={MAX_MESSAGE_CHARS}
        disabled={busy || recommending || readingFiles}
        aria-label="Message"
        aria-describedby="chat-composer-help"
        rows={2}
      />
      <div className="flex items-end gap-1.5 sm:gap-2">
        <div className="shrink-0">
          <AttachmentButtons
            disabled={busy || recommending || readingFiles}
            imageEnabled={imageEnabled}
            videoEnabled={videoEnabled}
            onFiles={onFiles}
          />
        </div>
        <div className="ml-auto min-w-0">{modelControls}</div>
        <VoiceInput onTranscript={onTranscript} disabled={busy || recommending || readingFiles} />
        <ChatGenerationControls
          busy={busy}
          sendDisabled={!modelId || (selectedNeedsConsent && !trainingConsent) || (!prompt.trim() && !attachments.length) || recommending || readingFiles}
          sendLabel={recommending ? 'Choosing model…' : 'Send'}
        />
      </div>
      <div id="chat-composer-help" className="sr-only">
        <span>Enter to send · Shift+Enter for a new line</span>

      </div>
      {prompt.length >= MAX_MESSAGE_CHARS * 0.9 && (
        <p className="text-right text-xs text-text-secondary">{prompt.length.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()} characters</p>
      )}
    </form>
  )
}