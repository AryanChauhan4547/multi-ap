import { verifyAgeConsent, hasAgeConsent, recordAgeAudit } from '@/lib/age-verification'
import { getPrisma } from '@/lib/prisma'

test('verifyAgeConsent sets user fields and creates audit log', async () => {
  const userId = 'test-user-1'
  const prisma = getPrisma()

  // Clean slate
  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: false, ageConsentAt: null, ageConsentPurpose: null, ageConsentIpHash: null } })
  await prisma.ageVerificationAudit.deleteMany({ where: { userId } })

  await verifyAgeConsent(userId, 'research', 'ip-hash-123', 'test-agent')

  const user = await prisma.user.findUnique({ where: { id: userId } })
  expect(user?.ageConsentGiven).toBe(true)
  expect(user?.ageConsentPurpose).toBe('research')
  expect(user?.ageConsentIpHash).toBe('ip-hash-123')

  const audits = await prisma.ageVerificationAudit.findMany({ where: { userId } })
  expect(audits).toHaveLength(1)
  expect(audits[0].action).toBe('consent_given')
  expect(audits[0].purpose).toBe('research')
})

test('hasAgeConsent returns true only when consent given', async () => {
  const userId = 'test-user-2'
  const prisma = getPrisma()
  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: true, ageConsentPurpose: 'research' } })
  const user = await prisma.user.findUnique({ where: { id: userId } })
  expect(hasAgeConsent(user!)).toBe(true)

  await prisma.user.update({ where: { id: userId }, data: { ageConsentGiven: false } })
  const user2 = await prisma.user.findUnique({ where: { id: userId } })
  expect(hasAgeConsent(user2!)).toBe(false)
})