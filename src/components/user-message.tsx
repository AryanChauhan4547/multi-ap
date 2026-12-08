'use client'

import { AttachmentCards, type DisplayAttachment } from '@/components/chat-attachments'

interface UserMessageProps {
  content: string
  attachments?: DisplayAttachment[]
}

export function UserMessage({ content, attachments }: UserMessageProps) {
  return (
    <article
      data-motion-id="MOTION-000278"
      className="omni-tab-enter ml-auto max-w-[88%] rounded-xl rounded-br-sm border border-[var(--ds-line)] bg-[var(--ds-panel-2)] px-4 py-3 text-[15px] leading-relaxed text-[var(--ds-text)] sm:max-w-[78%]"
    >
      <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {content}
      </div>
      {!!attachments?.length && (
        <div className="mt-3 border-t border-[var(--ds-line)] pt-2.5">
          <AttachmentCards attachments={attachments} />
        </div>
      )}
    </article>
  )
}
