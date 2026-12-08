import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface OllamaModelConfig {
  id: string;
  name: string;
  contextWindow: number;
  maxOutputTokens: number;
  capabilities: string[];
}

interface ZImageConfig {
  enabled: boolean;
  modelId: string;
  supportedSizes: string[];
  maxConcurrent: number;
  timeoutMs: number;
}

interface OllamaConfig {
  baseUrl: string;
  enabled: boolean;
  models: OllamaModelConfig[];
}

interface RouterConfig {
  url: string;
  apiPath: string;
  jwtSecret: string;
  mtlsCertPath: string;
  mtlsKeyPath: string;
}

interface WorkerConfig {
  id: string;
  name: string;
  type: 'local' | 'cloud-gpu';
  capabilities: string[];
  maxConcurrentJobs: number;
  heartbeatIntervalMs: number;
  jobPollIntervalMs: number;
}

interface LoggingConfig {
  level: 'debug' | 'info' | 'warn' | 'error';
  format: 'json' | 'text';
}

export interface Config {
  worker: WorkerConfig;
  router: RouterConfig;
  ollama: OllamaConfig;
  zimage: ZImageConfig;
  logging: LoggingConfig;
}

let cachedConfig: Config | null = null;

export async function loadConfig(): Promise<Config> {
  if (cachedConfig) return cachedConfig;

  const configPath = path.join(__dirname, '..', 'config', 'default.json');
  const file = await fs.readFile(configPath, 'utf-8');
  const parsed = JSON.parse(file);

  // Override with environment variables
  if (process.env.WORKER_ID) parsed.worker.id = process.env.WORKER_ID;
  if (process.env.ROUTER_URL) parsed.router.url = process.env.ROUTER_URL;
  if (process.env.JWT_SECRET) parsed.router.jwtSecret = process.env.JWT_SECRET;
  if (process.env.OLLAMA_BASE_URL) parsed.ollama.baseUrl = process.env.OLLAMA_BASE_URL;
  if (process.env.LOG_LEVEL) parsed.logging.level = process.env.LOG_LEVEL;

  cachedConfig = parsed as Config;
  return cachedConfig;
}

export function getConfig(): Config {
  if (!cachedConfig) {
    throw new Error('Config not loaded. Call loadConfig() first.');
  }
  return cachedConfig;
}