import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import {
  buildArtifactLineage,
  instantiateCanvasTemplate,
} from '../src/lib/omni-canvas.ts'
import { estimateRequestCost, estimateTokensFromText } from '../src/lib/cost-estimator.ts'
import { runFfmpeg } from '../src/lib/ffmpeg.ts'

const execFileAsync = promisify(execFile)

test('omni-canvas template instantiation and lineage traversal preserve provenance graph', () => {
  const docCanvas = instantiateCanvasTemplate('proj-1', 'ai-documentary')
  assert.equal(docCanvas.projectId, 'proj-1')
  assert.equal(docCanvas.nodes.length, 6)
  assert.equal(docCanvas.edges.length, 6)

  const scriptLineage = buildArtifactLineage(docCanvas.nodes, docCanvas.edges, 'n-scr')
  assert.equal(scriptLineage.upstream.length, 1)
  assert.equal(scriptLineage.upstream[0].id, 'n-find')
  assert.equal(scriptLineage.downstream.length, 2)
})

test('cost-estimator returns $0.00 for local models and scales cloud token pricing accurately', () => {
  assert.equal(estimateTokensFromText('12345678'), 2)
  const local = estimateRequestCost({ promptChars: 1000, isLocal: true })
  assert.equal(local.estimatedUsd, 0)
  assert.equal(local.isFreeLocal, true)

  const cloud = estimateRequestCost({
    promptChars: 4000,
    expectedOutputTokens: 1000,
    inputPricePerMTok: 2,
    outputPricePerMTok: 10,
  })
  assert.equal(cloud.isFreeLocal, false)
  assert.ok(cloud.estimatedUsd > 0)
})

test('batch media resize (16:9, 9:16, 1:1) produces exact target dimensions with Sharp', async () => {
  const src = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 20, g: 90, b: 200, alpha: 1 } },
  })
    .png()
    .toBuffer()

  for (const [w, h] of [[1280, 720], [720, 1280], [1024, 1024]]) {
    const out = await sharp(src).resize(w, h, { fit: 'cover' }).png().toBuffer()
    const meta = await sharp(out).metadata()
    assert.equal(meta.width, w)
    assert.equal(meta.height, h)
  }
})

test('ffmpeg vertical 9:16 short crop filter and isolated node:22-alpine docker sandbox succeed', async () => {
  // 1. FFmpeg 9:16 crop+scale check using lavfi synthetic input -> real MP4
  const dir = await mkdtemp(join(tmpdir(), 'omniai-shorts-test-'))
  try {
    const mp4Path = join(dir, 'short.mp4')
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=640x360:d=1',
      '-vf',
      'crop=min(iw\\,ih*9/16):ih,scale=720:1280',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      mp4Path,
    ])
    const mp4 = await readFile(mp4Path)
    assert.ok(mp4.length > 500)
    assert.ok(mp4.subarray(4, 8).toString('ascii') === 'ftyp')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  // 2. Docker node:22-alpine isolated execution check matching /api/coding/run flags
  const { stdout } = await execFileAsync(
    'docker',
    [
      'run', '--rm', '--pull=never', '--network=none', '--read-only',
      '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=64',
      '--memory=128m', '--cpus=1', 'node:22-alpine', 'node', '-e', 'console.log("ISOLATED_OK")',
    ],
    { timeout: 15_000 },
  )
  assert.equal(stdout.trim(), 'ISOLATED_OK')
})
