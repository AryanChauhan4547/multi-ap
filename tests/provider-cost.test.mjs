import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { estimateProviderTokenCost, normalizeProviderUsdCost } from '../src/lib/provider-cost.ts'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('estimated token costs preserve exact fractional precision without float arithmetic', () => {
  assert.equal(estimateProviderTokenCost(1, 0, '0.000001', '0.000001'), '0.000000000001')
  assert.equal(estimateProviderTokenCost(1200, 300, '2.5', '10'), '0.006')
})

test('estimated token costs remain unknown when rates or usage are invalid', () => {
  assert.equal(estimateProviderTokenCost(1, 0, null, '1'), null)
  assert.equal(estimateProviderTokenCost(Number.MAX_SAFE_INTEGER + 1, 0, '1', '1'), null)
  assert.equal(estimateProviderTokenCost(1, 0, '1e-6', '1'), null)
})

test('provider-reported USD costs fit DECIMAL(24,12) before ledger persistence', () => {
  assert.equal(normalizeProviderUsdCost('999999999999.999999999999'), '999999999999.999999999999')
  assert.equal(normalizeProviderUsdCost('0.00000000000100'), '0.000000000001')
  assert.equal(normalizeProviderUsdCost(12.5), '12.5')
  assert.equal(normalizeProviderUsdCost('1000000000000'), null)
  assert.equal(normalizeProviderUsdCost('1.1234567890123'), null)
  assert.equal(normalizeProviderUsdCost('1e9'), null)
  assert.equal(normalizeProviderUsdCost(-1), null)
})

test('provider cost schema and migration preserve 12 fractional digits in both ledgers', async () => {
  const [schema, migration] = await Promise.all([
    readFile(resolve(repositoryRoot, 'prisma/schema.prisma'), 'utf8'),
    readFile(resolve(repositoryRoot, 'prisma/migrations/20261113_provider_cost_precision/migration.sql'), 'utf8'),
  ])
  for (const name of ['UsageRecord', 'ComparisonResult']) {
    const model = schema.match(new RegExp(`model ${name} \\{[\\s\\S]*?\\n\\}`))?.[0]
    assert.match(model ?? '', /providerCost\s+Decimal\?[^\n]*@db\.Decimal\(24, 12\)/)
  }
  assert.match(migration, /usage_records[\s\S]*DECIMAL\(24,12\)/)
  assert.match(migration, /comparison_results[\s\S]*DECIMAL\(24,12\)/)
})
