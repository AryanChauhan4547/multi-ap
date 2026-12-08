import { createHash, createPublicKey, createVerify, timingSafeEqual } from 'node:crypto'

export interface PasskeyRecord {
  id: string
  credentialId: string
  label: string
  origin: string
  rpId: string
  publicKeySpkiBase64?: string
  signCount: number
  createdAt: string
}

export function credLookupKey(credentialId: string) {
  return `passkey-cred:${credentialId}`
}

function encodeDerLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len])
  if (len < 256) return Buffer.from([0x81, len])
  return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff])
}

function derSequence(parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts)
  return Buffer.concat([Buffer.from([0x30]), encodeDerLen(body.length), body])
}

/**
 * Minimal deterministic CBOR decoder supporting WebAuthn attestation objects & COSE keys.
 */
export function decodeCbor(buf: Buffer, offset = 0): { value: unknown; nextOffset: number } {
  const byte = buf[offset++]
  const major = byte >> 5
  const add = byte & 0x1f

  const readUint = (info: number): number => {
    if (info < 24) return info
    if (info === 24) return buf[offset++]
    if (info === 25) {
      const v = buf.readUInt16BE(offset)
      offset += 2
      return v
    }
    if (info === 26) {
      const v = buf.readUInt32BE(offset)
      offset += 4
      return v
    }
    throw new Error('Unsupported CBOR integer width')
  }

  if (major === 0) return { value: readUint(add), nextOffset: offset }
  if (major === 1) return { value: -1 - readUint(add), nextOffset: offset }
  if (major === 2) {
    const len = readUint(add)
    const slice = buf.subarray(offset, offset + len)
    return { value: Buffer.from(slice), nextOffset: offset + len }
  }
  if (major === 3) {
    const len = readUint(add)
    const str = buf.subarray(offset, offset + len).toString('utf8')
    return { value: str, nextOffset: offset + len }
  }
  if (major === 4) {
    const len = readUint(add)
    const arr: unknown[] = []
    for (let i = 0; i < len; i++) {
      const r = decodeCbor(buf, offset)
      arr.push(r.value)
      offset = r.nextOffset
    }
    return { value: arr, nextOffset: offset }
  }
  if (major === 5) {
    const len = readUint(add)
    const obj: Record<string, unknown> = {}
    for (let i = 0; i < len; i++) {
      const k = decodeCbor(buf, offset)
      const v = decodeCbor(buf, k.nextOffset)
      obj[String(k.value)] = v.value
      offset = v.nextOffset
    }
    return { value: obj, nextOffset: offset }
  }
  if (major === 7) {
    if (add === 20) return { value: false, nextOffset: offset }
    if (add === 21) return { value: true, nextOffset: offset }
    if (add === 22 || add === 23) return { value: null, nextOffset: offset }
  }
  throw new Error(`Unsupported CBOR major type ${major}`)
}

export function coseKeyToSpkiBase64(cose: Record<string, unknown>): string {
  const kty = cose['1']
  // EC2 P-256 (kty=2, alg=-7, crv=1)
  if (kty === 2 && Buffer.isBuffer(cose['-2']) && Buffer.isBuffer(cose['-3'])) {
    const x = cose['-2'] as Buffer
    const y = cose['-3'] as Buffer
    if (x.length !== 32 || y.length !== 32) throw new Error('Invalid P-256 coordinate length')
    const ecOid = Buffer.from([0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01])
    const p256Oid = Buffer.from([0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07])
    const algId = derSequence([ecOid, p256Oid])
    const uncompressedPoint = Buffer.concat([Buffer.from([0x00, 0x04]), x, y])
    const bitString = Buffer.concat([Buffer.from([0x03]), encodeDerLen(uncompressedPoint.length), uncompressedPoint])
    return derSequence([algId, bitString]).toString('base64')
  }
  // RSA RS256 (kty=3, alg=-257)
  if (kty === 3 && Buffer.isBuffer(cose['-1']) && Buffer.isBuffer(cose['-2'])) {
    const n = cose['-1'] as Buffer
    const e = cose['-2'] as Buffer
    const toPosInt = (val: Buffer) => {
      const padded = val[0] & 0x80 ? Buffer.concat([Buffer.from([0x00]), val]) : val
      return Buffer.concat([Buffer.from([0x02]), encodeDerLen(padded.length), padded])
    }
    const rsaPub = derSequence([toPosInt(n), toPosInt(e)])
    const rsaAlg = Buffer.from([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00])
    const pubBits = Buffer.concat([Buffer.from([0x00]), rsaPub])
    const bitString = Buffer.concat([Buffer.from([0x03]), encodeDerLen(pubBits.length), pubBits])
    return derSequence([rsaAlg, bitString]).toString('base64')
  }
  throw new Error('Unsupported WebAuthn COSE key type')
}

export function extractSpkiFromAttestation(attestationObjectBase64Url: string, expectedRpId: string): {
  publicKeySpkiBase64: string
  signCount: number
} {
  const raw = Buffer.from(attestationObjectBase64Url, 'base64url')
  const decoded = decodeCbor(raw).value as { authData?: Buffer }
  const authData = decoded?.authData
  if (!Buffer.isBuffer(authData) || authData.length < 55) {
    throw new Error('Malformed WebAuthn attestation authData')
  }
  const rpHash = authData.subarray(0, 32)
  const expectedHash = createHash('sha256').update(expectedRpId).digest()
  if (!timingSafeEqual(rpHash, expectedHash)) {
    throw new Error('WebAuthn RP ID hash mismatch')
  }
  const flags = authData[32]
  if ((flags & 0x01) === 0 || (flags & 0x40) === 0) {
    throw new Error('WebAuthn attestation missing user presence or attested credential data')
  }
  const signCount = authData.readUInt32BE(33)
  const credIdLen = authData.readUInt16BE(53)
  const coseOffset = 55 + credIdLen
  if (coseOffset >= authData.length) throw new Error('Missing COSE public key')
  const coseDecoded = decodeCbor(authData, coseOffset).value as Record<string, unknown>
  return {
    publicKeySpkiBase64: coseKeyToSpkiBase64(coseDecoded),
    signCount,
  }
}

export function verifyWebAuthnAssertion(params: {
  publicKeySpkiBase64: string
  storedSignCount: number
  expectedChallenge: string
  expectedOrigin: string
  expectedRpId: string
  clientDataJSONBase64Url: string
  authenticatorDataBase64Url: string
  signatureBase64Url: string
}): { valid: boolean; nextSignCount: number; error?: string } {
  let clientData: { type?: string; challenge?: string; origin?: string }
  try {
    clientData = JSON.parse(Buffer.from(params.clientDataJSONBase64Url, 'base64url').toString('utf8'))
  } catch {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'Invalid clientDataJSON.' }
  }
  if (clientData.type !== 'webauthn.get' || clientData.challenge !== params.expectedChallenge || clientData.origin !== params.expectedOrigin) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'WebAuthn challenge or origin mismatch.' }
  }

  const authData = Buffer.from(params.authenticatorDataBase64Url, 'base64url')
  if (authData.length < 37) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'Invalid authenticatorData.' }
  }
  const expectedRpHash = createHash('sha256').update(params.expectedRpId).digest()
  if (!timingSafeEqual(authData.subarray(0, 32), expectedRpHash)) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'RP ID verification failed.' }
  }
  if ((authData[32] & 0x01) === 0) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'User presence check failed.' }
  }

  const newSignCount = authData.readUInt32BE(33)
  if ((newSignCount > 0 || params.storedSignCount > 0) && newSignCount <= params.storedSignCount) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'Replay detected: signCount did not advance.' }
  }

  const clientHash = createHash('sha256').update(Buffer.from(params.clientDataJSONBase64Url, 'base64url')).digest()
  const signedPayload = Buffer.concat([authData, clientHash])
  const sig = Buffer.from(params.signatureBase64Url, 'base64url')
  const key = createPublicKey({ key: Buffer.from(params.publicKeySpkiBase64, 'base64'), format: 'der', type: 'spki' })

  const verifier = createVerify('SHA256')
  verifier.update(signedPayload)
  const ok = verifier.verify(key, sig)
  if (!ok) {
    return { valid: false, nextSignCount: params.storedSignCount, error: 'Cryptographic signature verification failed.' }
  }
  return { valid: true, nextSignCount: Math.max(newSignCount, params.storedSignCount) }
}
