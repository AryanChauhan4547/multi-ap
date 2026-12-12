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

## Deployment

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
- Report vulnerabilities privately using the process in [security documentation](docs/security/).

## Contributing

Focused issues and pull requests are welcome.

1. Read [Development Status](DEVELOPMENT_STATUS.md) and the relevant roadmap entry before starting work.
2. Open an issue for larger changes so behavior and boundaries can be discussed.
3. Keep pull requests focused and explain the user-visible effect and design choices.
4. Add or update tests for changed behavior, especially provider failures, authorization, data isolation, and usage accounting.
5. Run relevant type, lint, test, and build checks, and list the commands and results in the pull request.
6. Keep credentials, generated files, local databases, and unrelated formatting changes out of the patch.

## Project documentation

- [Development status](DEVELOPMENT_STATUS.md)
- [Development roadmap](docs/development-roadmap.md)
- [Deployment setup](docs/deployment/setup.md)
- [Security documentation](docs/security/)
- [Environment variable reference](.env.example)

---

<div align="center">

Built in public by [Aryan Chauhan](https://github.com/AryanChauhan4547) · Contributions and thoughtful feedback are welcome.

</div>
