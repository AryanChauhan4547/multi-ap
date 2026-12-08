import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifiedWorkerToken {
  workerId: string;
  capabilities: string[];
}

export function verifyWorkerToken(authHeader: string | null, secret: string): VerifiedWorkerToken | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    // Expected token format: base64Payload.signature OR JWT format header.payload.signature
    const parts = token.split('.');
    if (parts.length === 2) {
      const [payloadB64, signatureB64] = parts;
      const expectedSignature = createHmac('sha256', secret).update(payloadB64).digest('base64url');

      const sigBuf = Buffer.from(signatureB64);
      const expectedBuf = Buffer.from(expectedSignature);

      if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
      }

      const decodedPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!decodedPayload || typeof decodedPayload.workerId !== 'string') {
        return null;
      }

      // Check expiry if present
      if (typeof decodedPayload.exp === 'number' && Date.now() >= decodedPayload.exp * 1000) {
        return null;
      }

      return {
        workerId: decodedPayload.workerId,
        capabilities: Array.isArray(decodedPayload.capabilities) ? decodedPayload.capabilities : [],
      };
    } else if (parts.length === 3) {
      // Standard JWT header.payload.signature
      const [, payloadB64, signatureB64] = parts;
      const dataToSign = `${parts[0]}.${parts[1]}`;
      const expectedSignature = createHmac('sha256', secret).update(dataToSign).digest('base64url');

      const sigBuf = Buffer.from(signatureB64);
      const expectedBuf = Buffer.from(expectedSignature);

      if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
      }

      const decodedPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!decodedPayload || (typeof decodedPayload.sub !== 'string' && typeof decodedPayload.workerId !== 'string')) {
        return null;
      }

      if (typeof decodedPayload.exp === 'number' && Date.now() >= decodedPayload.exp * 1000) {
        return null;
      }

      return {
        workerId: decodedPayload.sub ?? decodedPayload.workerId,
        capabilities: Array.isArray(decodedPayload.capabilities) ? decodedPayload.capabilities : [],
      };
    }

    return null;
  } catch {
    return null;
  }
}
