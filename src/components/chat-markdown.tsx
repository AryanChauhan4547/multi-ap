'use client'

import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { MermaidCard } from '@/components/MermaidCard'
import { ChatChartCard } from '@/components/ChatChartCard'

function searchImageUrl(value: string | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return undefined
    if (/^(?:localhost\.?$|127\.|10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|192\.168\.|169\.254\.|0\.|\[)/i.test(url.hostname)) return undefined
    url.hash = ''
    return url.href
  } catch {
    return undefined
  }
}

function SearchImageTile({ title, preview, original }: { title: string; preview: string; original?: string }) {
  const [src, setSrc] = useState<string | undefined>(preview)
  if (!src) return null

  return (
    <figure className="min-w-0 overflow-hidden rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt={title}
        src={src}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setSrc(src === original ? undefined : original)}
        className="aspect-[4/3] w-full object-contain"
      />
    </figure>
  )
}

function getSearchImages(content: string) {
  const seen = new Set<string>()
  const images: Array<{ title: string; preview: string; original?: string }> = []
  for (const line of content.trim().split(/\n+/)) {
    const match = /^!\[([^\]]*)\]\(<?(https:\/\/[^\s>]+)>?(?: "(https:\/\/[^"]+)")?\)$/.exec(line.trim())
    const preview = searchImageUrl(match?.[2])
    if (!match || !preview) return []
    const original = searchImageUrl(match[3])
    if (seen.has(preview) || (original && seen.has(original))) continue
    seen.add(preview)
    if (original) seen.add(original)
    images.push({ title: match[1] || 'Image result', preview, original })
  }
  return images
}

/** Renders Markdown, KaTeX math, Mermaid diagrams, structured Charts, and safe generated/attributed images. */
export default function ChatMarkdown({ content, isStreaming = false }: { content: string; isStreaming?: boolean }) {
  const [imageSort, setImageSort] = useState('relevance')
  const images = isStreaming ? [] : getSearchImages(content)
  if (images.length) {
    const sortedImages = imageSort === 'title'
      ? [...images].sort((a, b) => a.title.localeCompare(b.title))
      : images
    return (
      <section aria-label="Image results">
        {images.length > 1 && (
          <label className="mb-3 flex items-center justify-end gap-2 text-xs text-[var(--omni-text-muted)]">
            Sort by
            <select
              value={imageSort}
              onChange={(event) => setImageSort(event.target.value)}
              className="rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-2 py-1.5 text-[var(--omni-text)]"
            >
              <option value="relevance">Search order</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
        )}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-3">
          {sortedImages.map((image) => <SearchImageTile key={image.preview} {...image} />)}
        </div>
      </section>
    )
  }

  return (
    <div className="min-w-0 whitespace-normal text-[15px] leading-7 [overflow-wrap:anywhere] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        skipHtml
        components={{
          h1: ({ children }) => <h1 className="mb-3 mt-6 text-xl font-semibold tracking-tight">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-2.5 mt-5 text-lg font-semibold tracking-tight">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-2 mt-4 text-base font-semibold tracking-tight">{children}</h3>,
          h4: ({ children }) => <h4 className="mb-1.5 mt-3 text-sm font-semibold">{children}</h4>,
          p: ({ children }) => <p className="mb-3.5 leading-7">{children}</p>,
          ul: ({ children }) => <ul className="mb-3.5 ml-5 list-disc space-y-1.5 marker:text-[var(--omni-text-subtle)]">{children}</ul>,
          ol: ({ children, start }) => <ol start={start} className="mb-3.5 ml-5 list-decimal space-y-1.5 marker:text-[var(--omni-text-subtle)]">{children}</ol>,
          strong: ({ children }) => <strong className="font-semibold text-[var(--omni-text)]">{children}</strong>,
          blockquote: ({ children }) => (
            <blockquote className="my-4 rounded-lg border border-[var(--ds-line)] bg-[var(--ds-panel)] px-4 py-3 text-[var(--ds-text-2)]">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-5 border-[var(--omni-border)]" />,
          pre: ({ children }) => {
            const child = Array.isArray(children) ? children[0] : children
            if (
              child &&
              typeof child === 'object' &&
              'props' in child &&
              child.props &&
              typeof child.props === 'object'
            ) {
              const cls = String((child.props as { className?: string }).className ?? '')
              const rawCode = String((child.props as { children?: unknown }).children ?? '').replace(/\n$/, '')
              if (cls.includes('language-mermaid')) {
                return <MermaidCard code={rawCode} isStreaming={isStreaming} />
              }
              if (cls.includes('language-chart')) {
                return <ChatChartCard rawJson={rawCode} />
              }
            }
            return (
              <pre
                data-motion-id="MOTION-000351"
                className="omni-section-settle my-4 max-w-full overflow-x-auto rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-4 font-mono text-[13px] leading-6 shadow-xs transition-colors duration-150 hover:border-[var(--omni-border-strong)]"
              >
                {children}
              </pre>
            )
          },
          code: ({ children, className }) => (
            <code className={`rounded-md bg-[var(--omni-surface-2)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--omni-text)] ${className ?? ''}`}>
              {children}
            </code>
          ),
          table: ({ children }) => (
            <div
              data-motion-id="MOTION-000352"
              className="omni-card-stagger my-4 max-w-full overflow-x-auto rounded-xl border border-[var(--omni-border)]"
            >
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-t border-[var(--omni-border)] px-3.5 py-2.5 align-top">{children}</td>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--omni-accent)] underline decoration-[var(--omni-accent)]/40 underline-offset-4 transition-colors hover:decoration-[var(--omni-accent)]"
            >
              {children}
            </a>
          ),
          img: ({ src, alt }) => {
            let safeSrc: string | null = null
            if (typeof src === 'string') {
              if (src.startsWith('data:image/') || src.startsWith('/api/')) {
                safeSrc = src
              } else {
                try {
                  const url = new URL(src)
                  const hostname = url.hostname.toLowerCase()
                  // Block private/local IPs to prevent SSRF
                  const blocked = [
                    /^127\./, /^::1$/, /^localhost$/i,
                    /^10\./, /^172\.(1[6-9]|2[0-9]|3[0-1])\./, /^192\.168\./,
                    /^169\.254\./, /^0\.0\.0\.0$/
                  ]
                  const isBlocked = blocked.some(r => r.test(hostname))
                  // Only allow HTTPS for external images
                  if (!isBlocked && url.protocol === 'https:' && !url.username && !url.password) {
                    safeSrc = src
                  }
                } catch {}
              }
            }
            if (!safeSrc) {
              return <span className="text-[var(--omni-text-muted)]">[Image{alt ? `: ${alt}` : ''}]</span>
            }
            return (
              <figure className="my-3 overflow-hidden rounded-2xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={safeSrc} alt={alt || 'Generated visual'} loading="lazy" decoding="async" className="max-h-96 w-auto rounded-xl object-contain" />
                <figcaption className="mt-2 px-1 text-xs text-[var(--omni-text-muted)]">
                  {alt || 'Visual'}
                </figcaption>
              </figure>
            )
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
