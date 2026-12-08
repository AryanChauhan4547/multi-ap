import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let cachedConfig = null;
export async function loadConfig() {
    if (cachedConfig)
        return cachedConfig;
    const configPath = path.join(__dirname, '..', 'config', 'default.json');
    const file = await fs.readFile(configPath, 'utf-8');
    const parsed = JSON.parse(file);
    // Override with environment variables
    if (process.env.WORKER_ID)
        parsed.worker.id = process.env.WORKER_ID;
    if (process.env.ROUTER_URL)
        parsed.router.url = process.env.ROUTER_URL;
    if (process.env.JWT_SECRET)
        parsed.router.jwtSecret = process.env.JWT_SECRET;
    if (process.env.OLLAMA_BASE_URL)
        parsed.ollama.baseUrl = process.env.OLLAMA_BASE_URL;
    if (process.env.LOG_LEVEL)
        parsed.logging.level = process.env.LOG_LEVEL;
    cachedConfig = parsed;
    return cachedConfig;
}
export function getConfig() {
    if (!cachedConfig) {
        throw new Error('Config not loaded. Call loadConfig() first.');
    }
    return cachedConfig;
}
//# sourceMappingURL=config.js.map