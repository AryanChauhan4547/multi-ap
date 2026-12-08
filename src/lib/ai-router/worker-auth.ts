import { NextResponse, type NextRequest } from 'next/server';
import { getAIRouter } from '@/lib/ai-router';
import { verifyWorkerToken } from '@/lib/ai-router/auth';

export interface WorkerAuthResult {
  workerId: string;
  capabilities: string[];
}

export async function authenticateWorkerRequest(
  request: Request
): Promise<WorkerAuthResult | NextResponse> {
  const authHeader = request.headers.get('authorization');
  const secret = process.env.AI_ROUTER_JWT_SECRET ?? 'default-secret-change-in-production';

  const verified = verifyWorkerToken(authHeader, secret);
  if (!verified) {
    return NextResponse.json({ error: 'Unauthorized: Invalid or missing worker token' }, { status: 401 });
  }

  // Verify worker exists in registry
  const router = getAIRouter();
  const worker = await router.workerRegistry.getWorker(verified.workerId);
  if (!worker) {
    return NextResponse.json({ error: 'Unauthorized: Worker not registered' }, { status: 401 });
  }

  return verified;
}

export function createWorkerAuthMiddleware() {
  return async function workerAuthMiddleware(
    request: NextRequest
  ): Promise<WorkerAuthResult | NextResponse> {
    return authenticateWorkerRequest(request);
  };
}