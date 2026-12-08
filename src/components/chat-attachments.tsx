'use client'

import { useRef } from 'react'
import { PaperClipIcon, PlusIcon, VideoCameraIcon, PhotoIcon, XMarkIcon, DocumentTextIcon } from '@heroicons/react/24/outline'
import { MAX_ATTACHMENT_BYTES, MAX_DOCUMENT_BYTES, MAX_VIDEO_BYTES, MAX_ATTACHMENTS, MAX_FILE_TEXT, TEXT_FILE_EXTENSIONS, DOCUMENT_EXTENSIONS, IMAGE_MIME_TYPES, type ChatAttachment } from '@/lib/chat-attachments'
import { useMotion } from '@/providers/MotionProvider'

export type DisplayAttachment = ChatAttachment | { kind: 'image' | 'video'; name: string; mimeType: string; url: string }

export async function readAttachmentFiles(files: File[], onProgress?: (message: string) => void, signal?: AbortSignal): Promise<ChatAttachment[]> {
  if (files.length > MAX_ATTACHMENTS) throw new Error('Attach up to ten files per message.')
  const attachments: ChatAttachment[] = []
  for (const file of files) {
    signal?.throwIfAborted()
    onProgress?.(`Reading ${file.name}…`)
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (DOCUMENT_EXTENSIONS.includes(extension)) {
      if (!file.size || file.size > MAX_DOCUMENT_BYTES) throw new Error(`${file.name}: documents must be nonempty and under 10 MB.`)
      const response = await fetch('/api/chat/documents', { method: 'POST', signal, headers: { 'x-file-name': encodeURIComponent(file.name), 'content-type': 'application/octet-stream' }, body: file })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(`${file.name}: ${result.error || 'Document reading failed.'}`)
      attachments.push(result.attachment as ChatAttachment)
      continue
    }
    const video = extension === 'mp4' && (!file.type || file.type === 'video/mp4')
    const limit = video ? MAX_VIDEO_BYTES : MAX_ATTACHMENT_BYTES
    if (!file.size || file.size > limit) throw new Error(`${file.name}: choose a nonempty file up to ${limit / 1_000_000} MB.`)
    if (video || IMAGE_MIME_TYPES.includes(file.type)) {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.readAsDataURL(file)
      })
      if (video) attachments.push({ kind: 'video', name: file.name, mimeType: 'video/mp4', data })
      else attachments.push({ kind: 'image', name: file.name, mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp', data })
      continue
    }
    if (!TEXT_FILE_EXTENSIONS.includes(extension)) throw new Error(`${file.name}: unsupported format. Use PDF, DOCX, PPTX, XLSX, OpenDocument, RTF, EPUB, images, or text/code files. Convert old DOC, PPT, and XLS to modern formats first.`)
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (!text.trim() || text.includes('\0') || text.length > MAX_FILE_TEXT) throw new Error(`${file.name}: use UTF-8 text with up to 200,000 characters.`)
    attachments.push({ kind: 'text', name: file.name, text })
  }
  return attachments
}

export function AttachmentCards({ attachments, onRemove, disabled }: { attachments: DisplayAttachment[]; onRemove?: (index: number) => void; disabled?: boolean }) {
  const { effectiveQuality } = useMotion()
  const isStatic = effectiveQuality === 'static'
  return (
    <div data-motion-id="MOTION-000222" className="flex flex-wrap gap-2.5" aria-label="Attached files">
      {attachments.map((item, index) => (
        <div
          key={`${index}-${item.name}`}
          style={
            !isStatic
              ? {
                  animation: 'omniChipPop 220ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                  animationDelay: `${Math.min(index, 8) * 35}ms`,
                }
              : undefined
          }
          className={`omni-card group relative flex max-w-full items-center gap-3 bg-[var(--omni-surface-2)] p-2 pr-3 ${
            !isStatic
              ? 'transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm'
              : ''
          }`}
        >
          {item.kind === 'image' ? (
            // Private data and authenticated URLs must not pass through a public image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={'url' in item ? item.url : `data:${item.mimeType};base64,${item.data}`}
              alt={item.name}
              className="h-14 w-14 shrink-0 rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] object-cover"
            />
          ) : item.kind === 'video' ? (
            <video
              controls
              preload="metadata"
              aria-label={item.name}
              src={'url' in item ? item.url : `data:video/mp4;base64,${item.data}`}
              className="w-36 max-w-full rounded-lg border border-[var(--omni-border)] bg-black"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] text-[var(--omni-accent)]">
              <DocumentTextIcon className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <p className="max-w-44 truncate text-xs font-medium text-[var(--omni-text)]" title={item.name}>
              {item.name}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--omni-text-muted)]">
              {item.kind !== 'text'
                ? item.kind === 'image'
                  ? 'Image'
                  : 'MP4 video'
                : `${item.name.split('.').pop()?.toUpperCase()} · ${item.text.length.toLocaleString()} characters`}
            </p>
            {item.kind === 'text' && (
              <details className="mt-1 text-[11px]">
                <summary className="cursor-pointer font-medium text-[var(--omni-accent)] hover:text-[var(--omni-accent-hover)] focus-visible:outline-none focus-visible:underline">
                  Preview text
                </summary>
                <pre className="mt-2 max-h-40 max-w-64 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface)] p-2 font-mono text-[11px] leading-5 text-[var(--omni-text-muted)]">
                  {item.text.slice(0, 2000)}
                  {item.text.length > 2000 ? '\n… Preview only; all extracted text is attached.' : ''}
                </pre>
              </details>
            )}
          </div>
          {onRemove && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemove(index)}
              className={`rounded-lg p-1 text-[var(--omni-text-subtle)] transition-[transform,background-color,color] duration-150 hover:bg-[var(--omni-surface-3)] hover:text-[var(--omni-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] disabled:pointer-events-none disabled:opacity-45 ${
                !isStatic ? 'hover:scale-105 active:scale-90' : ''
              }`}
              aria-label={`Remove ${item.name}`}
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

export function AttachmentButtons({ disabled, imageEnabled, videoEnabled, onFiles }: { disabled: boolean; imageEnabled: boolean; videoEnabled: boolean; onFiles: (files: File[]) => void }) {
  const menu = useRef<HTMLDetailsElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const videoInput = useRef<HTMLInputElement>(null)
  function picked(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length) onFiles(files)
  }
  return (
    <div className="relative">
      <input ref={fileInput} type="file" multiple accept={[...TEXT_FILE_EXTENSIONS, ...DOCUMENT_EXTENSIONS].map((ext) => `.${ext}`).join(',')} hidden aria-label="Choose documents, spreadsheets, presentations, or text files" onChange={(event) => picked(event.currentTarget)} disabled={disabled} />
      <input ref={imageInput} type="file" multiple accept={IMAGE_MIME_TYPES.join(',')} hidden aria-label="Choose images" onChange={(event) => picked(event.currentTarget)} disabled={disabled || !imageEnabled} />
      <input ref={videoInput} type="file" accept=".mp4,video/mp4" hidden aria-label="Choose a video" onChange={(event) => picked(event.currentTarget)} disabled={disabled || !videoEnabled} />
      <details
        ref={menu}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menu.current) {
            menu.current.open = false
            menu.current.querySelector('summary')?.focus()
          }
        }}
      >
        <summary
          title="Add to chat"
          className="inline-flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-xl border border-transparent text-[var(--omni-text-muted)] transition-colors hover:border-[var(--omni-border)] hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] [&::-webkit-details-marker]:hidden"
        >
          <PlusIcon className="h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Add to chat</span>
        </summary>
        <div className="omni-card omni-animate-in-fast absolute bottom-full left-0 z-30 mb-2 grid w-52 gap-1 p-1.5 text-sm shadow-[var(--omni-shadow-lg)]">
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--omni-text)] transition-colors hover:bg-[var(--omni-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] disabled:pointer-events-none disabled:opacity-45"
            disabled={disabled}
            onClick={() => { fileInput.current?.click(); if (menu.current) menu.current.open = false }}
          >
            <PaperClipIcon className="h-4 w-4 text-[var(--omni-text-muted)]" aria-hidden="true" /> Attach files
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--omni-text)] transition-colors hover:bg-[var(--omni-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] disabled:pointer-events-none disabled:opacity-45"
            disabled={disabled || !imageEnabled}
            title={imageEnabled ? 'Attach an image' : 'Select Gemini for image chat'}
            onClick={() => { imageInput.current?.click(); if (menu.current) menu.current.open = false }}
          >
            <PhotoIcon className="h-4 w-4 text-[var(--omni-text-muted)]" aria-hidden="true" /> Attach images
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--omni-text)] transition-colors hover:bg-[var(--omni-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] disabled:pointer-events-none disabled:opacity-45"
            disabled={disabled || !videoEnabled}
            title={videoEnabled ? 'MP4, up to 4 MB and 30 seconds. Chat uses Gemini for video.' : 'Video attachments require an available Gemini model.'}
            onClick={() => { videoInput.current?.click(); if (menu.current) menu.current.open = false }}
          >
            <VideoCameraIcon className="h-4 w-4 text-[var(--omni-text-muted)]" aria-hidden="true" /> Attach video
          </button>
        </div>
      </details>
    </div>
  )
}
