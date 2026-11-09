# Anthropic and Gemini text providers

The server includes direct text streaming adapters for OpenAI Responses, Anthropic Messages, and the Gemini Generate Content API. Each adapter uses a fixed provider endpoint, obtains credentials from server environment variables or the encrypted provider store, rejects redirects, disables response caching, and applies a request timeout.

## Configure

Set ANTHROPIC_API_KEY for Anthropic and GEMINI_API_KEY for Gemini in the server secret store, or configure an encrypted credential through the owner dashboard. Select a discovered model or enter its exact provider model ID and run its real generation verification. A model remains unavailable until that test succeeds.

The adapters map common user and assistant text messages into provider-specific request formats. Anthropic receives a separate system field; Gemini receives systemInstruction and maps assistant turns to the provider's model role. Provider event streams are parsed separately so provider-specific completion and usage fields are retained.

Anthropic `max_tokens` and Gemini `MAX_TOKENS` endings are treated as incomplete responses. Partial text and final reported usage remain available to the route's failure/persistence accounting, rather than being presented as a complete answer. See [Anthropic stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) and [Gemini finish reasons](https://ai.google.dev/api/generate-content#FinishReason).

These adapters are implemented but have not been live-tested in this environment because provider keys and a database are unavailable. Features beyond text streaming, including images, tools, audio, and provider-specific reasoning controls, are not advertised or enabled here.
