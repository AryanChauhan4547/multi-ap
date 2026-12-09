import { NextResponse } from 'next/server';
import { getPrisma } from '@/lib/prisma';

export async function GET() {
  const db = getPrisma();
  const user = await db.user.findUnique({
    where: { email: 'ask@gmail.com' },
    select: { id: true, email: true, emailVerified: true, isActive: true, role: true, passwordHash: true },
  });
  return NextResponse.json({ user: { ...user, passwordHash: user?.passwordHash ? 'SET' : null } });
}
