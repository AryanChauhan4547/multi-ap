# FreeLLMAPI local gateway

Connected on 2026-11-09 to the existing Docker service at http://127.0.0.1:3001, from [tashfeenahmed/freellmapi](https://github.com/tashfeenahmed/freellmapi). The existing container and its data were preserved. Running image version: v0.16.22, revision b6add3e415bebe6ce93fd42cc8de8581d66ca89d. The ignored source inspection checkout is at `.local/freellmapi`, revision 7f3fece4f9daec0d32877d0a4b8038045dc9daf3; it is not the running service.

## Working route

- OmniAI provider: `freellmapi`; curated models: `qwen3.5-397b` and `dots3-note-preview`.
- Actual upstream model observed in successful streaming output: `Qwen3.5-397B-A17B`, anonymous OVHcloud route. No upstream paid API key was added or reused.
- OmniAI uses the gateway's own unified API credential, encrypted in its provider table. The local connection file `.local/freellmapi-connection.json` is ignored and mode 0600, containing the gateway admin login and unified credential; do not commit or share it. It was generated during first-time gateway setup, not recovered from somebody else's account.
- Chat input is fitted to a 262,144-token context; the application output cap is 8,192 tokens. Text and extracted document text work; images are rejected for this adapter. Existing pause/resume and partial-output handling apply.
- The adapter pins the OVH member `ovh:Qwen3.5-397B-A17B` instead of selecting `auto`/`fusion` or a cross-provider group. This member pin passed real generation verification. The stream parser rejects a different returned model name. Gateway estimates are not presented as measured token usage; the existing application estimation path is used when necessary. Token rates were subsequently configured as zero only after checking the native anonymous OVH keyless entry and fixed route, with no billable upstream account. Token-priced cost estimates are distinct from provider-reported cost measurements; revalidate pricing after gateway configuration changes.
- Dots3 Note Preview is separately verified through the exact anonymous Kilo member. Its keyless gateway entry is scoped to that free model and excluded from automatic fallback. OmniAI uses a 512,000-token context and 65,536-token output cap. Free Kilo routes may collect data for training, so this model requires explicit manual-chat consent before any prompts/files/history are sent, including continuations. It is excluded from automatic routing, guest access, comparison and consensus until those flows implement consent. See free-model-access.md for the real HTTP evidence and provider limits. No maximum-size stress test or intelligence score is claimed.
- The five native flagship choices remain configured independently, with their existing verification states and provider billing/quota requirements. The gateway's Claude compatibility aliases are deliberately excluded because they can route to other models.

[OVHcloud documents](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-getting-started) a limit of **two anonymous requests per minute per IP and model**. The gateway does not remove that limit, guarantee uptime, or supply paid GPT/Claude/Gemini/Grok/DeepSeek access. The upstream repository describes the aggregate free-tier capacity as personal experimentation; it is not one model's context size or unlimited credits.

## Operation

Keep Docker Desktop and container `freellmapi-freellmapi-1` running. On this machine the Docker CLI is `/Applications/Docker.app/Contents/Resources/bin/docker`. Its compose file is `/Users/aryanchauhan/freellmapi/docker-compose.yml`. OmniAI connects to the fixed loopback endpoint only; no URL supplied through the browser can redirect its credential.

Open OmniAI `/admin` to inspect verification state, replace the **gateway unified credential**, list the curated model, or run a real generation test. The native provider API keys belong in their respective cards. The FreeLLMAPI card links to the separate local gateway dashboard. The local signed preview runs with `node --env-file=.env.local scripts/start-local-preview.mjs`; see docs/security/guest-mode.md for the ingress/retention services and bounded guest demo.

For deliberate local reconnection/real verification, run `node --env-file=.env.local --experimental-strip-types scripts/connect-freellmapi-local.mjs` from the OmniAI checkout. This consumes one upstream request, writes encrypted credentials, and activates the model only after the production adapter/parser receives real completed output. Do not run it repeatedly to probe availability or during another credential rotation.

## Validation and boundaries

Offline adapter tests cover fixed destination, authentication headers, output cap, image/model rejection, estimated usage, model substitution, and incomplete streams. Real generation was tested both directly through the gateway and through the production OmniAI adapter with PostgreSQL usage/audit persistence. Application HTTP verification is recorded in DEVELOPMENT_STATUS.md.

The inspected source clone was built locally but is not running. Its dependency audit has unresolved advisories; it is excluded from OmniAI lint/typecheck to avoid treating a separate third-party checkout as application source. The existing Docker image has not received an exhaustive security audit. No public deployment or provider-quota bypass was performed.
