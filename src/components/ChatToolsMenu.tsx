'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  BarChart3,
  Database,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  Wand2,
  X,
} from 'lucide-react'
import { DOCUMENT_EXTENSIONS, IMAGE_MIME_TYPES, TEXT_FILE_EXTENSIONS } from '@/lib/chat-attachments'
import { StaggeredDropdown } from '@/components/motion/controls/StaggeredDropdown'

export interface ActiveChatTool {
  id: string
  label: string
  promptPrefix: string
}

interface ChatToolItem {
  id: string
  category: 'Attach' | 'Create' | 'Research' | 'Work'
  label: string
  description: string
  icon: typeof ImageIcon
  href?: string
  inlinePrefix?: string
  attachKind?: 'file' | 'image' | 'video'
}

// Temporarily hide standalone AI Studio link during Chat Prompt Engineering consolidation evaluation.
const SHOW_STANDALONE_AI_STUDIO_NAV = true

const CHAT_TOOLS: ChatToolItem[] = [
  { id: 'attach-file', category: 'Attach', label: 'Attach File', description: 'Documents, PDFs, spreadsheets, or code', icon: Paperclip, attachKind: 'file' },
  { id: 'attach-image', category: 'Attach', label: 'Attach Image', description: 'Upload PNG, JPEG, or WebP for vision models', icon: ImageIcon, attachKind: 'image' },
  { id: 'attach-video', category: 'Attach', label: 'Attach Video', description: 'Upload MP4 clip (up to 4 MB / 30s)', icon: Video, attachKind: 'video' },
  { id: 'gen-image', category: 'Create', label: 'Generate Image', description: 'Generate an image inline in Chat (Z-Image / DALL-E)', icon: ImageIcon, inlinePrefix: 'Generate image: ' },
  { id: 'edit-image', category: 'Create', label: 'Edit Image', description: 'Crop, resize, color-grade & convert with Sharp', icon: SlidersHorizontal, href: '/workspace/image' },
  { id: 'create-diagram', category: 'Create', label: 'Create Diagram', description: 'Render a Mermaid flowchart, sequence, or graph', icon: Sparkles, inlinePrefix: 'Create a Mermaid diagram for: ' },
  { id: 'create-chart', category: 'Create', label: 'Create Chart', description: 'Render an interactive bar, line, or pie chart', icon: BarChart3, inlinePrefix: 'Create a chart using this data: ' },
  { id: 'image-search', category: 'Research', label: 'Image Search', description: 'Find source-attributed reference images', icon: Search, inlinePrefix: 'Find reference images of: ' },
  { id: 'web-search', category: 'Research', label: 'Web Search', description: 'Ground this chat turn with live web sources', icon: Globe, inlinePrefix: 'Search the web for current verified sources on: ' },
  { id: 'deep-research', category: 'Research', label: 'Deep Research', description: 'Multi-step cited research report & media', icon: Sparkles, href: '/workspace/research' },
  ...(SHOW_STANDALONE_AI_STUDIO_NAV
    ? [{ id: 'ai-studio', category: 'Work' as const, label: 'AI Studio', description: 'Optimize prompts, build workflows & orchestrate agents', icon: Wand2, href: '/workspace/ai-studio' }]
    : []),
  { id: 'data-lab', category: 'Work', label: 'Analyze Data', description: 'Analyze CSV/TSV/JSON, charts & SQL', icon: BarChart3, href: '/workspace/data-lab' },
  { id: 'knowledge', category: 'Work', label: 'Knowledge Base', description: 'Query uploaded docs with Hybrid RAG', icon: Database, href: '/workspace/knowledge' },
  { id: 'projects', category: 'Work', label: 'Project Context', description: 'Open projects & OMNI Canvas', icon: FolderKanban, href: '/workspace/projects' },
]

export function ChatToolsMenu({
  disabled,
  imageEnabled = true,
  videoEnabled = false,
  onFiles,
  activeTool,
  onSelectInlineTool,
  onClearInlineTool,
}: {
  disabled?: boolean
  imageEnabled?: boolean
  videoEnabled?: boolean
  onFiles?: (files: File[]) => void
  activeTool: ActiveChatTool | null
  onSelectInlineTool: (tool: ActiveChatTool) => void
  onClearInlineTool: () => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)

  function handlePicked(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length && onFiles) onFiles(files)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClick)
    }
  }, [open])

  const filtered = CHAT_TOOLS.filter((t) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return t.label.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)
  })

  const categories = (['Attach', 'Create', 'Research', 'Work'] as const).filter((cat) =>
    (cat !== 'Attach' || Boolean(onFiles)) && filtered.some((t) => t.category === cat),
  )

  return (
    <div ref={menuRef} className="relative flex items-center gap-1.5">
      {onFiles && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={[...TEXT_FILE_EXTENSIONS, ...DOCUMENT_EXTENSIONS].map((ext) => `.${ext}`).join(',')}
            hidden
            aria-label="Choose documents, spreadsheets, presentations, or text files"
            onChange={(e) => handlePicked(e.currentTarget)}
            disabled={disabled}
          />
          <input
            ref={imageInputRef}
            type="file"
            multiple
            accept={IMAGE_MIME_TYPES.join(',')}
            hidden
            aria-label="Choose images"
            onChange={(e) => handlePicked(e.currentTarget)}
            disabled={disabled || !imageEnabled}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept=".mp4,video/mp4"
            hidden
            aria-label="Choose a video"
            onChange={(e) => handlePicked(e.currentTarget)}
            disabled={disabled || !videoEnabled}
          />
        </>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-label="Open Chat Tools Menu"
        title="Add & Tools"
        aria-expanded={open}
        data-motion-id="MOTION-0126"
        className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 ${
          open
            ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] ring-2 ring-[var(--ds-accent-soft)]'
            : 'border-[var(--ds-line)] bg-[var(--ds-panel-2)] text-[var(--ds-text-2)] hover:border-[var(--ds-line-strong)] hover:text-[var(--ds-text)]'
        }`}
      >
        <Plus className={`h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${open ? 'rotate-45 scale-110' : 'rotate-0 scale-100'}`} />
      </button>

      {activeTool && (
        <span
          data-motion-id="MOTION-000443"
          data-motion-tier="S"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ds-accent)]/30 bg-[var(--ds-accent-soft)] px-2.5 text-[11px] font-medium text-[var(--ds-accent)] animate-[omniChipPop_200ms_cubic-bezier(0.34,1.56,0.64,1)_both]"
        >
          <span>{activeTool.label}</span>
          <button
            type="button"
            onClick={onClearInlineTool}
            aria-label="Clear active tool"
            className="cursor-pointer rounded p-0.5 transition-colors hover:bg-[var(--ds-accent)]/15"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}

      <StaggeredDropdown
        open={open}
        onClose={() => setOpen(false)}
        className="absolute bottom-11 left-0 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--ds-line-strong)] bg-[var(--ds-panel)] p-3 shadow-[var(--ds-shadow-lg)]"
      >
        <div role="dialog" aria-label="Chat Tools Menu">
          <div className="relative mb-2.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ds-text-3)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools…"
              autoFocus
              className="h-8 w-full rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel-2)] pl-8 pr-2.5 text-xs text-[var(--ds-text)] outline-none placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-accent)]"
            />
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {categories.map((cat) => (
              <div key={cat}>
                <p className="mb-1 px-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ds-text-3)]">
                  {cat}
                </p>
                <div className="space-y-0.5">
                  {filtered
                    .filter((t) => t.category === cat)
                    .map((tool) => {
                      const Icon = tool.icon
                      const toolDisabled =
                        (tool.attachKind === 'image' && !imageEnabled) ||
                        (tool.attachKind === 'video' && !videoEnabled)
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          disabled={toolDisabled}
                          onClick={() => {
                            setOpen(false)
                            if (tool.attachKind === 'file') {
                              fileInputRef.current?.click()
                            } else if (tool.attachKind === 'image') {
                              imageInputRef.current?.click()
                            } else if (tool.attachKind === 'video') {
                              videoInputRef.current?.click()
                            } else if (tool.inlinePrefix) {
                              onSelectInlineTool({ id: tool.id, label: tool.label, promptPrefix: tool.inlinePrefix })
                            } else if (tool.href) {
                              router.push(tool.href)
                            }
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[var(--ds-panel-2)] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ds-accent)]" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--ds-text)]">{tool.label}</p>
                            <p className="truncate text-[11px] text-[var(--ds-text-2)]">{tool.description}</p>
                          </div>
                        </button>
                      )
                    })}
                </div>
              </div>
            ))}
            {categories.length === 0 && (
              <p className="py-4 text-center text-xs text-[var(--ds-text-3)]">No matching tools.</p>
            )}
          </div>
        </div>
      </StaggeredDropdown>
    </div>
  )
}
