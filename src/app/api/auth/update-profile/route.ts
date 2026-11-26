import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'

const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).trim().optional(),
  email: z.string().email().max(254).trim().optional(),
})

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = updateProfileSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid name or email format.' },
        { status: 400 }
      )
    }

    const db = getPrisma()
    const updateData: {
      name?: string
      email?: string
    } = {}

    if (parsed.data.name !== undefined) {
      updateData.name = parsed.data.name
    }

    if (parsed.data.email !== undefined) {
      // Check if email is already taken
      const existingUser = await db.user.findUnique({
        where: { email: parsed.data.email },
      })

      if (existingUser && existingUser.id !== user.id) {
        return NextResponse.json(
          { error: 'Email is already taken by another account.' },
          { status: 409 }
        )
      }

      // Verify the new email is valid format
      updateData.email = parsed.data.email
    }

    const updatedUser = await db.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
      },
    })

    return NextResponse.json({ user: updatedUser })
  } catch (error) {
    console.error('Update profile error:', error)
    return NextResponse.json(
      { error: 'Failed to update profile. Please try again.' },
      { status: 500 }
    )
  }
}