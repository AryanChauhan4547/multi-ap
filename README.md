<div align="center">

<h1>OmniAI Studio</h1>

<p>
  <strong>Hybrid local & cloud AI workspace built for Groq SSE streaming, local macOS Ollama workers, and BYOK provider routing.</strong>
</p>

<p>
  <a href="#verification">
    <img src="https://img.shields.io/badge/TypeScript-Strict-18181B?style=flat&logo=typescript&logoColor=3178C6" alt="TypeScript Strict" />
  </a>
  <a href="#verification">
    <img src="https://img.shields.io/badge/Tests-1%2C430_Passing-18181B?style=flat&logo=checkmarx&logoColor=10B981" alt="1,430 Tests Passing" />
  </a>
  <a href="#routing-matrix">
    <img src="https://img.shields.io/badge/Inference-Groq_SSE_%2B_Ollama-18181B?style=flat&logo=ollama&logoColor=white" alt="Groq SSE + Ollama" />
  </a>
  <a href="#security--reliability">
    <img src="https://img.shields.io/badge/Worker_Auth-HMAC--SHA256_JWT-18181B?style=flat&logo=jsonwebtokens&logoColor=38BDF8" alt="HMAC-SHA256 JWT" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-18181B?style=flat" alt="MIT License" />
  </a>
</p>

<p>
  <a href="#why-omniai-studio">Why OmniAI</a>  · 
  <a href="#architecture">Architecture</a>  · 
  <a href="#core-capabilities">Capabilities</a>  · 
  <a href="#quick-start">Quick Start</a>  · 
  <a href="#verification">Verification</a>  · 
  <a href="#contributing">Contributing</a>
</p>

</div>

---

> [!IMPORTANT]
> **Single workspace, dual execution:** Route ultra-fast cloud chat over **Groq SSE** with **BYOK** keys, or dispatch private chat (`ollama:*`) and image generation (`local-z-image:*`) directly to your own **local macOS workers** through an authenticated, fault-tolerant job queue.

## Why OmniAI Studio

Most AI interfaces force a tradeoff between fast cloud APIs and private local compute. OmniAI Studio unifies both behind one control plane:

| Capability | Cloud-Only Wrappers | Local-Only GUIs | **OmniAI Studio** |
| :--- | :---: | :---: | :---: |
| **Cloud SSE Token Streaming (Groq)** | Yes | No | **Yes** |
| **Local macOS Chat Workers (`ollama:*`)** | No | Yes | **Yes** |
| **Local Image Generation (`local-z-image:*`)** | No | Limited | **Yes** |
| **BYOK Per-Request Credential Injection** | Partial | N/A | **Yes** |
| **HMAC-SHA256 Worker Auth & Stale-Job Recovery** | No | No | **Yes** |
| **Admin Worker, Job Queue & GPU Controls** | No | No | **Yes** |

---

## Architecture

```mermaid
flowchart LR
    UI["Web Workspace & Admin UI<br/>Chat · Images · Worker & GPU Panels"]
    API["Core API & Auth Gateway<br/>HMAC-SHA256 JWT · BYOK Injection"]
    Queue["Hardened Job Queue<br/>Ownership Checks · Stale-Job Recovery"]
    Groq["Groq Cloud Provider<br/>SSE Streaming"]
    Ollama["Local macOS Worker<br/>ollama:* Chat Models"]
    Image["Local Image Worker<br/>local-z-image:* Pipeline"]

    UI --> API
    API -->|Cloud Route| Groq
    API -->|Local Route| Queue
    Queue --> Ollama
    Queue --> Image

    style UI fill:#18181B,stroke:#71717A,stroke-width:1.5px,color:#FAFAFA
    style API fill:#1E1B4B,stroke:#818CF8,stroke-width:1.5px,color:#FAFAFA
    style Queue fill:#0F172A,stroke:#38BDF8,stroke-width:1.5px,color:#FAFAFA
    style Groq fill:#052E16,stroke:#22C55E,stroke-width:1.5px,color:#F0FDF4
    style Ollama fill:#18181B,stroke:#A855F7,stroke-width:1.5px,color:#FAFAFA
    style Image fill:#18181B,stroke:#EC4899,stroke-width:1.5px,color:#FAFAFA
```

---

## Core Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Hybrid Local & Cloud Routing</h3>
      <p>Model prefixes automatically determine execution targets without switching interfaces:</p>
      <ul>
        <li><code>ollama:*</code> dispatches chat inference to connected local macOS Ollama workers.</li>
        <li><code>local-z-image:*</code> routes image generation to local worker pipelines.</li>
        <li><strong>Groq SSE</strong> streams low-latency cloud responses via <code>src/lib/providers/groq.ts</code>.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Security & Reliability</h3>
      <p>Built with strict worker trust boundaries and deterministic queue recovery:</p>
      <ul>
        <li><strong>HMAC-SHA256 JWT</strong> verification for worker registration and polling (<code>worker-registry.ts</code>).</li>
        <li><strong>Job Ownership Enforcement</strong> ensures workers only mutate assigned jobs.</li>
        <li><strong>Stale-Job Recovery</strong> automatically reclaims orphaned tasks (<code>job-queue.ts</code>).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>BYOK Provider Injection</h3>
      <p>Keep credentials decoupled from deployment infrastructure:</p>
      <ul>
        <li>Dynamic per-request <strong>Bring Your Own Key</strong> injection across supported providers.</li>
        <li>Clean provider abstraction layer built for adding new inference backends.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Admin & GPU Control Plane</h3>
      <p>Built-in operational visibility for self-hosted hardware and job pipelines:</p>
      <ul>
        <li>Dedicated <strong>Admin API routes</strong> and dashboard panels for live worker monitoring.</li>
        <li>Real-time job queue inspection and <strong>GPU controls</strong> for local compute nodes.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Routing Matrix

| Target Prefix / Provider | Execution Layer | Workload | Transport |
| :--- | :--- | :--- | :--- |
| `groq` | Cloud (`src/lib/providers/groq.ts`) | Text / Chat Inference | Server-Sent Events (SSE) |
| `ollama:*` | Local macOS Worker | Text / Chat Inference | Authenticated Job Queue |
| `local-z-image:*` | Local macOS Worker | Image Generation | Authenticated Job Queue |
| **BYOK Providers** | Dynamic Per-Request | Cloud Inference | Provider API |

---

## Quick Start

### Prerequisites

- **Node.js** and **npm**
- **Ollama** *(optional — required only for `ollama:*` local macOS worker routing)*

### Install & Verify Locally

```bash
# 1. Clone the repository
git clone [https://github.com/AryanChauhan4547/multi-ap.git](https://github.com/AryanChauhan4547/multi-ap.git)
cd multi-ap

# 2. Install dependencies
npm install

# 3. Run typecheck, lint, production build, and test suite
npx tsc --noEmit && npm run lint && npm run build && npm test
```

> [!TIP]
> Configure your local environment variables and worker credentials as documented in the repository setup docs before connecting local macOS workers or cloud BYOK providers.

<details>
<summary><strong>Explore Core Architecture Modules</strong></summary>
<br />

| File / Subsystem | Purpose |
| :--- | :--- |
| `src/lib/providers/groq.ts` | Groq provider adapter and SSE response streaming |
| `worker-registry.ts` | Worker registration and HMAC-SHA256 JWT authentication |
| `job-queue.ts` | Job dispatch, ownership enforcement, and stale-job recovery |
| `index.ts` | Core entry and typed subsystem wiring |
| Admin Routes & UI Panels | Worker lifecycle, queue observability, and GPU control plane |

</details>

---

## Verification

All static analysis, build, and automated test gates are verified locally:

| Quality Gate | Command | Status |
| :--- | :--- | :--- |
| **TypeScript Strict Check** | `npx tsc --noEmit` | Passing |
| **Linting** | `npm run lint` | Passing |
| **Production Build** | `npm run build` | Passing |
| **Automated Test Suite** | `npm test` | **1,430 Passing** |

---

## Roadmap

- [x] Hybrid cloud (Groq SSE) and local macOS worker (`ollama:*`, `local-z-image:*`) routing
- [x] HMAC-SHA256 worker JWT auth, job ownership enforcement, and stale-job recovery
- [x] BYOK credential injection and Admin Worker / Job / GPU control panels
- [x] 1,430-test automated verification suite
- [ ] Containerized Docker production packaging
- [ ] Public open-source `v1.0` launch and contributor onboarding docs

---

## Contributing

Contributions, issues, and feature requests are welcome:

1. **Fork** the repository and create a branch (`git checkout -b feat/your-feature`).
2. **Verify** all quality gates pass locally:
   ```bash
   npx tsc --noEmit && npm run lint && npm test
   ```
3. **Commit** with a clear message (`git commit -m "feat: add your feature"`).
4. **Open a Pull Request** outlining the motivation, architecture impact, and test coverage.

---

<div align="center">
  <sub>Licensed under the <a href="LICENSE"><strong>MIT License</strong></a> · Built by <a href="https://github.com/AryanChauhan4547"><strong>Aryan Chauhan</strong></a></sub>
</div>
