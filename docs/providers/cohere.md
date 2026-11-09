# Cohere

Set `COHERE_API_KEY` in the server environment. The adapter uses Cohere's V2 streaming chat endpoint at `https://api.cohere.com/v2/chat`. It sends the complete text message history and the configured output limit. Model discovery uses the authenticated `/v1/models` endpoint with the `endpoint=chat` filter, follows pagination, and excludes deprecated or non-chat models. A model becomes operational only after the admin runs a real streamed generation test.

The dedicated SSE parser consumes text `content-delta` events and final `message-end` usage. It records provider token usage when present; the shared accounting layer estimates only when Cohere omits counts. Catalogue metadata provides context length and feature flags but no token prices.

Contract tests use mocked HTTP/SSE. A live Cohere key and model account were not configured in this environment.

References:

- [Cohere V2 Chat streaming](https://docs.cohere.com/v2/reference/chat-stream)
- [Cohere model catalogue](https://docs.cohere.com/v2/reference/list-models)
