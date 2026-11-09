# Chat attachments

Open `/workspace/chat`. Use the paperclip for documents, presentations, spreadsheets, and text/code files, or the image button for PNG, JPEG, and WebP. Files can also be dropped into the composer; clipboard images can be pasted. Preview cards show filenames, extracted character counts, a text preview, and removal controls. A message can contain only attachments. Document reading progress is shown before sending.

## Supported inputs

- Typed messages: **1,000,000 characters**, with a visible composer counter and the same server limit. Oversized paste is rejected with an explanation and the existing draft preserved, rather than silently keeping just the first portion. Document text has a separate allowance of **200,000 extracted characters total**. The composed prompt is bounded at 1,220,000 characters including headers. Model context, provider quota, subscription, and rate limits still apply; these are not unlimited-text guarantees. Characters and tokens are different units; no 10-billion-token request support is claimed.
- Up to **ten files**, including up to **four images**, per message. Documents can be up to **10 MB each**; images and plain text/code files remain limited to 1 MB each.
- Documents: PDF, Word **DOCX**, PowerPoint **PPTX**, Excel **XLSX**, OpenDocument ODT/ODP/ODS, RTF, and EPUB. Old binary DOC/PPT/XLS files must be saved to DOCX/PPTX/XLSX first. Macro-enabled and encrypted files are rejected. Selectable PDF text, spreadsheet values, slide text/notes, and document text are extracted server-side. OCR and embedded visual/chart interpretation are not implemented: upload page/chart images separately for visual questions. Scanned PDFs without selectable text receive a clear error.
- UTF-8 text/code includes TXT, Markdown, CSV/TSV, JSON/JSONL, JavaScript/TypeScript, Python, HTML/CSS/SCSS, SQL, YAML/XML, logs, C/C++, Java, Go, Rust, Ruby, PHP, shell, LaTeX, TOML/INI, SRT, and VTT. Code, spreadsheet formulas, macros, and document scripts are never executed.
- Image input currently uses Gemini. Adding an image turns off Auto mode to keep it on the supported provider. Other providers' image adapters, audio/video, image generation, executable data analysis, and complete ChatGPT feature parity remain incomplete.
- Images are decoded and checked server-side, rejected when malformed or over 16 megapixels, and normalized to JPEG at up to 1024 pixels per side. Metadata is stripped. Downscaling can reduce tiny-text/detail recognition.

## Persistence and access

The additive `20261119_chat_attachments` migration adds a JSONB attachment array to messages; `20261120_ten_chat_attachments` expands its count constraint without changing existing messages. Extracted text and normalized images are saved in the existing account-owned conversation; original binary documents are not retained or downloadable. Deleting that conversation/account follows existing database cascades. Attachments increase database/storage/backup size. This implementation does not use public storage or remote URL fetching.

Document uploads go to authenticated, same-origin `/api/chat/documents`, with rate and access checks and a bounded body reader. Parsing runs in a separate Node process with a 256 MB JS heap cap, 25-second deadline, at most two simultaneous readers per process, and no inherited application secrets. ZIP documents are checked for expansion/count/size limits, traversal, duplicate entries, encryption, and macro parts before parsing. OCR and extraction of embedded attachments are disabled. Parser fetch is disabled. These are resource controls, not a claim that the child process is an OS security sandbox. No model request is made until the user sends the message.

Gemini 3.5 Flash's configured context cap is now 1,048,576 tokens, and maximum selectable output is 65,536 tokens. Both limits were rechecked using the live model catalogue without a generation request. The earlier 8,192 and 131,072 context caps were application restrictions. Other models retain their verified limits. Current prompt/file content is never silently truncated; older retained history can be dropped under the existing context policy, with a notification. Output and a safety margin are reserved within the application's fitted context budget.

Runtime: use Node >=22.23.4 on the 22 line, >=24.22.1 on the 24 line, or >=26.12.1. `officeparser@8.6.0` and `yauzl@3.4.0` are pinned. Next.js standalone tracing includes the isolated reader and PDF runtime assets. All nine formats were also exercised from the generated standalone package.

History responses return authenticated image URLs instead of embedding base64 images in every history page. Image reads check conversation ownership and use private, no-store caching and nosniff headers. The model receives full attached text and inline image bytes, including retained images on later turns. Files are user-provided context, never executed as code. Ordinary authentication, subscription, rate-limit, transaction, and quota checks remain in force. Image inputs reserve additional token capacity; provider-reported usage remains authoritative, with a conservative image allowance when usage is unavailable.

References: [Gemini image input](https://ai.google.dev/gemini-api/docs/image-understanding), [OfficeParser](https://github.com/harshankur/officeParser), [yauzl](https://github.com/thejoshwolfe/yauzl).

## Verification

Unit coverage checks real raster decoding/resizing, MIME mismatch and invalid image rejection, excessive pixel counts, filenames, file count/text limits, context accounting/history, and Gemini inline parts. Run the authenticated local live fixture with:

```sh
TEST_ATTACHMENTS=true TEST_PROVIDER=gemini LOCAL_MODEL_ID=gemini-3.5-flash TEST_BASE_URL=http://localhost:3217 node --env-file=.env.local scripts/test-local-chat-http.mjs
```

The fixture requires the local development database and a working configured Gemini model. It generates a red image and a text marker, checks the real model reads both, checks a follow-up turn, verifies saved files and private image retrieval, and rejects an anonymous or second-account read. Successful fixtures retain immutable usage evidence. Browser interaction and visual appearance require separate validation.

For nine document types plus the long-message boundary:

```sh
TEST_DOCUMENTS=true TEST_LONG_MESSAGE=true TEST_PROVIDER=gemini LOCAL_MODEL_ID=gemini-3.5-flash TEST_BASE_URL=http://localhost:3217 node --env-file=.env.local scripts/test-local-chat-http.mjs
```

Use `TEST_LONG_ONLY=true` instead to retest only the historical 100,000-character generation path. It verifies generation and exact unchanged persistence, rejects a message above the current input maximum, and checks Auto Mode accepts the prompt. A first live long request received Google UNAVAILABLE; a subsequent attempt passed before the current daily quota exhaustion. For the new 1,000,000-character boundary, `scripts/test-pause-stream-integration.mjs` verifies real PostgreSQL persistence and controlled-stream resume in the isolated integration database without external model calls. Provider availability remains independent of the configured input limit.
