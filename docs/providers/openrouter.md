# OpenRouter

Set `OPENROUTER_API_KEY` in the server environment. Requests use the official `https://openrouter.ai/api/v1/chat/completions` endpoint with the exact model identifier selected by the user/admin. Model discovery uses the authenticated `/api/v1/models` catalogue, filtered to text-output models. Each model must still pass OmniAI Studio's real generation verification before it is made operational.

Streaming requests ask OpenRouter to include usage. The stream parser retains prompt/completion tokens, cached and reasoning token details, provider-reported USD cost, text deltas, and independent model errors. After a successful generation check, the server re-reads the official catalogue and stores its description, context/output limits, modalities, supported parameters, and per-million-token prices. Browser-supplied metadata does not set billing values. Since OpenRouter routes across model providers, the model ID always remains the OpenRouter model slug; this does not create direct credentials or bypass upstream billing, account access, or OpenRouter routing.

Contract tests use mocked HTTP and SSE responses. A live OpenRouter key and account were not configured in this environment.

References:

- [OpenRouter chat completion API](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request)
- [OpenRouter model catalogue](https://openrouter.ai/docs/api/api-reference/models/get-models)
- [OpenRouter streamed usage fields](https://openrouter.ai/blog/announcements/smarter-charts-inline-svgs-and-live-usage-accounting/)
