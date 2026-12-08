import { loadConfig } from '../src/config.js';
import { OllamaAdapter } from '../src/adapters/ollama.js';
import { ZImageAdapter } from '../src/adapters/zimage.js';
import { RouterClient } from '../src/router-client.js';

async function main() {
  const config = await loadConfig();
  const ollamaAdapter = new OllamaAdapter();
  const zimageAdapter = new ZImageAdapter();
  const routerClient = new RouterClient();

  console.log('=== Health Check ===');
  console.log(`Worker ID: ${config.worker.id}`);
  console.log(`Router URL: ${config.router.url}`);
  console.log('');

  // Check Ollama
  console.log('Checking Ollama...');
  const ollamaStart = Date.now();
  const ollamaReady = await ollamaAdapter.checkHealth();
  const ollamaLatency = Date.now() - ollamaStart;
  if (ollamaReady) {
    const models = await ollamaAdapter.listModels();
    console.log(`  ✓ Ollama ready (${ollamaLatency}ms)`);
    console.log(`  Models: ${models.length} available`);
    for (const model of models.slice(0, 5)) {
      console.log(`    - ${model}`);
    }
    if (models.length > 5) {
      console.log(`    ... and ${models.length - 5} more`);
    }
  } else {
    console.log(`  ✗ Ollama not available (${ollamaLatency}ms)`);
  }
  console.log('');

  // Check Z-Image
  console.log('Checking Z-Image...');
  const zimageStart = Date.now();
  const zimageReady = await zimageAdapter.checkHealth();
  const zimageLatency = Date.now() - zimageStart;
  if (zimageReady) {
    console.log(`  ✓ Z-Image ready (${zimageLatency}ms)`);
    console.log(`  Max concurrent: ${zimageAdapter.getMaxConcurrent()}`);
  } else {
    console.log(`  ✗ Z-Image not available (${zimageLatency}ms)`);
  }
  console.log('');

  // Check Router connectivity
  console.log('Checking Router connectivity...');
  const routerStart = Date.now();
  try {
    // Just try to connect to the router health endpoint
    const response = await fetch(`${config.router.url}/api/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    const routerLatency = Date.now() - routerStart;
    if (response.ok) {
      console.log(`  ✓ Router reachable (${routerLatency}ms)`);
    } else {
      console.log(`  ✗ Router returned ${response.status} (${routerLatency}ms)`);
    }
  } catch (error) {
    const routerLatency = Date.now() - routerStart;
    console.log(`  ✗ Router unreachable (${routerLatency}ms): ${error instanceof Error ? error.message : String(error)}`);
  }
  console.log('');

  // Summary
  console.log('=== Summary ===');
  const allHealthy = ollamaReady && zimageReady;
  console.log(`Overall: ${allHealthy ? 'HEALTHY' : 'DEGRADED'}`);
  console.log(`Ollama: ${ollamaReady ? 'OK' : 'FAIL'}`);
  console.log(`Z-Image: ${zimageReady ? 'OK' : 'FAIL'}`);

  process.exit(allHealthy ? 0 : 1);
}

main().catch((err) => {
  console.error('Health check error:', err);
  process.exit(1);
});