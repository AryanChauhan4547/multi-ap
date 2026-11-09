import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('configured and manual trial grants lock the same account before checking eligibility', async () => {
  const [trialService, manualRoute] = await Promise.all([
    readFile(resolve(repositoryRoot, 'src/lib/trials.ts'), 'utf8'),
    readFile(resolve(repositoryRoot, 'src/app/api/admin/users/[userId]/subscription/route.ts'), 'utf8'),
  ])

  const serviceLock = trialService.indexOf('SELECT id FROM users WHERE id = ${userId} FOR UPDATE')
  const eligibility = trialService.indexOf('const user = await tx.user.findUnique')
  const previousTrialCheck = trialService.indexOf('const previous = await tx.subscription.findFirst')
  assert.ok(serviceLock >= 0 && eligibility > serviceLock && previousTrialCheck > eligibility)

  const routeLock = manualRoute.indexOf('SELECT id FROM users WHERE id = ${userId} FOR UPDATE')
  const advisoryLock = manualRoute.indexOf('pg_advisory_xact_lock', routeLock)
  const targetRead = manualRoute.indexOf('tx.user.findUnique', advisoryLock)
  assert.ok(routeLock >= 0 && advisoryLock > routeLock && targetRead > advisoryLock)
})
