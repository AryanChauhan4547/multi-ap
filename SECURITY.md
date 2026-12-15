# Security Policy & Repository Protection

## Ownership & Access Control

- **Canonical Owner**: Aryan Chauhan (`@AryanChauhan4547`)
- **Primary Branch Protection**: `main` enforces [`CODEOWNERS`](./.github/CODEOWNERS) ownership (`* @AryanChauhan4547`), blocks force-pushes, and blocks branch deletions.
- **License**: All source files are governed by the proprietary `All Rights Reserved` terms in [`LICENSE`](./LICENSE). Public read visibility does not grant permission to copy, clone for deployment, redistribute, or fork for external use.

> **Note on GitHub Visibility:** By GitHub platform design, any repository set to **Public** can be read/cloned by external viewers. Changing visibility to **Private** is the only platform mechanism that blocks external `git clone` and forks outright. Branch protection + `CODEOWNERS` + proprietary licensing ensure no third party can alter `main`, claim ownership, or lawfully reuse the codebase.

## Secrets & Credentials Hygiene

- Never commit `.env`, `.env.*`, API keys, database credentials, signing secrets, or session tokens (enforced via `.gitignore`).
- All provider keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `NVIDIA_API_KEY`, `COHERE_API_KEY`, `CLOUDFLARE_API_KEY`, `HF_TOKEN`, `POLLINATIONS_API_KEY`, etc.) remain server-side only and are never exposed to client bundles.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it privately to the repository owner (`@AryanChauhan4547`) via GitHub Security Advisories (`Security -> Advisories -> Report a vulnerability`) rather than opening a public issue.

Please include:
1. Affected route, file, or endpoint
2. Reproduction steps or proof of concept
3. Potential impact assessment
