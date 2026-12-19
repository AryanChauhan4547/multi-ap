<img src="https://capsule-render.vercel.app/api?type=waving&color=0:111827,50:312e81,100:6d28d9&height=200&section=header&text=Omni%20AI&fontSize=52&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=Multi-provider%20AI%20workspace%20%C2%B7%20Cloud%20models%20%C2%B7%20Local%20Ollama&descAlignY=58&descSize=18" alt="Omni AI banner" width="100%" />

<div align="center">
<img src="https://skillicons.dev/icons?i=ts,nextjs,react,postgres,docker,nodejs&theme=dark" alt="TypeScript, Next.js, React, PostgreSQL, Docker and Node.js" />
</div>

<div align="center">

# Omni AI

### A multi-provider AI workspace for cloud models and local Ollama workers

[Overview](#overview) · [Capabilities](#capabilities) · [Architecture](#architecture) · [Run locally](#run-locally) · [Contribute](#contributing)

</div>

Omni AI brings several model providers and local inference workers into one web application. The repository is named multi-ap; **Omni AI** is the product name. It is actively developed, and this README distinguishes existing code from work that still needs completion or deployment-specific configuration.

> Before deploying or relying on a feature, review [Development Status](DEVELOPMENT_STATUS.md), the [roadmap](docs/development-roadmap.md), [deployment setup](docs/deployment/setup.md), and [security documentation](docs/security/).

## Overview

Omni AI is designed around a single workspace for selecting models, starting conversations, comparing outputs, and connecting cloud inference with local workers. The codebase includes a Next.js web interface, server-side provider integrations, persistent PostgreSQL data, and authenticated worker jobs.

The repository contains provider adapters for OpenAI, Anthropic, Google Gemini, xAI, DeepSeek, Alibaba DashScope, OpenRouter, Mistral, Cohere, Perplexity, Moonshot/Kimi, Groq, Amazon Bedrock, Ollama, and FreeLLMAPI. An adapter in source does not mean that a provider is configured, enabled, available under your account, or validated in a particular deployment. Configure secrets on the server and verify each model before enabling it.

## Model catalog and availability

The [catalog update](https://github.com/AryanChauhan4547/multi-ap/commit/1ab778d) targets 200 chat models and 103 image models. Availability varies with provider credentials, region, plan and quota. Verify a model with a small request before offering it to users.

| To check | Start here |
| --- | --- |
| Which models appear in the main lineup | [Flagship models](src/lib/flagship-models.ts) |
| How image and chat labels are synchronized | [Catalog sync](scripts/sync-image-and-model-labels.mjs) |
| Which plans expose a model | [Subscription plan seeds](scripts/seed-subscription-plans.mjs) |

## Capabilities in the repository

- **Chat workspace:** conversation workflows, model selection, message rendering, attachments, and streamed responses.
- **Cloud and local inference:** provider adapters for cloud APIs and authenticated work routed to Ollama workers.
- **Provider configuration:** model and provider administration backed by server-side credentials.
- **Identity and access:** credentials authentication, optional Google OAuth configuration, and session-backed application access.
- **Usage controls:** usage records and reservations are part of the application data model; configure and verify limits for your deployment.
- **Guest workflows:** a bounded guest flow exists, with remaining comparison, abuse-control, and browser verification work tracked in the status and roadmap.
- **Persistent application data:** PostgreSQL and Prisma models for accounts, conversations, messages, providers, usage, and related records.
- **Operations:** Docker and Compose files, database migration commands, environment examples, and a standalone Node.js start path.

The application is not represented as a finished, production-certified SaaS. Some product areas remain incomplete, and live provider, identity, email, billing, and infrastructure behavior depends on deployment configuration. See the linked status and deployment documents for the current state.

## Architecture

~~~text
Browser
  │
  ▼
Next.js App Router ───────── PostgreSQL
  │                              ▲
  ├── Server-side provider layer │ Prisma
  │     ├── Cloud model APIs     │
  │     └── Groq streaming       │
  │
  └── Authenticated worker jobs ─── Ollama workers
~~~

Provider secrets belong in deployment secrets or the server-side encrypted credential store. They must not be sent to the browser or committed to the repository. Worker requests are authenticated and associated with the requesting application context; review the security notes before exposing workers or a public deployment.

## Technology

- Next.js App Router, React, and TypeScript
- PostgreSQL and Prisma
- NextAuth for authentication
- Tailwind CSS and project UI components
- Node.js built-in test runner
- Docker and Docker Compose for self-hosted deployment
- Cloud provider APIs and local Ollama workers

Use a Node.js release permitted by the engines field in package.json: 22.23.4 or newer within the supported major-version ranges listed there.

## Run locally

### Prerequisites

- A compatible Node.js release and npm
- PostgreSQL for the full application
- Provider credentials only for the providers you want to test
- Optional Ollama installation and a reachable worker for local inference

### Install

~~~bash
git clone https://github.com/AryanChauhan4547/multi-ap.git
cd multi-ap
npm ci
cp .env.example .env
~~~

Edit the environment file for your local database and authentication setup. Add only provider credentials you intend to use. Never commit local environment files or production secrets.

Apply migrations and start the development server:

~~~bash
npm run db:deploy
npm run dev
~~~

For provider setup, trusted-host configuration, email delivery, owner bootstrap, credential encryption, and Docker deployment, follow [deployment setup](docs/deployment/setup.md). Some registration and AI features remain unavailable until their required services and secrets are configured.

### Useful commands

~~~bash
npm run dev
npm run build
npm run start
npm run lint
npm test
npx tsc --noEmit
npm run db:validate
npm run db:deploy
~~~

The test command runs the Node.js test files under tests/*.test.mjs. Other scripts may need a configured database or service. Run checks against your current checkout and report the actual result; this README does not imply that a command has passed in every environment.

## Live Application & Deployment

- **Active Local Runtime:** `http://127.0.0.1:3000` (standalone Next.js server backed by local PostgreSQL).
- **Public Live Link Setup:** No public cloud domain or tunnel is attached to this checkout yet. To publish a live URL and display it at the top of this repository:
  - **Quick HTTPS Tunnel:** Install `cloudflared` (`brew install cloudflared`) and run `cloudflared tunnel --url http://127.0.0.1:3000`, or deploy the container/Next.js build to Vercel, Fly.io, Railway, or a TLS reverse proxy.
  - **Attach URL to GitHub:** Once you have a live HTTPS domain, update your GitHub repository homepage link with `gh repo edit AryanChauhan4547/multi-ap --homepage "https://your-live-domain"`.

The repository includes a multi-stage Dockerfile and a Compose configuration for PostgreSQL, migrations, and the application. Deployment requires environment-specific setup, including a database, a secure authentication secret, a trusted HTTPS URL, and any email or provider services you intend to enable.

For a manual Node deployment, install locked dependencies, configure secrets, apply database migrations, build, and start:

~~~bash
npm ci
npm run db:deploy
npm run build
npm run start
~~~

Use the deployment guide for exact environment variables and owner bootstrap. Do not expose an internet-facing deployment until you have reviewed authentication, trusted proxy, database, credential, backup, and provider configuration for that environment.

## Security and privacy

- Keep provider keys, authentication secrets, and database credentials out of source control.
- Do not expose an Ollama worker directly to an untrusted network.
- Configure trusted proxy and host settings only for infrastructure that enforces them.
- Treat provider and guest features as deployment-sensitive; read the security notes and roadmap.
- Do not put real user data or secrets into demo environments.
- Report vulnerabilities privately using the process in [SECURITY.md](./SECURITY.md) and [security documentation](docs/security/).

## Ownership & Proprietary License

- **License:** Protected under [`LICENSE`](./LICENSE) (**All Rights Reserved** by Aryan Chauhan / `@AryanChauhan4547`). Public visibility is for portfolio showcase and inspection only; cloning, hosting, copying, or redistributing for third-party deployment is not permitted without written permission.
- **Repository Security:** Enforced via [`CODEOWNERS`](./.github/CODEOWNERS) (`* @AryanChauhan4547`), [`SECURITY.md`](./SECURITY.md), and protected `main` branch rules (force-push and deletion disabled).

## Project documentation

- [Development status](DEVELOPMENT_STATUS.md)
- [Development roadmap](docs/development-roadmap.md)
- [Deployment setup](docs/deployment/setup.md)
- [Security policy & ownership](SECURITY.md)
- [Proprietary license](LICENSE)
- [Environment variable reference](.env.example)

---

<div align="center">

Developed & owned by [Aryan Chauhan](https://github.com/AryanChauhan4547) · All Rights Reserved.

</div>
