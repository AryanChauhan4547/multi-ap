import axios, { AxiosInstance } from 'axios';
import { getConfig } from './config.js';
import { logger } from './logger.js';

export interface WorkerRegistration {
  workerId: string;
  name: string;
  type: 'local' | 'cloud-gpu';
  capabilities: string[];
  maxConcurrentJobs: number;
  ollamaModels: string[];
  zimageEnabled: boolean;
  systemInfo: {
    cpuCount: number;
    totalMemoryMb: number;
    platform: string;
    arch: string;
  };
}

export interface WorkerHeartbeat {
  workerId: string;
  status: 'idle' | 'busy' | 'offline';
  activeJobs: number;
  maxConcurrentJobs: number;
  ollamaReady: boolean;
  zimageReady: boolean;
  cpuUsage: number;
  memoryUsageMb: number;
  timestamp: string;
}

export interface JobPayload {
  jobId: string;
  type: 'chat' | 'image-generation';
  payload: ChatJobPayload | ImageJobPayload;
  priority: number;
  timeoutMs: number;
}

export interface ChatJobPayload {
  modelId: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  maxOutputTokens: number;
  temperature: number;
  stream: boolean;
  requestId: string;
  userId: string;
}

export interface ImageJobPayload {
  modelId: string;
  prompt: string;
  size: string;
  quality: 'standard' | 'hd';
  seed?: number;
  style?: 'natural' | 'vivid';
  requestId: string;
  userId: string;
}

export interface JobResult {
  jobId: string;
  status: 'completed' | 'failed';
  result?: unknown;
  error?: string;
  durationMs: number;
}

export class RouterClient {
  private client: AxiosInstance;
  private workerId: string;
  private jwtToken: string | null = null;
  private tokenExpiry: number = 0;

  constructor() {
    const config = getConfig();
    this.workerId = config.worker.id;

    this.client = axios.create({
      baseURL: `${config.router.url}${config.router.apiPath}`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor for JWT auth
    this.client.interceptors.request.use(async (requestConfig) => {
      const token = await this.getValidToken();
      if (token) {
        requestConfig.headers.Authorization = `Bearer ${token}`;
      }
      return requestConfig;
    });
  }

  private async getValidToken(): Promise<string | null> {
    const config = getConfig();
    if (!config.router.jwtSecret) {
      return null;
    }

    // Check if we have a valid cached token
    if (this.jwtToken && Date.now() < this.tokenExpiry - 60000) {
      return this.jwtToken;
    }

    // Generate new JWT token
    // In production, use a proper JWT library like 'jose'
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = {
      sub: this.workerId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour
      type: 'worker',
    };

    const base64UrlEncode = (obj: object) =>
      Buffer.from(JSON.stringify(obj)).toString('base64url');

    const signature = await this.hmacSha256(
      `${base64UrlEncode(header)}.${base64UrlEncode(payload)}`,
      config.router.jwtSecret
    );

    this.jwtToken = `${base64UrlEncode(header)}.${base64UrlEncode(payload)}.${signature}`;
    this.tokenExpiry = payload.exp * 1000;

    return this.jwtToken;
  }

  private async hmacSha256(data: string, secret: string): Promise<string> {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
    return Buffer.from(signature).toString('base64url');
  }

  async register(registration: WorkerRegistration): Promise<boolean> {
    try {
      const response = await this.client.post('/register', registration);
      logger.info('Worker registered successfully', { workerId: this.workerId });
      return response.status === 200 || response.status === 201;
    } catch (error) {
      logger.error('Worker registration failed', { error: error instanceof Error ? error.message : String(error) });
      return false;
    }
  }

  async sendHeartbeat(heartbeat: WorkerHeartbeat): Promise<boolean> {
    try {
      const response = await this.client.post('/heartbeat', heartbeat);
      return response.status === 200;
    } catch (error) {
      logger.warn('Heartbeat failed', { error: error instanceof Error ? error.message : String(error) });
      return false;
    }
  }

  async pollJobs(): Promise<JobPayload[]> {
    try {
      const response = await this.client.get('/jobs/poll', {
        params: { workerId: this.workerId },
      });
      return response.data.jobs ?? [];
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return []; // No jobs available
      }
      logger.warn('Job poll failed', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  async claimJob(jobId: string): Promise<boolean> {
    try {
      const response = await this.client.post(`/jobs/${jobId}/claim`, { workerId: this.workerId });
      return response.status === 200;
    } catch (error) {
      logger.warn('Job claim failed', { jobId, error: error instanceof Error ? error.message : String(error) });
      return false;
    }
  }

  async submitResult(result: JobResult): Promise<boolean> {
    try {
      const response = await this.client.post('/jobs/result', result);
      return response.status === 200;
    } catch (error) {
      logger.error('Result submission failed', { jobId: result.jobId, error: error instanceof Error ? error.message : String(error) });
      return false;
    }
  }

  async unregister(): Promise<void> {
    try {
      await this.client.post('/unregister', { workerId: this.workerId });
      logger.info('Worker unregistered', { workerId: this.workerId });
    } catch (error) {
      logger.warn('Unregister failed', { error: error instanceof Error ? error.message : String(error) });
    }
  }
}