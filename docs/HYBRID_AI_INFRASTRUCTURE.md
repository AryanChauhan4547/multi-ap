# Hybrid AI Infrastructure

## Environments
1. Cloud: OpenAI, Anthropic, Gemini, DeepSeek, Groq
2. Mac Local Worker: Ollama + Z-Image via secure outbound HTTPS job queue
3. Cloud GPU: on-demand Start/Stop (modular)

## Routing
- AIRouter singleton selects model/worker
- Job queue: atomic claim, leases, stale recovery, cancel, retry
- Cloud fallback or clear offline message when local worker unavailable
