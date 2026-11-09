import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function loadRecovery(chat, comparison) {
  const source = await readFile(new URL('../src/lib/generation-recovery.ts', import.meta.url), 'utf8')
  const exports = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, {
    exports,
    require(name) {
      if (name === 'server-only') return {}
      if (name === '@/lib/chat-recovery') return { recoverStaleChatRequests: chat }
      if (name === '@/lib/comparison-recovery') return { recoverInterruptedComparisonResults: comparison }
      throw new Error(`Unexpected dependency: ${name}`)
    },
  })
  return exports.recoverInterruptedGenerations
}

test('generation recovery awaits both account-scoped settlements with their own timeout windows', async () => {
  const calls = []
  const db = {}
  const now = new Date('2026-11-07T12:00:00Z')
  const recover = await loadRecovery(
    async (database, user, at) => { await Promise.resolve(); calls.push(['chat', database, user, at.getTime()]) },
    async (database, user, cutoff) => { calls.push(['comparison', database, user, cutoff.getTime()]) },
  )
  await recover(db, 'user', now)
  assert.deepEqual(calls, [
    ['chat', db, 'user', now.getTime()],
    ['comparison', db, 'user', now.getTime() - 15 * 60 * 1000],
  ])
})

test('failed generation recovery propagates so callers cannot reserve quota after incomplete settlement', async () => {
  for (const failingStage of ['chat', 'comparison']) {
    const failure = new Error(`${failingStage} settlement unavailable`)
    const recover = await loadRecovery(
      async () => { if (failingStage === 'chat') throw failure },
      async () => { if (failingStage === 'comparison') throw failure },
    )
    await assert.rejects(recover({}, 'user'), (error) => error === failure)
  }
})
