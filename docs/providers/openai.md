# OpenAI provider setup

The OpenAI adapter sends requests from the server to the fixed Responses API endpoint. API credentials are never sent to the browser. Requests disable provider-side storage, use a timeout, reject redirects, and stream text back to the authenticated client.

## Configure and verify

1. Set OPENAI_API_KEY in the server environment.
2. Complete database migration and owner bootstrap.
3. In the Admin Dashboard, add the provider model identifier to the database registry.
4. Use the provider verification form to submit that exact model identifier and a short prompt.
5. Marking the model OPERATIONAL requires a successful streamed response. A failed check leaves the model unavailable to regular users.

The application does not discover model identifiers automatically. The operator must confirm that the model identifier is valid for the OpenAI account. Trial entitlements must refer to operational identifiers using the provider:model-id format, for example openai:MODEL_ID.

Token usage is recorded from the provider response when present. Provider cost is shown only when pricing has been configured in the registry; the application does not claim a cost estimate when the price is unknown. Provider spend is separate from platform billing entitlements.
