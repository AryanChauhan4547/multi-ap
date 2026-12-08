import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, open, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getConfig } from '../config.js';
export class ZImageAdapter {
    root;
    modelId;
    supportedSizes;
    maxConcurrent;
    timeoutMs;
    activeGenerations = 0;
    constructor() {
        const config = getConfig();
        this.root = path.join(process.cwd(), '.local');
        this.modelId = config.zimage.modelId;
        this.supportedSizes = config.zimage.supportedSizes;
        this.maxConcurrent = config.zimage.maxConcurrent;
        this.timeoutMs = config.zimage.timeoutMs;
    }
    async checkHealth() {
        try {
            await access(path.join(this.root, 'z-image-ready'));
            return true;
        }
        catch {
            return false;
        }
    }
    getMaxConcurrent() {
        return this.maxConcurrent;
    }
    getActiveGenerations() {
        return this.activeGenerations;
    }
    async generateImage(input, signal) {
        if (!await this.checkHealth()) {
            throw new Error('Local image setup has not passed verification yet.');
        }
        if (input.modelId && input.modelId !== this.modelId) {
            throw new Error(`Unsupported local image model. Only ${this.modelId} is supported.`);
        }
        if ((input.n ?? 1) !== 1) {
            throw new Error('Local generation supports one image per request.');
        }
        const size = input.size ?? '512x512';
        if (!this.supportedSizes.includes(size)) {
            throw new Error(`Unsupported image size. Supported: ${this.supportedSizes.join(', ')}`);
        }
        // Check concurrency limit
        if (this.activeGenerations >= this.maxConcurrent) {
            throw new Error('The local image server is busy. Try again after the current image finishes.');
        }
        // Acquire lock
        let lock;
        try {
            lock = await open(path.join(this.root, 'z-image.lock'), 'wx');
        }
        catch {
            throw new Error('The local image server is busy. Try again after the current image finishes.');
        }
        this.activeGenerations++;
        let directory;
        try {
            directory = await mkdtemp(path.join(tmpdir(), 'omni-image-'));
            const output = path.join(directory, 'image.png');
            const [width, height] = size.split('x');
            const styledPrompt = `${input.prompt}\nVisual treatment: ${input.style === 'natural'
                ? 'natural colors, subtle lighting, realistic textures, restrained contrast'
                : 'vivid colors, rich contrast, dramatic lighting, striking visual detail'}.`;
            input.onProgress?.({ progress: 0.01, message: 'Loading local model and encoding prompt…' });
            const steps = input.quality === 'hd' ? 9 : 4;
            await new Promise((resolve, reject) => {
                let stderrTail = '';
                const child = spawn(path.join(this.root, 'z-image-venv/bin/mflux-generate-z-image-turbo'), [
                    '--model', 'mflux-community/z-image-turbo-mflux-q4',
                    '--base-model', 'z-image-turbo',
                    '--low-ram',
                    '--width', width,
                    '--height', height,
                    '--steps', String(steps),
                    '--seed', String(input.seed ?? Math.floor(Math.random() * 2147483647)),
                    '--prompt', styledPrompt,
                    '--output', output,
                ], {
                    env: {
                        PATH: process.env.PATH,
                        HOME: process.env.HOME,
                        NODE_ENV: process.env.NODE_ENV,
                        HF_HUB_OFFLINE: '1',
                    },
                    stdio: ['ignore', 'ignore', 'pipe'],
                    signal,
                    timeout: this.timeoutMs,
                });
                child.stderr?.setEncoding('utf8');
                child.stderr?.on('data', (chunk) => {
                    stderrTail = (stderrTail + chunk).slice(-800);
                    // Parse progress from stderr if possible
                    const progressMatch = chunk.match(/(\d+)%/);
                    if (progressMatch) {
                        const progress = Math.min(0.98, Math.max(0.01, parseInt(progressMatch[1]) / 100));
                        input.onProgress?.({ progress, message: `Generating image... ${progressMatch[1]}%` });
                    }
                });
                child.on('error', (err) => {
                    if (signal?.aborted) {
                        reject(new Error('Generation cancelled'));
                    }
                    else {
                        reject(err);
                    }
                });
                child.on('close', (code) => {
                    if (code === 0) {
                        resolve();
                    }
                    else {
                        const detail = stderrTail.trim().split('\n').pop()?.trim();
                        reject(new Error(detail ? `Local image generation failed: ${detail}` : 'Local image generation failed or timed out.'));
                    }
                });
            });
            input.onProgress?.({ progress: 0.99, message: 'Image generated; reading output…' });
            const bytes = await readFile(output);
            return { urls: [`data:image/png;base64,${bytes.toString('base64')}`] };
        }
        finally {
            this.activeGenerations--;
            await lock.close();
            await rm(path.join(this.root, 'z-image.lock'), { force: true });
            if (directory)
                await rm(directory, { recursive: true, force: true });
        }
    }
}
//# sourceMappingURL=zimage.js.map