import axios from 'axios';
import { getConfig } from './config.js';
import { logger } from './logger.js';
export class RouterClient {
    client;
    workerId;
    jwtToken = null;
    tokenExpiry = 0;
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
    async getValidToken() {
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
        const base64UrlEncode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
        const signature = await this.hmacSha256(`${base64UrlEncode(header)}.${base64UrlEncode(payload)}`, config.router.jwtSecret);
        this.jwtToken = `${base64UrlEncode(header)}.${base64UrlEncode(payload)}.${signature}`;
        this.tokenExpiry = payload.exp * 1000;
        return this.jwtToken;
    }
    async hmacSha256(data, secret) {
        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
        return Buffer.from(signature).toString('base64url');
    }
    async register(registration) {
        try {
            const response = await this.client.post('/register', registration);
            logger.info('Worker registered successfully', { workerId: this.workerId });
            return response.status === 200 || response.status === 201;
        }
        catch (error) {
            logger.error('Worker registration failed', { error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }
    async sendHeartbeat(heartbeat) {
        try {
            const response = await this.client.post('/heartbeat', heartbeat);
            return response.status === 200;
        }
        catch (error) {
            logger.warn('Heartbeat failed', { error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }
    async pollJobs() {
        try {
            const response = await this.client.get('/jobs/poll', {
                params: { workerId: this.workerId },
            });
            return response.data.jobs ?? [];
        }
        catch (error) {
            if (axios.isAxiosError(error) && error.response?.status === 404) {
                return []; // No jobs available
            }
            logger.warn('Job poll failed', { error: error instanceof Error ? error.message : String(error) });
            return [];
        }
    }
    async claimJob(jobId) {
        try {
            const response = await this.client.post(`/jobs/${jobId}/claim`, { workerId: this.workerId });
            return response.status === 200;
        }
        catch (error) {
            logger.warn('Job claim failed', { jobId, error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }
    async submitResult(result) {
        try {
            const response = await this.client.post('/jobs/result', result);
            return response.status === 200;
        }
        catch (error) {
            logger.error('Result submission failed', { jobId: result.jobId, error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }
    async unregister() {
        try {
            await this.client.post('/unregister', { workerId: this.workerId });
            logger.info('Worker unregistered', { workerId: this.workerId });
        }
        catch (error) {
            logger.warn('Unregister failed', { error: error instanceof Error ? error.message : String(error) });
        }
    }
}
//# sourceMappingURL=router-client.js.map