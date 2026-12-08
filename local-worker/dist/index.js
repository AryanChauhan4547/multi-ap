import { loadConfig } from './config.js';
import { logger } from './logger.js';
import { OllamaAdapter } from './adapters/ollama.js';
import { ZImageAdapter } from './adapters/zimage.js';
import { RouterClient } from './router-client.js';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import os from 'node:os';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
class LocalWorker {
    config;
    routerClient;
    ollamaAdapter;
    zimageAdapter;
    running = false;
    heartbeatInterval = null;
    jobPollInterval = null;
    activeJobs = new Map();
    constructor() {
        this.routerClient = new RouterClient();
        this.ollamaAdapter = new OllamaAdapter();
        this.zimageAdapter = new ZImageAdapter();
    }
    async start() {
        this.config = await loadConfig();
        logger.info('Starting local worker', { workerId: this.config.worker.id });
        // Check Ollama health
        const ollamaReady = await this.ollamaAdapter.checkHealth();
        if (ollamaReady) {
            const models = await this.ollamaAdapter.listModels();
            logger.info('Ollama ready', { models: models.length });
        }
        else {
            logger.warn('Ollama not available');
        }
        // Check Z-Image health
        const zimageReady = await this.zimageAdapter.checkHealth();
        logger.info('Z-Image status', { ready: zimageReady });
        // Register with router
        await this.registerWithRouter(ollamaReady, zimageReady);
        // Start heartbeat
        this.startHeartbeat(ollamaReady, zimageReady);
        // Start job polling
        this.startJobPolling();
        // Handle graceful shutdown
        this.setupSignalHandlers();
        this.running = true;
        logger.info('Worker started successfully');
    }
    async registerWithRouter(ollamaReady, zimageReady) {
        const ollamaModels = ollamaReady ? await this.ollamaAdapter.listModels() : [];
        const registration = {
            workerId: this.config.worker.id,
            name: this.config.worker.name,
            type: this.config.worker.type,
            capabilities: this.config.worker.capabilities,
            maxConcurrentJobs: this.config.worker.maxConcurrentJobs,
            ollamaModels,
            zimageEnabled: zimageReady,
            systemInfo: {
                cpuCount: os.cpus().length,
                totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
                platform: os.platform(),
                arch: os.arch(),
            },
        };
        const success = await this.routerClient.register(registration);
        if (!success) {
            throw new Error('Failed to register with router');
        }
    }
    startHeartbeat(ollamaReady, zimageReady) {
        this.heartbeatInterval = setInterval(async () => {
            const cpuUsage = this.getCpuUsage();
            const memoryUsageMb = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
            const heartbeat = {
                workerId: this.config.worker.id,
                status: (this.activeJobs.size >= this.config.worker.maxConcurrentJobs ? 'busy' : 'idle'),
                activeJobs: this.activeJobs.size,
                maxConcurrentJobs: this.config.worker.maxConcurrentJobs,
                ollamaReady,
                zimageReady,
                cpuUsage,
                memoryUsageMb,
                timestamp: new Date().toISOString(),
            };
            await this.routerClient.sendHeartbeat(heartbeat);
        }, this.config.worker.heartbeatIntervalMs);
    }
    getCpuUsage() {
        // Simple CPU usage approximation
        const cpus = os.cpus();
        let totalIdle = 0;
        let totalTick = 0;
        for (const cpu of cpus) {
            for (const type in cpu.times) {
                totalTick += cpu.times[type];
            }
            totalIdle += cpu.times.idle;
        }
        return Math.round((1 - totalIdle / totalTick) * 100);
    }
    startJobPolling() {
        this.jobPollInterval = setInterval(async () => {
            if (this.activeJobs.size >= this.config.worker.maxConcurrentJobs) {
                return; // At capacity
            }
            const jobs = await this.routerClient.pollJobs();
            for (const job of jobs) {
                if (this.activeJobs.size >= this.config.worker.maxConcurrentJobs)
                    break;
                // Try to claim the job
                const claimed = await this.routerClient.claimJob(job.jobId);
                if (!claimed)
                    continue;
                // Process job in background
                this.processJob(job);
            }
        }, this.config.worker.jobPollIntervalMs);
    }
    async processJob(job) {
        const abortController = new AbortController();
        this.activeJobs.set(job.jobId, abortController);
        const startedAt = Date.now();
        logger.info('Processing job', { jobId: job.jobId, type: job.type });
        try {
            let result;
            let error;
            if (job.type === 'chat') {
                result = await this.processChatJob(job.payload, abortController.signal);
            }
            else if (job.type === 'image-generation') {
                result = await this.processImageJob(job.payload, abortController.signal);
            }
            else {
                throw new Error(`Unknown job type: ${job.type}`);
            }
            const jobResult = {
                jobId: job.jobId,
                status: 'completed',
                result,
                durationMs: Date.now() - startedAt,
            };
            await this.routerClient.submitResult(jobResult);
            logger.info('Job completed', { jobId: job.jobId, durationMs: jobResult.durationMs });
        }
        catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            const isAborted = abortController.signal.aborted;
            const jobResult = {
                jobId: job.jobId,
                status: 'failed',
                error: isAborted ? 'Job cancelled' : errorMessage,
                durationMs: Date.now() - startedAt,
            };
            await this.routerClient.submitResult(jobResult);
            logger.error('Job failed', { jobId: job.jobId, error: errorMessage });
        }
        finally {
            this.activeJobs.delete(job.jobId);
        }
    }
    async processChatJob(payload, signal) {
        const { modelId, messages, maxOutputTokens, temperature, stream, requestId } = payload;
        if (stream) {
            // For streaming, we collect all chunks and return the full response
            // The router will handle streaming to the client
            let fullText = '';
            let usage;
            for await (const chunk of this.ollamaAdapter.streamChat({
                model: modelId,
                messages,
                maxTokens: maxOutputTokens,
                temperature,
                signal,
            })) {
                if (chunk.content) {
                    fullText += chunk.content;
                }
                if (chunk.usage) {
                    usage = chunk.usage;
                }
                if (chunk.done)
                    break;
            }
            return {
                text: fullText,
                usage,
                modelId,
                requestId,
            };
        }
        else {
            const response = await this.ollamaAdapter.chat({
                model: modelId,
                messages,
                maxTokens: maxOutputTokens,
                temperature,
                signal,
            });
            return {
                text: response.text,
                usage: response.usage,
                modelId,
                requestId,
            };
        }
    }
    async processImageJob(payload, signal) {
        const { modelId, prompt, size, quality, seed, style, requestId } = payload;
        const result = await this.zimageAdapter.generateImage({
            prompt,
            size,
            quality,
            seed,
            style,
            modelId,
            onProgress: (progress) => {
                // Could send progress updates to router if needed
                logger.debug('Image generation progress', { requestId, ...progress });
            },
        }, signal);
        return {
            urls: result.urls,
            modelId,
            requestId,
        };
    }
    setupSignalHandlers() {
        const shutdown = async (signal) => {
            logger.info(`Received ${signal}, shutting down...`);
            this.running = false;
            if (this.heartbeatInterval)
                clearInterval(this.heartbeatInterval);
            if (this.jobPollInterval)
                clearInterval(this.jobPollInterval);
            // Abort all active jobs
            for (const [jobId, controller] of this.activeJobs) {
                logger.info('Cancelling active job', { jobId });
                controller.abort();
            }
            // Wait for jobs to finish (with timeout)
            const waitStart = Date.now();
            while (this.activeJobs.size > 0 && Date.now() - waitStart < 30000) {
                await new Promise((resolve) => setTimeout(resolve, 100));
            }
            // Unregister from router
            await this.routerClient.unregister();
            logger.info('Worker shutdown complete');
            process.exit(0);
        };
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));
    }
}
// Start the worker
const worker = new LocalWorker();
await worker.start();
//# sourceMappingURL=index.js.map