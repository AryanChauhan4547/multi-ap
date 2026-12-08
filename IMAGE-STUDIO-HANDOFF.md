# IMAGE-STUDIO-HANDOFF.md

## Summary
Upgraded OmniAI Image Studio (`/workspace/media`, `/workspace/image`, `/workspace/media/image-gen`) into a neutral-surface creative generation and non-destructive editing workspace, while fixing local image generation and prompt enhancement.

## Root Cause Fixes
- **`local-z-image` generation failure**: `.local/z-image-venv/bin/python` pointed to a missing `cpython-3.12-macos-aarch64-none` runtime. Restored Python 3.12 via `uv python install 3.12`, cleaned stale `.local/z-image.lock`, and added stderr tail reporting in `src/lib/providers/local-z-image.ts`.
- **Prompt enhancement failure**: `/api/chat/enhance` now tries all configured operational text models and falls back to `buildLocalEnhancedPrompt()` (`context: 'image'`) when no local/cloud text LLM is reachable.

## Feature Matrix
- **IMPLEMENTED & TESTED**:
  - Text-to-image generation (`local-z-image` `z-image-turbo-q4`), progress SSE, cancellation, error recovery (`ImageStudio.tsx`, `/api/image/generate`).
  - Prompt enhancement (`Enhance` button, `/api/chat/enhance`).
  - Non-destructive Sharp editor (`ImageEditToolsCard.tsx`, `/api/image/edit`): compact top `Color & Tone` bar + presets (`Natural`, `Vivid`, `Cinematic`, `Warm`, `Mono`, `Sepia`), live CSS filter/transform preview, live RGB Histogram (`<canvas>`), Crop & Resize, Rotate/Flip, Lanczos3 2× Upscale, Brush & Eraser, Text & Shapes, Layer stack (visibility, lock, reorder, duplicate, opacity), Format & Meta export (PNG/JPEG/WebP/AVIF, social presets, borders, rounded corners, EXIF strip), Batch Queue + ZIP export, Project Save/Reopen (`/api/image/projects`), Asset Library (`/api/image/assets`), Distraction-free `Expand` canvas, Keyboard shortcuts (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`, `0`), and auto-loading generated images into the editor.
- **PROVIDER-DEPENDENT** (requires configured cloud image/edit APIs):
  - Multi-image `n > 1` batch generation, cloud inpainting/outpainting, object removal/replacement, and cloud AI background removal.

## Verification
- `npx tsc --noEmit`: 0 errors
- Real E2E Generation + Editor Flow (`/workspace/media?tab=image-gen`): `/api/image/generate` `200`, image rendered, auto-loaded into `Edit Tools`, `/api/image/edit` `200`.
- Protected E2E Regression Suite (`run-tier.mjs --tier=protected`): 34 / 34 PASS.
