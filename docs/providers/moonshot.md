# Moonshot AI (Kimi)

Configure `MOONSHOT_API_KEY` in the server environment, or save a provider key in the protected admin provider panel after setting `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` and PostgreSQL. Credentials remain server-side.

The adapter uses Moonshot's OpenAI-compatible `https://api.moonshot.ai/v1/chat/completions` streaming endpoint and sends `max_completion_tokens`. The admin model catalogue reads the authenticated `/v1/models` endpoint and stores the context and capability flags returned per model. Catalogue entries are not enabled for users until an administrator runs a real streamed generation test. Text deltas and standard chat-completion token usage are parsed. Moonshot's model-list response does not establish token prices; administrators can enter verified input and output prices per million tokens on each registered model in the admin dashboard. Prices are audited, and unknown prices remain blank instead of being estimated from stale assumptions.

Automated adapter and catalogue tests use mocked HTTP responses. A live Moonshot API key and an account-enabled model are required for a real provider smoke test.

Official references:

- [Kimi API overview](https://www.kimi.ai/help/kimi-api/api-overview)
- [Kimi Chat API documentation](https://platform.kimi.ai/docs/api/chat)
- [Kimi model list API](https://platform.kimi.ai/docs/api/list-models)
