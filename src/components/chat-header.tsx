'use client'

import Link from 'next/link'
import { Button } from './ui/button'

interface ChatHeaderProps {
  onNewChat: () => void
  title?: string
}

export function ChatHeader({ onNewChat, title = 'New chat' }: ChatHeaderProps) {
  return (
    <header className="flex min-h-[64px] items-center justify-between gap-3 border-b border-border bg-sidebar px-4 sm:px-7">
      <div className="flex items-center gap-3">
        <Link href="/workspace" className="text-sm font-medium text-primary hover:underline">
          ← Workspace
        </Link>
        <span className="h-5 w-px bg-border" />
        <h1 className="text-sm font-semibold truncate max-w-[200px] sm:max-w-md">
          {title}
        </h1>
      </div>
      <Button variant="outline" size="sm" onClick={onNewChat}>
        New conversation
      </Button>
    </header>
  )
}
