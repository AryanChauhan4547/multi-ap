# Groq

Set `GROQ_API_KEY` in the server environment or enter it through the protected admin provider panel after configuring database-backed credential encryption. The adapter calls Groq's official OpenAI-compatible Chat Completions API at `https://api.groq.com/openai/v1/chat/completions`, requests `max_completion_tokens`, and streams text. The admin discovery flow reads `/openai/v1/models`, retains active model IDs and any context/output limits returned by Groq, and requires a successful live generation before a model becomes operational.

Groq's model catalogue does not provide per-model token prices in the response. Configure prices in the model registry from the current Groq pricing page if cost estimates are needed. If streamed usage is not returned, OmniAI records estimated token counts; it does not fabricate provider cost.

The adapter and catalogue contract tests use mocked HTTP/SSE responses. No live Groq key was configured, so account access and generations have not been smoke-tested here.

References:

- [Groq Chat Completions API](https://console.groq.com/docs/api-reference)
- [Groq model catalogue and model list endpoint](https://console.groq.com/docs/models)
