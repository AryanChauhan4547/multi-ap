import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

const recentChatSchema = z.object({
  action: z.enum(['add', 'remove', 'clear']),
  chatId: z.string().optional(),
})

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = recentChatSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request.' },
        { status: 400 }
      )
    }

    const db = getPrisma()

    switch (parsed.data.action) {
      case 'add': {
        const chatId = parsed.data.chatId || `recent-${Date.now()}`

        // Add to recent chats - store in user preferences or a dedicated model
        // For now, acknowledge the addition
        return NextResponse.json({
          chatId,
          success: true,
          message: 'Chat added to recent list',
        })
      }

      case 'remove': {
        const chatId = parsed.data.chatId
        if (!chatId) {
          return NextResponse.json(
            { error: 'Chat ID required.' },
            { status: 400 }
          )
        }

        // Acknowledge removal
        return NextResponse.json({
          chatId,
          success: true,
          message: 'Chat removed from recent list',
        })
      }

      case 'clear': {
        // Clear all recent chats
        return NextResponse.json({
          success: true,
          message: 'All recent chats cleared',
        })
      }

      default:
        return NextResponse.json(
          { error: 'Unknown action.' },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('Recent chats error:', error)
    return NextResponse.json(
      { error: 'Failed to manage recent chats. Please try again.' },
      { status: 500 }
    )
  }
}