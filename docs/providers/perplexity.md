# Perplexity Agent API

Set `PERPLEXITY_API_KEY` in the deployment environment, or enter a key in the protected admin provider panel after configuring `PROVIDER_CREDENTIAL_ENCRYPTION_KEY` and PostgreSQL. The key remains server-side and is sent only to `https://api.perplexity.ai/v1/agent`.

The adapter uses Perplexity's current Agent API and Open Responses style streaming events. Add a model identifier accepted by the API, then run the admin's real streamed generation verification before granting access to users. The adapter forwards the selected identifier, chat transcript, and output-token limit; it preserves streamed text, token/cache/reasoning usage, and provider-reported USD request cost when returned.

The Agent API documentation does not describe a model-discovery endpoint, so this integration deliberately requires an administrator-entered model identifier instead of guessing a catalogue URL or listing unverified models. Streaming web citations can appear in generated text, but the current chat data model does not persist the Agent API's structured source-result objects; do not treat this integration as the platform's complete cited-research workflow.

Perplexity ended support for Sonar Chat Completions on September 27, 2026 and recommends the Agent API for new projects. OmniAI uses the Agent API endpoint documented at `/v1/agent`; synchronous and streaming legacy Sonar requests may still work during the provider's transition but are not used here.

No live provider request has been made in this environment. Live verification requires an active Perplexity API key and a model available to that account.

References:

- [Agent API quickstart](https://docs.perplexity.ai/docs/agent-api/quickstart)
- [Migrate from Sonar to the Agent API](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/overview)
