import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

async function adapter(fetch) {
  const exports = {}
  const source = await readFile(new URL('../src/lib/providers/ollama.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    exports,
    fetch,
    AbortSignal,
    Response,
    ReadableStream,
    TextEncoder,
    TextDecoder,
    require(name) {
      if (name === 'server-only') return {}
      if (name === './sse.ts') return { consumeProviderEventStream: async () => ({ text: 'fixture response' }) }
      throw new Error(name)
    },
  })
  return new exports.OllamaChatAdapter()
}

test('Ollama uses fixed loopback endpoint, bounded output and combined cancellation without credentials', async () => {
  const calls = []
  const app = await adapter(async (...args) => { calls.push(args); return new Response('') })
  const controller = new AbortController()
  await app.streamText('gemma3:1b', [{ role: 'user', content: 'Hello' }], controller.signal, 64)
  const [url, options] = calls[0]
  assert.equal(url, 'http://127.0.0.1:11434/api/chat')
  assert.equal(options.redirect, 'error')
  assert.equal(options.headers.authorization, undefined)
  const body = JSON.parse(options.body)
  assert.equal(body.options.num_predict, 64)
  assert.equal(body.model, 'gemma3:1b')
  assert.equal(body.stream, true)
  assert.equal(body.think, false)
  controller.abort()
  assert.equal(options.signal.aborted, true)
  for (const limit of [0, -1, 8193, 1.5]) await assert.rejects(app.streamText('model', [], undefined, limit))
  assert.equal(calls.length, 1)
})

test('Ollama verification rejects unsuccessful upstream responses', async () => {
  const app = await adapter(async () => new Response('', { status: 503 }))
  await assert.rejects(app.generateText('model', 'Hello'), /OLLAMA_GENERATION_FAILED/)
})
