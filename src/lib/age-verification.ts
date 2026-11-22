import { getPrisma } from '@/lib/prisma'
import { AccessPrincipal } from '@/lib/access-control'

export interface AgeConsentData {
  purpose: 'research' | 'educational' | 'personal'
  ipHash: string
  userAgent: string
}

export async function verifyAgeConsent(userId: string, data: AgeConsentData) {
  const prisma = getPrisma()
  const now = new Date()

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        ageVerified: true,
        ageVerifiedAt: now,
        ageConsentGiven: true,
        ageConsentAt: now,
        ageConsentPurpose: data.purpose,
        ageConsentIpHash: data.ipHash,
      },
    }),
    prisma.ageVerificationAudit.create({
      data: {
        userId,
        action: 'consent_given',
        purpose: data.purpose,
        ipHash: data.ipHash,
        userAgent: data.userAgent,
      },
    }),
  ])
}

export function hasAgeConsent(user: AccessPrincipal & { ageConsentGiven?: boolean }): boolean {
  return Boolean(user.ageConsentGiven)
}

export async function recordAgeAudit(userId: string, action: 'attempted_access' | 'consent_revoked', purpose?: string, ipHash?: string, userAgent?: string) {
  const prisma = getPrisma()
  await prisma.ageVerificationAudit.create({
    data: { userId, action, purpose, ipHash, userAgent },
  })
}

export function getClientIpHash(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  // Simple hash for audit (not cryptographic)
  let hash = 0
  for (let i = 0; i < ip.length; i++) {
    hash = ((hash << 5) - hash) + ip.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash).toString(16)
}