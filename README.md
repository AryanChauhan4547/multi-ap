# OmniAI Studio

An AI workspace for combining cloud inference with local model workers in one application. Cloud chat can stream from Groq; local requests can be routed to connected Ollama workers. Provider credentials are configured server-side or supplied through the BYOK flow.

## What it includes

- **Hybrid routing:** cloud chat streaming and authenticated jobs for local Ollama workers.
- **Provider integrations:** provider adapters and model configuration in the admin workspace.
- **Conversation workflows:** chat history, attachments, model selection, and multi-model comparison.
- **Security boundaries:** worker authentication, job ownership checks, provider credential protection, and usage reservations.
- **Operations:** PostgreSQL-backed state, admin controls, and Docker Compose deployment files.

This repository is actively developed. Some providers and product areas require deployment credentials or remain incomplete; see [development status](DEVELOPMENT_STATUS.md), the [roadmap](docs/development-roadmap.md), and [deployment notes](docs/deployment/setup.md) for the current limits.

## Architecture

```text
Browser workspace
       │
       ▼
Next.js application ─── PostgreSQL / Prisma
       │
       ├── Cloud provider adapters (including Groq SSE)
       │
       └── Authenticated job queue ─── Local Ollama workers
```

The application and worker processes keep provider credentials on the server side. Review the security and deployment documentation before exposing a deployment publicly.

## Stack

- Next.js App Router, React, TypeScript
- PostgreSQL and Prisma
- Node.js test runner
- Docker Compose for a self-hosted deployment
- Groq streaming and local Ollama workers

## Local setup

### Requirements

Use a Node.js version allowed by the `engines` field in `package.json`, plus PostgreSQL for the full application.

1. Clone the repository and install the locked dependencies:

   ```bash
   git clone https://github.com/AryanChauhan4547/multi-ap.git
   cd multi-ap
   npm ci
   ```

2. Create a local environment file and configure the database, authentication, and any provider credentials you plan to use:

   ```bash
   cp .env.example .env
   ```

   See [deployment setup](docs/deployment/setup.md) and the comments in `.env.example`. Keep real credentials out of source control.

3. Apply database migrations and start the development server:

   ```bash
   npm run db:deploy
   npm run dev
   ```

### Quality checks

Run the checks supported by the current package scripts:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

`npm test` runs the Node.js tests under `tests/*.test.mjs`. Additional integration scripts under `scripts/test-*.mjs` have their own database and environment requirements. This README does not claim a passing result; use the commands above against the revision you intend to ship.

## Deployment

A Dockerfile and Compose configuration are included. Follow [deployment setup](docs/deployment/setup.md) for required secrets, database migration, owner bootstrap, provider setup, and known deployment limitations. Validate the Compose stack in the target environment before exposing it publicly.

## Contributing

Issues and focused pull requests are welcome. Before proposing a change:

1. Read [development status](DEVELOPMENT_STATUS.md) and the relevant documentation.
2. Keep secrets, local database files, and generated artifacts out of commits.
3. Run the applicable type, lint, test, and build checks.
4. In a pull request, describe behavior changes and include the verification you ran.

## Project notes

- [Development status](DEVELOPMENT_STATUS.md)
- [Roadmap and known gaps](docs/development-roadmap.md)
- [Deployment setup](docs/deployment/setup.md)
- [Security documentation](docs/security/)
