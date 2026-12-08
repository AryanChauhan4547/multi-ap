import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createSign, generateKeyPairSync } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { extractSpkiFromAttestation, verifyWebAuthnAssertion } from '../src/lib/webauthn.ts'
import { evaluateExcelFormula, runReadOnlyDatasetSql } from '../src/lib/sql-lite-query.ts'
import { runFfmpeg } from '../src/lib/ffmpeg.ts'

const execFileAsync = promisify(execFile)

function encodeCborMap(entries) {
  const encodeItem = (v) => {
    if (typeof v === 'number' && v >= 0) {
      if (v < 24) return Buffer.from([v])
      return Buffer.from([24, v])
    }
    if (typeof v === 'number' && v < 0) {
      const val = -1 - v
      if (val < 24) return Buffer.from([0x20 | val])
      return Buffer.from([0x20 | 24, val])
    }
    if (typeof v === 'string') {
      const b = Buffer.from(v, 'utf8')
      return Buffer.concat([Buffer.from([0x60 | b.length]), b])
    }
    if (Buffer.isBuffer(v)) {
      if (v.length < 24) return Buffer.concat([Buffer.from([0x40 | v.length]), v])
      if (v.length < 256) return Buffer.concat([Buffer.from([0x58, v.length]), v])
      return Buffer.concat([Buffer.from([0x59, (v.length >> 8) & 0xff, v.length & 0xff]), v])
    }
    if (typeof v === 'object' && v !== null) {
      const rec = Object.entries(v)
      return encodeCborMap(rec.map(([k, val]) => [Number.isNaN(Number(k)) ? k : Number(k), val]))
    }
    throw new Error('Unsupported test CBOR type')
  }
  const header = Buffer.from([0xa0 | entries.length])
  const chunks = [header]
  for (const [k, v] of entries) {
    chunks.push(encodeItem(k), encodeItem(v))
  }
  return Buffer.concat(chunks)
}

test('webauthn attestation parsing and assertion signature + replay protection work end-to-end', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  assert.ok(jwk.x && jwk.y)
  const x = Buffer.from(jwk.x, 'base64url')
  const y = Buffer.from(jwk.y, 'base64url')

  const rpId = 'localhost'
  const expectedOrigin = 'http://localhost:3000'
  const rpHash = createHash('sha256').update(rpId).digest()
  const coseKey = encodeCborMap([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, x],
    [-3, y],
  ])
  const credId = Buffer.from('test-cred-1234')
  const meta = Buffer.alloc(21)
  meta.writeUInt8(0x41, 0)
  meta.writeUInt32BE(1, 1)
  meta.writeUInt16BE(credId.length, 19)
  const authDataAttest = Buffer.concat([rpHash, meta.subarray(0, 5), Buffer.alloc(16), meta.subarray(19), credId, coseKey])
  const attestationObj = encodeCborMap([['authData', authDataAttest]])

  const extracted = extractSpkiFromAttestation(attestationObj.toString('base64url'), rpId)
  assert.ok(extracted.publicKeySpkiBase64.length > 30)
  assert.equal(extracted.signCount, 1)

  // Build assertion authData with counter=2
  const assertAuthData = Buffer.concat([rpHash, Buffer.from([0x01, 0, 0, 0, 2])])
  const challenge = 'random-challenge-xyz'
  const clientDataB64 = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: expectedOrigin })).toString('base64url')
  const payloadToSign = Buffer.concat([
    assertAuthData,
    createHash('sha256').update(Buffer.from(clientDataB64, 'base64url')).digest(),
  ])
  const signer = createSign('SHA256')
  signer.update(payloadToSign)
  const sigB64 = signer.sign(privateKey).toString('base64url')

  const validRes = verifyWebAuthnAssertion({
    publicKeySpkiBase64: extracted.publicKeySpkiBase64,
    storedSignCount: 1,
    expectedChallenge: challenge,
    expectedOrigin,
    expectedRpId: rpId,
    clientDataJSONBase64Url: clientDataB64,
    authenticatorDataBase64Url: assertAuthData.toString('base64url'),
    signatureBase64Url: sigB64,
  })
  assert.equal(validRes.valid, true)
  assert.equal(validRes.nextSignCount, 2)

  // Replay protection: reusing signCount=2 against storedSignCount=2 must fail
  const replayRes = verifyWebAuthnAssertion({
    publicKeySpkiBase64: extracted.publicKeySpkiBase64,
    storedSignCount: 2,
    expectedChallenge: challenge,
    expectedOrigin,
    expectedRpId: rpId,
    clientDataJSONBase64Url: clientDataB64,
    authenticatorDataBase64Url: assertAuthData.toString('base64url'),
    signatureBase64Url: sigB64,
  })
  assert.equal(replayRes.valid, false)

  // Tampered signature must fail
  const badSig = verifyWebAuthnAssertion({
    publicKeySpkiBase64: extracted.publicKeySpkiBase64,
    storedSignCount: 1,
    expectedChallenge: challenge,
    expectedOrigin,
    expectedRpId: rpId,
    clientDataJSONBase64Url: clientDataB64,
    authenticatorDataBase64Url: assertAuthData.toString('base64url'),
    signatureBase64Url: Buffer.from('invalid-sig').toString('base64url'),
  })
  assert.equal(badSig.valid, false)
})

test('read-only dataset SQL analyst and Excel formula evaluator work safely', () => {
  const headers = ['Model', 'Latency_ms']
  const rows = [
    { Model: 'Qwen 3.5', Latency_ms: 420 },
    { Model: 'Cloud A', Latency_ms: 900 },
    { Model: 'Cloud B', Latency_ms: 1200 },
  ]
  const sqlRes = runReadOnlyDatasetSql(headers, rows, 'SELECT Model,Latency_ms FROM dataset WHERE Latency_ms > 500 ORDER BY Latency_ms DESC LIMIT 2')
  assert.equal(sqlRes.error, undefined)
  assert.equal(sqlRes.rows.length, 2)
  assert.equal(sqlRes.rows[0].Model, 'Cloud B')

  const badSql = runReadOnlyDatasetSql(headers, rows, 'DROP TABLE users;')
  assert.ok(badSql.error)

  const avg = evaluateExcelFormula(rows, '=AVERAGE(Latency_ms)')
  assert.equal(avg.result, '840')
  const count = evaluateExcelFormula(rows, '=COUNT(Model)')
  assert.equal(count.result, '3')
})

test('hindi voice Lekha (hi_IN) produces valid WAV audio via /usr/bin/say and FFmpeg', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'omniai-hindi-tts-'))
  try {
    const aiff = join(dir, 'hindi.aiff')
    const wav = join(dir, 'hindi.wav')
    await execFileAsync('/usr/bin/say', ['-v', 'Lekha', '-o', aiff, '--', 'नमस्ते OMNI AI Studio'], { timeout: 20_000 })
    await runFfmpeg(['-y', '-i', aiff, '-ar', '24000', '-ac', '1', wav])
    const bytes = await readFile(wav)
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF')
    assert.equal(bytes.subarray(8, 12).toString('ascii'), 'WAVE')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
