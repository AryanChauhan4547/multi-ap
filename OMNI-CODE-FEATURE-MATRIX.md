# OMNI CODE — FEATURE COMPLETENESS MATRIX

Generated: 2026-12-03
Scope: `/workspace/coding` and its internal execution, preview, database, testing, and deployment APIs.

## 1. Workspace Modes & UX Architecture

| Capability | Status | Implementation | Notes / Blockers |
|---|---|---|---|
| **Build Mode (Default)** | Implemented and verified | `src/components/coding-workspace.tsx` | Prompt + Reference + Stack selector + Live Preview dominant pane. |
| **Code Mode** | Implemented and verified | `src/components/coding-workspace.tsx`, `CodingEditorSurface.tsx` | Multi-file explorer, tabs, line numbers, search, format, rename/delete, Terminal with `stdin`. |
| **Database Mode** | Implemented and verified | `DatabaseModePanel.tsx`, `/api/coding/database` | Project-isolated SQLite 3 (`3.54.0`) schema explorer, table browser, SQL runner, destructive confirmation. |
| **Test Mode** | Implemented and verified | `TestModePanel.tsx`, `/api/coding/test` | Real `tsc` transpile diagnostics, `node --test`, `py_compile`, `unittest`, `javac`, `gcc`, `g++`, `rustc` + AI Fix handoff. |
| **Deploy Mode** | Implemented and verified | `DeployModePanel.tsx` | Production `.zip` export, `Dockerfile` / `vercel.json` / `render.yaml` generator, env var audit. |
| **Preview Only Mode** | Implemented and verified | `coding-workspace.tsx` | Hides editor, explorer, and AI panels so generated app fills viewport. |
| **Command Library** | Implemented and verified | `CodingCommandLibrary.tsx`, `coding-commands.ts` | Inflated `100,000` count removed; displays exact curated project command count (`103`). |

## 2. Language & Runtime Capability Registry

Source of truth: `src/lib/omni-code/runtime-registry.ts` & `GET /api/coding/runtimes`.

| Language / Runtime | Host Binary / Engine | Status | Execution / Preview Mode |
|---|---|---|---|
| **HTML / CSS / JS** | Browser Sandbox (`iframe`) | Implemented and verified | Isolated `srcDoc` live preview |
| **React (JSX/TSX)** | `ts.transpileModule` + React 18 | Implemented and verified | `/api/coding/compile-preview` -> `srcDoc` |
| **JavaScript (Node.js)** | `node v26.14.0` | Implemented and verified | Console (`stdin`/`stdout`) + Persistent HTTP Server Proxy |
| **TypeScript** | `ts.transpileModule` + `node` | Implemented and verified | Console (`stdin`/`stdout`) + Diagnostics |
| **Python** | `python3 3.15.2` | Implemented and verified | Console (`stdin`/`stdout`) + Persistent HTTP Server Proxy (`/api/coding/server`) |
| **SQL (SQLite)** | `sqlite3 3.54.0` | Implemented and verified | Isolated per-project `.sqlite` DB + Database Mode |
| **Java** | `javac / java 17.0.21.1` | Implemented and verified | Console compile + execute (`stdin`/`stdout`) |
| **C** | `gcc` (Apple clang 21.0.0) | Implemented and verified | Console compile + execute (`stdin`/`stdout`) |
| **C++** | `g++` (Apple clang 21.0.0) | Implemented and verified | Console compile + execute (`stdin`/`stdout`) |
| **Rust** | `rustc 1.100.1` | Implemented and verified | Console compile + execute (`stdin`/`stdout`) |
| **Ruby** | `ruby 2.6.10` | Implemented and verified | Console execute (`stdin`/`stdout`) |
| **Swift** | `swift 6.4.2` | Implemented and verified | Console execute (`stdin`/`stdout`) |
| **Bash** | `bash 3.2.57` | Implemented and verified | Isolated temp workspace execution |
| **Go** | `go` (not installed) | Infrastructure-dependent | Returns honest `RUNTIME_UNAVAILABLE` until `go` is installed |
| **PHP** | `php` (not installed) | Infrastructure-dependent | Returns honest `RUNTIME_UNAVAILABLE` until `php` is installed |
| **C# (.NET)** | `dotnet` (not installed) | Infrastructure-dependent | Returns honest `RUNTIME_UNAVAILABLE` until `.NET SDK` is installed |
| **Flutter / Mobile** | `flutter` (not installed) | Infrastructure-dependent | Requires Flutter SDK + iOS/Android simulator infrastructure |
| **Kotlin / Julia / Lua / Elixir / Haskell / R / Perl / Scala / Solidity / Wasm** | Not installed | Planned / Infrastructure-dependent | Not exposed as fake working options |

## 3. Security & Isolation Controls

- **Zero host secret exposure**: `/api/coding/run`, `/api/coding/server`, and `/api/coding/test` strip `DATABASE_URL`, `AUTH_SECRET`, and AI provider keys, setting `HOME` and `TMPDIR` to the isolated temp workspace.
- **Authenticated Preview Proxy**: `/api/coding/preview/[sessionId]/[[...path]]` verifies `session.userId === user.id`, forwards requests only to `127.0.0.1:<ephemeralPort>`, enforces per-user session caps (`max 2`) and 10-minute idle TTL cleanup.
- **Origin-isolated browser preview**: `CodingPreviewBrowser` uses `sandbox="allow-scripts allow-forms allow-modals"` without `allow-same-origin` for `srcDoc` apps.
