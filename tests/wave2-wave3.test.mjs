import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { isRateLimitAllowed } from '../src/lib/rate-limit-status.ts'

async function loadTsWithStubs(relPath, stubs) {
  const src = await readFile(new URL(relPath, import.meta.url), 'utf8')
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  runInNewContext(js, { exports, require: (id) => stubs[id] ?? {} })
  return exports
}

test('audioProviders and animationProviders are empty after retiring legacy stubs', async () => {
  const audioMod = await loadTsWithStubs('../src/lib/media-providers/audio-generation.ts', {})
  assert.equal(audioMod.audioProviders.length, 0)
  const animMod = await loadTsWithStubs('../src/lib/media-providers/animation-generation.ts', {})
  assert.equal(animMod.animationProviders.length, 0)
})

test('isRateLimitAllowed normalizes boolean mocks and structured results', () => {
  assert.equal(isRateLimitAllowed(true), 'ok')
  assert.equal(isRateLimitAllowed(false), 'limited')
  assert.equal(isRateLimitAllowed({ status: 'ok', remaining: 5 }), 'ok')
  assert.equal(isRateLimitAllowed({ status: 'limited', remaining: 0 }), 'limited')
  assert.equal(isRateLimitAllowed({ status: 'unavailable' }), 'unavailable')
})
