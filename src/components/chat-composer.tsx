'use client'

import { ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import { Paperclip } from 'lucide-react'
import { AttachmentCards, type DisplayAttachment } from '@/components/chat-attachments'
import { type ChatAttachment, MAX_MESSAGE_CHARS } from '@/lib/chat-attachments'
import { VoiceInput } from '@/components/VoiceInput'
import ChatGenerationControls from '@/components/chat-generation-controls'
import { ChatToolsMenu, type ActiveChatTool } from '@/components/ChatToolsMenu'
import { InlineAutoEnhance } from '@/components/prompt-intelligence/InlineAutoEnhance'
import { usePresenceState } from '@/lib/motion/presence'
import { useMotion } from '@/providers/MotionProvider'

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
  const { effectiveQuality } = useMotion()
  const [activeTool, setActiveTool] = useState<ActiveChatTool | null>(null)
  const [modelPulseKey, setModelPulseKey] = useState(0)
  const prevModelIdRef = useRef(modelId)
  const dropPresence = usePresenceState(dragging, 180)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (prevModelIdRef.current !== modelId && modelId) {
      prevModelIdRef.current = modelId
      if (effectiveQuality !== 'static') {
        const raf = window.requestAnimationFrame(() => setModelPulseKey((k) => k + 1))
        return () => window.cancelAnimationFrame(raf)
      }
    }
    prevModelIdRef.current = modelId
  }, [effectiveQuality, modelId])

  useEffect(() => {
    if (effectiveQuality === 'static') return
    const onSwitched = () => setModelPulseKey((k) => k + 1)
    window.addEventListener('omni:model-switched', onSwitched)
    return () => window.removeEventListener('omni:model-switched', onSwitched)
  }, [effectiveQuality])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 208)}px`
  }, [prompt])

  return (
    <div
      data-motion-id="MOTION-000410"
      data-motion-tier="S"
      className="mx-auto w-full max-w-3xl"
    >
      <form
        data-motion-id="MOTION-000409"
        data-motion-tier="S+"
        onSubmit={(e) => {
          e.preventDefault()
          setActiveTool(null)
          onSend(e)
        }}
        onKeyDown={(e) => {
          if (
            e.target instanceof HTMLTextAreaElement &&
            e.key === 'Enter' &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing
          ) {
            setActiveTool(null)
          }
          onKeyDown(e)
        }}
        onPaste={onPaste}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            textareaRef.current?.focus()
          }
        }}
        className={`relative flex flex-col overflow-hidden rounded-2xl border bg-[var(--ds-panel)] shadow-[var(--ds-shadow-sm)] transition-all duration-150 focus-within:border-[var(--ds-accent)]/70 focus-within:ring-2 focus-within:ring-[var(--ds-accent-soft)] ${
          dragging
            ? 'border-[var(--ds-accent)] ring-2 ring-[var(--ds-accent-soft)]'
            : 'border-[var(--ds-line-strong)] hover:border-[var(--ds-line-strong)]'
        }`}
      >
        {/* MOTION-0134: Coordinated optical spectral sweep across composer on model switch */}
        {modelPulseKey > 0 && effectiveQuality !== 'static' && (
          <div
            key={modelPulseKey}
            data-motion-id="MOTION-0134"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] omni-spectral-sweep"
          />
        )}

        {dropPresence.rendered && (
          <div
            data-motion-id="MOTION-0136"
            data-state={dropPresence.phase}
            className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-[var(--ds-panel)]/90 backdrop-blur-[3px] transition-all duration-180 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              dropPresence.phase === 'entered' ? 'scale-100 opacity-100' : 'scale-[0.97] opacity-0'
            }`}
          >
            <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] px-4 py-2 text-xs font-medium text-[var(--ds-accent)]">
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              <span>Drop files, images, or MP4 clips to attach</span>
            </div>
          </div>
        )}

        {!!attachments.length && (
          <div className="border-b border-[var(--ds-line-subtle)] px-3.5 pt-3 pb-2.5">
            <AttachmentCards
              attachments={attachments as DisplayAttachment[]}
              onRemove={(idx) =>
                setAttachments((cur: ChatAttachment[]) => cur.filter((_, i: number) => i !== idx))
              }
              disabled={busy || recommending || readingFiles}
            />
          </div>
        )}

        <textarea
          ref={textareaRef}
          className="min-h-[52px] max-h-52 w-full resize-none bg-transparent px-4 pt-3.5 pb-1.5 text-[15px] leading-6 text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)] disabled:cursor-not-allowed disabled:opacity-60"
          placeholder={!modelId ? 'Select a model…' : 'Message OmniAI…'}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value)
          }}
          maxLength={MAX_MESSAGE_CHARS}
          disabled={busy || recommending || readingFiles}
          aria-label="Message"
          aria-describedby="chat-composer-help"
          rows={1}
        />

        <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5 pt-1.5 sm:flex-nowrap sm:gap-2">
          <div className="flex shrink-0 items-center gap-1.5">
            <ChatToolsMenu
              disabled={busy || recommending || readingFiles}
              imageEnabled={imageEnabled}
              videoEnabled={videoEnabled}
              onFiles={onFiles}
              activeTool={activeTool}
              onSelectInlineTool={(tool) => {
                setActiveTool(tool)
                if (!prompt.startsWith(tool.promptPrefix)) {
                  setPrompt(tool.promptPrefix + prompt)
                }
                textareaRef.current?.focus()
              }}
              onClearInlineTool={() => {
                if (activeTool && prompt.startsWith(activeTool.promptPrefix)) {
                  setPrompt(prompt.slice(activeTool.promptPrefix.length))
                }
                setActiveTool(null)
                textareaRef.current?.focus()
              }}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {modelControls}
            <InlineAutoEnhance
              value={prompt}
              onApply={setPrompt}
              workspace="chat"
              compact
              disabled={busy || recommending || readingFiles}
            />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <VoiceInput onTranscript={onTranscript} disabled={busy || recommending || readingFiles} />
            <ChatGenerationControls
              busy={busy}
              sendDisabled={
                !modelId ||
                (selectedNeedsConsent && !trainingConsent) ||
                (!prompt.trim() && !attachments.length) ||
                recommending ||
                readingFiles
              }
              sendLabel={recommending ? 'Choosing model…' : 'Send'}
            />
          </div>
        </div>

        {prompt.length >= MAX_MESSAGE_CHARS * 0.85 && (
          <p className="px-4 pb-2.5 text-right font-mono text-[11px] tabular-nums text-[var(--ds-text-3)]">
            {prompt.length.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()} characters
          </p>
        )}
      </form>

      <p id="chat-composer-help" className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-[var(--ds-text-3)]">
        <span className="hidden sm:inline">
          <kbd className="omni-kbd rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]">
            Enter
          </kbd>{' '}
          to send
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="hidden sm:inline">
          <kbd className="omni-kbd rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]">
            Shift
          </kbd>{' '}
          +{' '}
          <kbd className="omni-kbd rounded border border-[var(--ds-line)] bg-[var(--ds-panel)] px-1.5 py-0.5 text-[10px] text-[var(--ds-text-2)]">
            Enter
          </kbd>{' '}
          for new line
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="font-medium text-[var(--ds-text-2)]">Developed by Aryan Chauhan</span>
      </p>
    </div>
  )
}
