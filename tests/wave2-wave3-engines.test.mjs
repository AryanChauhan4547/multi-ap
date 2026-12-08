import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { chunkDocument, hybridRetrievePassages } from '../src/lib/rag-engine.ts'
import {
  buildSafeFailoverPlan,
  isCircuitOpen,
  recordProviderFailure,
  recordProviderSuccess,
} from '../src/lib/model-failover.ts'
import { findFfmpegPath, runFfmpeg } from '../src/lib/ffmpeg.ts'

const execFileAsync = promisify(execFile)

test('rag-engine chunks long documents with overlap and retrieves best matching passages', () => {
  const docs = [
    {
      documentId: 'doc-1',
      title: 'OMNI Architecture Guide',
      sourceUrl: 'https://example.com/arch',
      content:
        'PostgreSQL stores multi-tenant user records, subscriptions, and knowledge documents.\n\n' +
        'Hybrid RAG combines BM25 lexical term matching with bigram TF-IDF cosine similarity for grounded citations.',
    },
    {
      documentId: 'doc-2',
      title: 'Culinary Recipes',
      content: 'Bake sourdough bread at 230 degrees Celsius for 20 minutes with steam.',
    },
  ]

  const chunks = chunkDocument(docs[0], 220, 40)
  assert.ok(chunks.length >= 1)

  const hits = hybridRetrievePassages(docs, 'How does Hybrid RAG score citations with BM25?', { topK: 2 })
  assert.ok(hits.length >= 1)
  assert.equal(hits[0].documentId, 'doc-1')
  assert.ok(hits[0].combinedScore > 0)
  assert.equal(hits[0].sourceUrl, 'https://example.com/arch')
})

test('model-failover honors circuit breakers and prevents silent paid fallback unless allowed', () => {
  const candidates = [
    { id: 'm1', providerKey: 'ollama', displayName: 'Qwen 3.5 4B', isLocal: true, estimatedCostPerMTok: 0, isConfigured: true },
    { id: 'm2', providerKey: 'openai', displayName: 'GPT-4o', isLocal: false, estimatedCostPerMTok: 5.0, isConfigured: true },
    { id: 'm3', providerKey: 'local-backup', displayName: 'Local Backup', isLocal: true, estimatedCostPerMTok: 0, isConfigured: true },
  ]

  recordProviderSuccess('ollama')
  recordProviderSuccess('openai')
  const restricted = buildSafeFailoverPlan(candidates, { allowPaidFallback: false })
  assert.equal(restricted.primary?.providerKey, 'ollama')
  assert.deepEqual(
    restricted.fallbacks.map((f) => f.providerKey),
    ['local-backup'],
  )

  const allowed = buildSafeFailoverPlan(candidates, { allowPaidFallback: true })
  assert.deepEqual(
    allowed.fallbacks.map((f) => f.providerKey),
    ['openai', 'local-backup'],
  )

  recordProviderFailure('ollama', 60_000)
  assert.equal(isCircuitOpen('ollama'), true)
  const afterFailure = buildSafeFailoverPlan(candidates, { allowPaidFallback: false })
  assert.equal(afterFailure.primary?.providerKey, 'openai')
  recordProviderSuccess('ollama')
})

test('ffmpeg binary exists and sharp + ffmpeg + say produce valid PNG, WAV, and GIF binaries', async () => {
  const ffmpegPath = await findFfmpegPath()
  assert.ok(ffmpegPath, 'Expected FFmpeg binary to be discoverable via findFfmpegPath')

  const dir = await mkdtemp(join(tmpdir(), 'omniai-w2w3-test-'))
  try {
    // 1. Sharp lanczos3 2x upscale check
    const rawPng = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 30, g: 144, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer()
    const upscaled = await sharp(rawPng).resize(64, 64, { kernel: sharp.kernel.lanczos3 }).png().toBuffer()
    const meta = await sharp(upscaled).metadata()
    assert.equal(meta.width, 64)
    assert.equal(meta.height, 64)

    // 2. FFmpeg animated GIF check from 2 PNG frames
    const f0 = join(dir, 'frame_000.png')
    const f1 = join(dir, 'frame_001.png')
    await writeFile(f0, rawPng)
    await writeFile(f1, upscaled.subarray(0).length ? await sharp(rawPng).negate().png().toBuffer() : rawPng)
    const gifPath = join(dir, 'out.gif')
    await runFfmpeg(['-y', '-framerate', '6', '-i', join(dir, 'frame_%03d.png'), '-loop', '0', gifPath])
    const gifBytes = await readFile(gifPath)
    assert.equal(gifBytes.subarray(0, 6).toString('ascii'), 'GIF89a')

    // 3. macOS /usr/bin/say + FFmpeg WAV export check
    const aiffPath = join(dir, 'say.aiff')
    const wavPath = join(dir, 'say.wav')
    await execFileAsync('/usr/bin/say', ['-v', 'Samantha', '-o', aiffPath, '--', 'Omni AI Studio test.'], { timeout: 20_000 })
    await runFfmpeg(['-y', '-i', aiffPath, '-ar', '24000', '-ac', '1', wavPath])
    const wavBytes = await readFile(wavPath)
    assert.equal(wavBytes.subarray(0, 4).toString('ascii'), 'RIFF')
    assert.equal(wavBytes.subarray(8, 12).toString('ascii'), 'WAVE')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
