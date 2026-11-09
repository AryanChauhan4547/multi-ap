import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import test from 'node:test'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('canceling a comparison response aborts every in-flight provider request', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/compare/route.ts'), 'utf8')
  const stream = route.indexOf('const stream = new ReadableStream')
  const cancel = route.indexOf('cancel(reason)', stream)
  const abort = route.indexOf('comparisonAbortController.abort(reason)', cancel)
  const providerSignal = route.indexOf('AbortSignal.any([request.signal, comparisonAbortController.signal, abortController.signal])')

  assert.ok(stream >= 0)
  assert.ok(cancel > stream)
  assert.ok(abort > cancel)
  assert.ok(providerSignal > stream)
})

test('canceling consensus synthesis aborts its in-flight provider request', async () => {
  const route = await readFile(resolve(repositoryRoot, 'src/app/api/compare/[comparisonId]/consensus/route.ts'), 'utf8')
  const stream = route.indexOf('const stream = new ReadableStream')
  const cancel = route.indexOf('cancel(reason)', stream)
  const abort = route.indexOf('synthesisAbortController.abort(reason)', cancel)
  const providerSignal = route.indexOf('AbortSignal.any([request.signal, synthesisAbortController.signal, abort.signal])')

  assert.ok(stream >= 0)
  assert.ok(cancel > stream)
  assert.ok(abort > cancel)
  assert.ok(providerSignal > stream)
})
