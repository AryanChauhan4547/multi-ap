import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('comparison result usage request IDs remain persisted and uniquely indexed in schema', async () => {
  const [schema, migration] = await Promise.all([
    readFile(resolve(repositoryRoot, 'prisma/schema.prisma'), 'utf8'),
    readFile(resolve(repositoryRoot, 'prisma/migrations/20261115_comparison_recovery_request_ids/migration.sql'), 'utf8'),
  ])

  assert.match(schema, /requestId\s+String\?\s+@unique\s+@map\("request_id"\)/)
  assert.match(migration, /ADD COLUMN "request_id" TEXT/)
  assert.match(migration, /CREATE UNIQUE INDEX "comparison_results_request_id_key"/)
})

test('stale comparison recovery serializes, records estimates, and clears reservations transactionally', async () => {
  const helper = await readFile(resolve(repositoryRoot, 'src/lib/comparison-recovery.ts'), 'utf8')
  const lock = helper.indexOf('pg_advisory_xact_lock')
  const recoverUpdate = helper.indexOf("status: 'ERROR'")
  const usageCreate = helper.indexOf('tx.usageRecord.create')
  const reservationDelete = helper.indexOf('tx.usageReservation.deleteMany')

  assert.ok(lock >= 0 && recoverUpdate > lock)
  assert.ok(usageCreate > recoverUpdate)
  assert.ok(reservationDelete > usageCreate)
  assert.match(helper, /tokenCountsEstimated: true/)
  assert.match(helper, /success: false/)
})
