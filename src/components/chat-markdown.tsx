'use client'

import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** No raw HTML or automatically loaded remote images from model-generated content. */
export default function ChatMarkdown({ content }: { content: string }) {
  return <div className="min-w-0 whitespace-normal [overflow-wrap:anywhere] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
    <Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
      h1: ({ children }) => <h1 className="mb-4 mt-6 text-2xl font-bold leading-tight">{children}</h1>,
      h2: ({ children }) => <h2 className="mb-3 mt-6 text-xl font-semibold leading-snug">{children}</h2>,
      h3: ({ children }) => <h3 className="mb-2 mt-5 text-lg font-semibold leading-snug">{children}</h3>,
      h4: ({ children }) => <h4 className="mb-2 mt-4 font-semibold">{children}</h4>,
      p: ({ children }) => <p className="mb-4 leading-7">{children}</p>,
      ul: ({ children }) => <ul className="mb-4 ml-5 list-disc space-y-1">{children}</ul>,
      ol: ({ children, start }) => <ol start={start} className="mb-4 ml-5 list-decimal space-y-1">{children}</ol>,
      strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
      blockquote: ({ children }) => <blockquote className="my-4 border-l-4 border-[var(--primary)]/40 pl-4 text-[var(--text-secondary)]">{children}</blockquote>,
      hr: () => <hr className="my-5 border-[var(--border)]" />,
      pre: ({ children }) => <pre className="my-4 max-w-full overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 text-xs leading-6">{children}</pre>,
      code: ({ children, className }) => <code className={`rounded bg-[var(--background)] px-1 py-0.5 font-mono text-[0.9em] ${className ?? ''}`}>{children}</code>,
      table: ({ children }) => <div className="my-4 max-w-full overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{children}</table></div>,
      th: ({ children }) => <th className="border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-semibold">{children}</th>,
      td: ({ children }) => <td className="border border-[var(--border)] px-3 py-2 align-top">{children}</td>,
      a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-[var(--primary)] underline underline-offset-2">{children}</a>,
      img: ({ alt }) => <span className="text-[var(--text-secondary)]">[Image{alt ? `: ${alt}` : ''}]</span>,
    }}>{content}</Markdown>
  </div>
}
