# DeepSeek provider

Set `DEEPSEEK_API_KEY` in the server environment or secret manager. The adapter uses DeepSeek's Responses API at `https://api.deepseek.com/responses`, sends the complete conversation history, streams semantic SSE events, and sets `store: false`. The API is stateless, so the app supplies prior turns on every request.

Model discovery uses the authenticated `/models` endpoint. Only returned model IDs can be selected for verification, and a model is marked operational only after an admin completes a real generation test.

The shared chat controls do not expose DeepSeek-specific reasoning-effort settings yet. To avoid silently enabling its documented default thinking mode and consuming the output-token budget on hidden reasoning, current requests explicitly set `reasoning.effort` to `none`. Add a user-facing control before enabling reasoning mode.

References:

- [DeepSeek Responses API](https://api-docs.deepseek.com/api/create-response/)
- [DeepSeek model list](https://api-docs.deepseek.com/api/list-models/)
- [DeepSeek thinking mode](https://api-docs.deepseek.com/guides/thinking_mode/)
