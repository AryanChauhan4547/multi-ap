# Mac Worker Setup

## Prerequisites
- Node.js 20+
- Ollama installed and running: `brew install ollama && ollama serve`
- Pull models: `ollama pull llama3.1:8b && ollama pull qwen2.5:7b`

## Install worker
```bash
cd local-worker
npm install
cp .env.example .env
# edit .env: set ROUTER_URL, AI_ROUTER_JWT_SECRET (match server), WORKER_ID
npm run build
```

## Run
```bash
npm start
# or dev: npm run dev
```

## launchd (auto-start)
```bash
mkdir -p ~/.local/share/omniai-worker
cp scripts/com.omniai.local-worker.plist ~/Library/LaunchAgents/
# edit plist: replace YOUR_USERNAME, set env vars
launchctl load ~/Library/LaunchAgents/com.omniai.local-worker.plist
launchctl start com.omniai.local-worker
```

## Health check
```bash
npm run health
```
