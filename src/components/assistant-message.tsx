'use client'

import { useState } from 'react'
import ChatMarkdown from '@/components/chat-markdown'
import { Button } from './ui/button'
import { ClipboardIcon, ArrowPathIcon } from '@heroicons/react/24/outline'

interface AssistantMessageProps {
  content: string
  modelName?: string
  isComplete: boolean
  onRegenerate?: () => void
}

export function AssistantMessage({ content, modelName, isComplete, onRegenerate }: AssistantMessageProps) {
  const [copied, setCopied] = useState(false)

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <article className="mr-auto max-w-[90%] rounded-2xl border border-border bg-sidebar px-4 py-3 text-sm leading-7 text-foreground shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
          {modelName || 'Assistant'}{!isComplete && ' · Thinking…'}
        </p>
        {isComplete && (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={copyToClipboard} title="Copy response">
              <ClipboardIcon className="h-3.5 w-3.5" />
            </Button>
            {onRegenerate && (
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={onRegenerate} title="Regenerate">
                <ArrowPathIcon className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {content ? <ChatMarkdown content={content} /> : <span className="text-text-secondary italic">Generating...</span>}
      </div>
    </article>
  )
}
