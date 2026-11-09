'use client'

import { AttachmentCards, type DisplayAttachment } from '@/components/chat-attachments'

interface UserMessageProps {
  content: string
  attachments?: DisplayAttachment[]
}

export function UserMessage({ content, attachments }: UserMessageProps) {
  return (
    <article className="ml-auto max-w-[85%] rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm leading-7 text-foreground shadow-sm">
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
        You
      </p>
      <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {content}
      </div>
      {!!attachments?.length && (
        <div className="mt-3">
          <AttachmentCards attachments={attachments} />
        </div>
      )}
    </article>
  )
}
