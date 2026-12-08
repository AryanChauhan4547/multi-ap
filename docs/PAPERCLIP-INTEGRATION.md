# OmniAI Studio and Paperclip Integration

## Architecture and data boundaries

OmniAI Studio remains a Next.js application using its existing NextAuth session and PostgreSQL database. Paperclip runs as a separate local service with its own embedded PostgreSQL instance. OmniAI does not read or write Paperclip's database, and Paperclip does not use OmniAI's Prisma schema or migrations.

The integration is a server-side OAuth/MCP client. The browser calls authenticated OmniAI route handlers; those handlers obtain the current OmniAI user, load that user's encrypted Paperclip token, and call the configured MCP service. Paperclip receives the consenting user's identity and company permissions. The integration does not impersonate an agent or create a shared administrator identity.

```text
OmniAI browser --NextAuth--> OmniAI route handler --OAuth bearer/MCP--> Paperclip
       |                          |                                  |
       |                          +-- OmniAI PostgreSQL              +-- embedded PostgreSQL
       +-- loopback :3000                                             loopback :54329
                                  Paperclip service: loopback :3100
```

## Local configuration

In `.env.local`, configure the following values. Keep token encryption material private and do not commit `.env.local`.

```dotenv
PAPERCLIP_INTEGRATION_ENABLED=true
PAPERCLIP_MCP_URL=http://localhost:3100/mcp/paperclip
PAPERCLIP_OAUTH_URL=http://localhost:3100/mcp/oauth
PAPERCLIP_REDIRECT_URI=http://localhost:3000/api/integrations/paperclip/callback
PAPERCLIP_TOKEN_ENCRYPTION_KEY=<a dedicated random base64 key>
```

Generate a key with `openssl rand -base64 32`. The key is dedicated to Paperclip token storage. OmniAI's environment-level `PAPERCLIP_INTEGRATION_ENABLED=false` is a global kill switch. The existing Super Admin feature flag named `paperclip_integration_enabled` can additionally control enablement, role allowlists, and a stable per-user rollout percentage. If that database flag does not exist, the environment switch controls availability.

Both services should bind to loopback only. Run Paperclip with its documented `pnpm install` / `pnpm dev` workflow from its own checkout, and run OmniAI with `npm run dev` from this project. Paperclip's embedded database and backups are under `~/.paperclip/instances/default/`; do not point it at OmniAI's database.

## OAuth and authorization

Paperclip advertises its local OAuth metadata at `/.well-known/oauth-authorization-server` and protected-resource metadata at `/.well-known/oauth-protected-resource/mcp/paperclip`. The installed instance advertises a public client (`token_endpoint_auth_methods_supported: ["none"]`), authorization code with PKCE S256, and scopes `paperclip:read`, `paperclip:write`, `paperclip:configure`, and `offline_access`.

OmniAI dynamically registers as a public client, validates the advertised endpoints and required metadata, generates PKCE and signed state, binds authorization to the MCP resource, and exchanges/refreshes tokens server-side. Read consent requests `paperclip:read offline_access`; task creation requires a separate user consent for `paperclip:write`. OAuth state is bound to the signed-in OmniAI user. Tokens are encrypted before being stored in that user's existing `system_settings` record, and disconnect revokes the remote token before deleting the local record.

To connect, sign into OmniAI, open **Agents** or **Workflows**, choose **Connect with read access**, and review/approve the requested access on Paperclip. Verify the displayed company and agents before authorizing task creation. Paperclip task creation may start an agent run and consume the company's configured execution budget; only submit a real task after explicitly reviewing that consent and budget.

## MCP protocol and supported operations

Use `/mcp/paperclip` as the protocol endpoint; `/mcp/setup` is a setup page. The running service requires a bearer token and returns `401 invalid_token` to anonymous MCP requests. The installed Paperclip implementation uses `server/discover` followed by `tools/list` and `tools/call`; it does not implement the standard MCP `initialize` method. Do not interpret that protocol difference as successful `initialize` support.

OmniAI discovers tool names and schemas for every authorized session before invoking them. The current UI uses `paperclip_connection`, `paperclip_list_agents`, `paperclip_search_tasks`, `paperclip_read_task`, and `paperclip_create_task`. A read-only task history is available in both the Agents and Workflows integration panels. Submission carries an idempotency request ID so the same intent can safely be retried after an uncertain response.

Paperclip controls scheduling, agent availability, execution budgets, and approval gates. A successful task creation response means that Paperclip accepted the task; it does not prove an agent started or completed it. Approval decisions, task cancellation, agent configuration, and resource/cost telemetry are not exposed as controls in this OmniAI panel. Use Paperclip's own UI for those operations unless a future, verified MCP capability is added.

## Security notes

- OmniAI NextAuth remains the only authentication for OmniAI pages and routes.
- Integration routes require the current OmniAI user; API keys and OAuth tokens never enter client state.
- The configured MCP, OAuth, and callback URLs are required to use loopback hosts.
- OAuth client registration uses no client secret; PKCE S256 and a one-time signed state cookie protect the flow.
- User connection records are keyed by OmniAI user ID and encrypted with the dedicated token key.
- Same-origin checks protect task creation and disconnect requests.
- The connected Paperclip company ID is obtained from the authorized `paperclip_connection` tool and supplied to company-scoped calls.
- Task content and agent output are untrusted work data; they do not expand the granted scopes.
- Do not grant broad Paperclip access or start paid agent work for a connectivity check.

## Verification and troubleshooting

Local health checks:

```bash
curl -i http://127.0.0.1:3000/api/health
curl -i http://127.0.0.1:3100/api/health
pg_isready -h 127.0.0.1 -p 54329
curl -i http://127.0.0.1:3100/.well-known/oauth-authorization-server
curl -i http://127.0.0.1:3100/.well-known/oauth-protected-resource/mcp/paperclip
```

An anonymous `401` from `/mcp/paperclip` is expected and confirms that the protected endpoint is not publicly callable without authorization. A live `tools/list` or `paperclip_connection` check requires a user-consented OAuth connection. If OAuth setup fails, first verify loopback service availability, metadata, callback URL equality, the encryption key, OmniAI sign-in, and Paperclip account/organization consent. Never copy access or refresh tokens into logs or browser code.

OmniAI validation commands are `npx prisma validate`, `npx tsc --noEmit`, `npx eslint --quiet .`, `npm test`, `npm run build`, and `npm run test:e2e`. Paperclip has its own build and test scripts; run them from `/Users/aryanchauhan/paperclip` and keep its database separate. The E2E test can use local models and other configured providers; inspect its resource and provider requirements before repeated runs.

## Current acceptance status

Build, typecheck, lint, Prisma validation, and the 267-test unit suite have passed in the current implementation cycle. Both local services and Paperclip's embedded database health have been verified. Anonymous browser smoke checks load the public landing and sign-in pages without browser console or page errors; protected workspace pages redirect to sign-in. Full signed-in browser verification, OAuth consent, live MCP capability calls, and real agent execution remain pending. A previous broad browser E2E run failed at the sign-in redirect stage and must not be described as passing.
