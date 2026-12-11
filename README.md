<div align="left">

# OmniAI Studio

**Full-stack AI workspace engineered for hybrid local and cloud inference, hardened worker queues, and BYOK provider routing.**

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-18181B?style=flat-square&logo=typescript&logoColor=white)](#verification--quality-gates)
[![Tests](https://img.shields.io/badge/Tests-1%2C430_Passing-18181B?style=flat-square)](#verification--quality-gates)
[![License: MIT](https://img.shields.io/badge/License-MIT-18181B?style=flat-square)](LICENSE)

</div>

---

## Overview

OmniAI Studio unifies cloud LLM streaming and local macOS compute into a single full-stack platform. Requests are authenticated, queued, and routed dynamically—sending low-latency streaming prompts to cloud providers like Groq while dispatching local chat and image workloads to self-hosted macOS workers.

---

## Architecture

```text
┌───────────────────────────────────────────────────────────────────┐
│                      Web Client & Admin UI                        │
│        (Chat · Image Generation · Worker / Job / GPU Panels)      │
└───────────────────────────────┬───────────────────────────────────┘
                                │
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│                  Core API, Auth & Job Queue                       │
│   • HMAC-SHA256 Worker JWT Auth   • Job Ownership Enforcement     │
│   • Stale-Job Recovery            • BYOK Credential Injection     │
└──────────────┬────────────────────────────────────┬───────────────┘
               │                                    │
               ▼                                    ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│     Cloud Inference Layer    │     │   Local macOS Worker Pool    │
│  • Groq Provider (SSE)       │     │  • ollama:* (Local Chat)     │
│  • BYOK Provider Routing     │     │  • local-z-image:* (Images)  │
└──────────────────────────────┘     └──────────────────────────────┘
```

---

## Core Capabilities

### Hybrid Local & Cloud Routing
- **Local Chat Workers (`ollama:*`):** Routes chat workloads directly to connected local macOS Ollama workers.
- **Local Image Generation (`local-z-image:*`):** Dispatches image generation jobs to local worker pipelines.
- **Groq SSE Streaming:** Native Groq provider integration (`src/lib/providers/groq.ts`) with Server-Sent Events (SSE) for real-time token streaming.
- **BYOK (Bring Your Own Key):** Dynamic per-request provider credential injection without hardcoding user secrets.

### Security & Queue Reliability
- **HMAC-SHA256 Worker Authentication:** Signed JWT verification for worker registration and job polling (`worker-registry.ts`).
- **Job Queue Hardening:** Strict job ownership enforcement and automated stale-job recovery (`job-queue.ts`).

### Admin & Infrastructure Controls
- **Admin API & UI Panels:** Dedicated routes and dashboard views to monitor and manage connected workers, active/queued jobs, and GPU controls.

---

## Quick Start

### Prerequisites
- **Node.js** and **npm**
- **Ollama** *(optional — required only for local `ollama:*` macOS worker routing)*

### Local Setup

1. **Clone the repository**
   ```bash
   git clone [https://github.com/AryanChauhan4547/multi-ap.git](https://github.com/AryanChauhan4547/multi-ap.git)
   cd multi-ap
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Copy the repository's environment template and add your local/provider credentials before starting the app.

4. **Build and verify**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   npm test
   ```

---

## Verification & Quality Gates

All core checks are validated before release:

| Check | Command | Status |
| :--- | :--- | :--- |
| **Type Safety** | `npx tsc --noEmit` | Passing |
| **Linting** | `npm run lint` | Passing |
| **Production Build** | `npm run build` | Passing |
| **Automated Tests** | `npm test` | **1,430 passing** |

---

## Contributing

Contributions, bug reports, and pull requests are welcome:

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/your-change`)
3. Run the verification suite (`npx tsc --noEmit && npm run lint && npm test`)
4. Commit your changes (`git commit -m "feat: describe your change"`)
5. Push the branch and open a Pull Request

---

## License

Released under the **MIT License**. See [`LICENSE`](LICENSE) for details.
