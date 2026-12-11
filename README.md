<div align="center">
  <img src=".github/banner.svg" alt="OmniAI Studio Banner" width="100%" />

  <br /><br />

  <p>
    <a href="#verification--quality-gates">
      <img src="https://img.shields.io/badge/TypeScript-Strict_Mode-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    </a>
    <a href="#verification--quality-gates">
      <img src="https://img.shields.io/badge/Tests-1%2C430_Passing-10B981?style=for-the-badge&logo=vitest&logoColor=white" alt="Tests Passing" />
    </a>
    <a href="#architecture">
      <img src="https://img.shields.io/badge/Inference-Groq_SSE_%2B_Ollama-6366F1?style=for-the-badge" alt="Hybrid Inference" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-18181B?style=for-the-badge" alt="MIT License" />
    </a>
  </p>

  <p>
    <a href="#-core-capabilities"><strong>Features</strong></a> ·
    <a href="#-system-architecture"><strong>Architecture</strong></a> ·
    <a href="#-quick-start"><strong>Quick Start</strong></a> ·
    <a href="#-verification--quality-gates"><strong>Quality Gates</strong></a> ·
    <a href="#-contributing"><strong>Contributing</strong></a>
  </p>
</div>

---

> [!IMPORTANT]
> **Built for real-world hybrid AI routing:** OmniAI Studio combines low-latency cloud streaming (**Groq SSE + BYOK**) with self-hosted **local macOS workers** (`ollama:*` and `local-z-image:*`) behind an HMAC-SHA256 authenticated job queue.

<!--
  TIP: Jab UI ready ho, apni app ka ek clean dark-mode screenshot (.github/preview.png) add karke neeche wali line uncomment kar dena — visual impact direct 2x ho jayega:
  <p align="center"><img src=".github/preview.png" alt="OmniAI Studio UI Preview" width="100%" /></p>
-->

## ⚡ Core Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🔀 Hybrid Model Routing</h3>
      Dynamically routes requests between cloud streaming providers and local macOS compute:
      <ul>
        <li><code>ollama:*</code> — Local chat inference workers</li>
        <li><code>local-z-image:*</code> — Local image generation pipelines</li>
        <li><strong>Groq SSE</strong> — Low-latency cloud token streaming (<code>src/lib/providers/groq.ts</code>)</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🔐 Hardened Worker Security</h3>
      Production-grade authentication and queue isolation built directly into the core:
      <ul>
        <li><strong>HMAC-SHA256 JWT</strong> worker authentication (<code>worker-registry.ts</code>)</li>
        <li><strong>Job Ownership Enforcement</strong> per worker & request</li>
        <li><strong>BYOK Injection</strong> — Dynamic per-request provider keys</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚙️ Fault-Tolerant Job Queue</h3>
      Engineered to prevent stuck tasks and dropped local compute jobs:
      <ul>
        <li>Automated <strong>stale-job recovery</strong> (<code>job-queue.ts</code>)</li>
        <li>Deterministic worker heartbeats & state tracking</li>
        <li>Clean separation across chat and image worker branches</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🖥️ Admin & GPU Control Plane</h3>
      Full observability and infrastructure management from a unified interface:
      <ul>
        <li>Dedicated <strong>Admin API routes</strong> & dashboard UI panels</li>
        <li>Live worker status & active queue inspection</li>
        <li>Built-in <strong>GPU controls</strong> for local hardware management</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Client["🖥️ Web Client & Admin UI<br/>(Chat · Images · Worker/GPU Panels)"]
    API["🛡️ Core API & Auth Layer<br/>(HMAC-SHA256 JWT · BYOK Injection)"]
    Queue["⚙️ Hardened Job Queue<br/>(Ownership Enforcement · Stale-Job Recovery)"]
    Groq["⚡ Groq Cloud Provider<br/>(SSE Streaming)"]
    Ollama["🦙 Local macOS Worker<br/>(ollama:* Chat Models)"]
    Img["🎨 Local Image Worker<br/>(local-z-image:*)"]

    Client --> API
    API -->|Cloud Stream| Groq
    API -->|Local Dispatch| Queue
    Queue --> Ollama
    Queue --> Img

    style Client fill:#18181B,stroke:#6366F1,stroke-width:2px,color:#F4F4F5
    style API fill:#1E1B4B,stroke:#818CF8,stroke-width:2px,color:#F4F4F5
    style Queue fill:#18181B,stroke:#06B6D4,stroke-width:2px,color:#F4F4F5
    style Groq fill:#064E3B,stroke:#10B981,stroke-width:2px,color:#ECFDF5
    style Ollama fill:#18181B,stroke:#A855F7,stroke-width:2px,color:#F4F4F5
    style Img fill:#18181B,stroke:#EC4899,stroke-width:2px,color:#F4F4F5
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** & **npm**
- **Ollama** *(optional — required only when routing `ollama:*` models to a local macOS worker)*

### Local Setup

```bash
# 1. Clone the repository
git clone [https://github.com/AryanChauhan4547/multi-ap.git](https://github.com/AryanChauhan4547/multi-ap.git)
cd multi-ap

# 2. Install dependencies
npm install

# 3. Verify TypeScript, lint, build, and tests
npx tsc --noEmit && npm run lint && npm run build && npm test
```

<details>
<summary><strong>🔧 Key Core Modules & Worker Architecture</strong></summary>
<br />

| Module | Responsibility |
| :--- | :--- |
| `src/lib/providers/groq.ts` | Groq provider integration and SSE token streaming handler |
| `worker-registry.ts` | HMAC-SHA256 JWT worker registration and verification |
| `job-queue.ts` | Job dispatch, ownership enforcement, and stale-job recovery |
| Admin Routes & Panels | Worker health, job queue monitoring, and GPU controls |

</details>

---

## ✅ Verification & Quality Gates

Every core subsystem is validated across strict static analysis, production builds, and automated tests:

| Gate | Command | Result |
| :--- | :--- | :--- |
| **Type Safety** | `npx tsc --noEmit` | 🟢 **Passing** |
| **Linting** | `npm run lint` | 🟢 **Passing** |
| **Production Build** | `npm run build` | 🟢 **Passing** |
| **Automated Test Suite** | `npm test` | 🟢 **1,430 Passing** |

---

## 🤝 Contributing

Contributions, bug reports, and pull requests are welcome:

1. **Fork** the repository and create a branch (`git checkout -b feat/your-feature`)
2. **Verify** all checks pass locally (`npx tsc --noEmit && npm run lint && npm test`)
3. **Commit** with clear messages (`git commit -m "feat: add your change"`)
4. **Open a Pull Request** describing the motivation and test coverage

---

<div align="center">
  <sub>Released under the <a href="LICENSE"><strong>MIT License</strong></a> · Engineered by <a href="https://github.com/AryanChauhan4547"><strong>Aryan Chauhan</strong></a></sub>
</div>
