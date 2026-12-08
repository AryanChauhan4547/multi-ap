import { loadConfig } from '../src/config.js';
import { RouterClient } from '../src/router-client.js';
import { OllamaAdapter } from '../src/adapters/ollama.js';
import { ZImageAdapter } from '../src/adapters/zimage.js';
import os from 'node:os';

async function main() {
  const config = await loadConfig();
  const routerClient = new RouterClient();
  const ollamaAdapter = new OllamaAdapter();
  const zimageAdapter = new ZImageAdapter();

  console.log('Checking local services...');

  const ollamaReady = await ollamaAdapter.checkHealth();
  let ollamaModels: string[] = [];
  if (ollamaReady) {
    ollamaModels = await ollamaAdapter.listModels();
    console.log(`Ollama ready with ${ollamaModels.length} models:`, ollamaModels.join(', '));
  } else {
    console.log('Ollama not available');
  }

  const zimageReady = await zimageAdapter.checkHealth();
  console.log(`Z-Image: ${zimageReady ? 'ready' : 'not available'}`);

  const registration = {
    workerId: config.worker.id,
    name: config.worker.name,
    type: config.worker.type,
    capabilities: config.worker.capabilities,
    maxConcurrentJobs: config.worker.maxConcurrentJobs,
    ollamaModels,
    zimageEnabled: zimageReady,
    systemInfo: {
      cpuCount: os.cpus().length,
      totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
      platform: os.platform(),
      arch: os.arch(),
    },
  };

  console.log('Registering with router...');
  const success = await routerClient.register(registration);

  if (success) {
    console.log('Registration successful!');
    process.exit(0);
  } else {
    console.error('Registration failed!');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Registration error:', err);
  process.exit(1);
});