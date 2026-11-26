import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Load finishGuestRequest via transpiled source with mocked dependencies
async function loadFinishGuestRequest() {
  const source = await readFile(new URL('../src/lib/guest-reservations.ts', import.meta.url), 'utf8')
  const exports = {}
  // Provide minimal mocks for imported modules used in the file
  const deps = {
    '@/generated/prisma/client': {}, // type only, not used at runtime
    '@/lib/provider-cost': { normalizeProviderUsdCost: (c) => c },
  }
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports,
    require(name) { return deps[name] || {} },
    Error,
  })
  return exports.finishGuestRequest
}

// Simple in-memory mock of Prisma client with advisory lock simulation.
// The advisory lock serializes transactions (the second caller waits for the
// first to commit), and the conditional updateMany (status = 'reserved') is
// what makes settlement idempotent.
function mockDb() {
  let chain = Promise.resolve()
  const guestRequests = [{ id: 'res1', sessionId: 'sess1', status: 'reserved' }]
  return {
    $transaction: async (fn) => {
      const result = chain.then(async () => {
        return await fn({
          $queryRaw: async () => {},
          guestRequest: {
            async updateMany({ where, data }) {
              const rec = guestRequests.find(r =>
                r.id === where.id &&
                r.sessionId === where.sessionId &&
                r.status === where.status)
              if (!rec) return { count: 0 }
              Object.assign(rec, data)
              return { count: 1 }
            },
          },
        })
      })
      chain = result.catch(() => {})
      return result
    },
    _state: { guestRequests },
  }
}

test('concurrent settlement of the same reservation only succeeds once', async () => {
  const finishGuestRequest = await loadFinishGuestRequest()
  const db = mockDb()
  const settle1 = finishGuestRequest(db, 'res1', 'sess1', null, { responseText: 'ok', success: true, inputTokens: 10, outputTokens: 5, tokenCountsEstimated: false })
  const settle2 = finishGuestRequest(db, 'res1', 'sess1', null, { responseText: 'ok', success: true, inputTokens: 10, outputTokens: 5, tokenCountsEstimated: false })
  const results = await Promise.all([settle1, settle2])
  const counts = results.map(r => r.count)
  assert.equal(counts.includes(1), true)
  assert.equal(counts.includes(0), true)
  assert.equal(db._state.guestRequests[0].status, 'finished')
})
