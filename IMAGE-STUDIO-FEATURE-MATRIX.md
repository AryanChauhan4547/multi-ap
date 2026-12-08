# OMNI-AI IMAGE STUDIO — FEATURE COMPLETENESS MATRIX

**Verification Date:** 2026-12-03  
**Scope:** Image Studio Generation, Non-Destructive Sharp Editor, Canvas 2D Tools, Export & Persistence (`/workspace/media`, `/workspace/image`, `/workspace/media/image-gen`). Protected Image Search & 18+ Video Search remain 100% untouched.

## Classification Legend
- **implemented**: End-to-end functional and verified in code/tests.
- **partially implemented**: Core workflow works; advanced sub-options are constrained or client-only.
- **provider-dependent**: Wired to configured provider architecture; requires cloud model/API keys not present in this local environment.
- **blocked**: Requires unavailable external binary/credentials or unsupported format library.

---

## 1. AI Image Generation & Editing
| Feature | Status | Details / Provider Requirements / Limitations |
| :--- | :--- | :--- |
| Text-to-image (`local-z-image` `z-image-turbo-q4`) | **implemented** | Fixed broken Python 3.12 symlink in `.local/z-image-venv`; verified real `256×256` & `1024×1024` generation via `/api/image/generate`. |
| Prompt Enhancement (`Enhance` button) | **implemented** | `/api/chat/enhance` tries operational LLMs and falls back cleanly to `buildLocalEnhancedPrompt()` (`context: 'image'`) when Ollama/cloud LLMs are offline. |
| Aspect Ratio, Quality, Style, Resolution, Seed, Negative Prompt | **implemented** | Model-capability gated (`isLocalModel` restricts `n=1`). |
| Real Progress SSE, Cancel, Retry, Error Details | **implemented** | `LocalZImageAdapter` streams step progress and surfaces stderr failure details. |
| Generated Images Auto-Load into Editor | **implemented** | `ImageStudio` passes `generatedImages` to `ImageEditToolsCard`; latest image auto-loads when editor opens. |
| Multi-image `n > 1`, Cloud Inpainting, Outpainting, Object Removal, AI Background Removal, Sketch/Pose/Depth ControlNet | **provider-dependent** | Requires configured cloud image/edit providers (e.g., OpenAI/Replicate/Fal/Stability) not configured in `.env.local`. |

## 2. Advanced Selection & Masks
| Feature | Status | Details / Technical Dependencies |
| :--- | :--- | :--- |
| Magic Wand (Flood-Fill + Tolerance) | **implemented** | `magicWandSelect()` in `src/lib/image-canvas-tools.ts`; renders translucent cyan mask overlay on canvas. |
| Color Range Selection | **implemented** | `colorRangeSelect()` with soft boundary falloff. |
| Invert Mask & Clear Selection | **implemented** | `invertSelectionMask()` updates overlay cleanly. |
| Lasso, Polygonal Lasso, Edge Refinement, AI Subject/Hair Selection | **partially implemented** | Pixel flood/color-range masks work client-side; freehand polygonal lasso & AI matting are not yet implemented (`AI matting` is **provider-dependent**). |

## 3. Professional Retouching
| Feature | Status | Details / Technical Dependencies |
| :--- | :--- | :--- |
| Clone Stamp (Source Anchor + Radius) | **implemented** | `applyCloneStamp()` copies source pixels to target region with soft falloff. |
| Spot Heal (Neighborhood Ring Blend) | **implemented** | `applyRetouchBrush(..., 'heal')` blends surrounding pixels over blemishes. |
| Dodge & Burn Brushes | **implemented** | `applyRetouchBrush(..., 'dodge' | 'burn')` lightens/darkens pixels non-destructively in editor state. |
| Frequency Separation, Liquify, Mesh Warp, Red-Eye Auto-Detect | **planned** | Requires dedicated mesh/frequency WebGL or worker pipeline; not advertised in UI. |

## 4. Color Management & Photographic Controls
| Feature | Status | Details / Technical Dependencies |
| :--- | :--- | :--- |
| Brightness, Exposure (EV), Contrast, Saturation, Sharpness, Blur, Vignette, Temp, Tint, Grayscale, Sepia | **implemented** | Compact top `Color & Tone` bar with real-time CSS filter preview + server-side `sharp` processing (`/api/image/edit`). |
| Live Pixel RGB Histogram | **implemented** | 48-bin R/G/B `<canvas>` histogram computed from active preview pixels. |
| White Balance Eyedropper | **implemented** | Click neutral pixel on canvas to compute temperature/tint delta. |
| `.cube` 3D LUT Import & Trilinear Application | **implemented** | `parseCubeLut()` + `applyCubeLutToImageData()` with strength slider & bake-to-canvas. |
| RAW Processing, HDR Merge, Panorama Stitch, Focus Stacking, Lens Chromatic Aberration | **blocked** | Requires native `libraw`/OpenCV/Hugin pipelines not installed in project dependencies; not advertised in UI. |

## 5. Composition, Graphic Design & Workflow
| Feature | Status | Details / Technical Dependencies |
| :--- | :--- | :--- |
| Crop Aspect, Resize, Rotate 90°, Flip H/V, Lanczos3 2× Upscale | **implemented** | Server-side `sharp` + live preview. |
| Text & Shape Layers (Alignment, Letter Spacing, Stroke, Opacity, Reorder, Duplicate, Lock, Visibility) | **implemented** | Rendered in preview and composited via SVG in `/api/image/edit`. |
| Brush & Eraser Layer | **implemented** | Canvas 2D stroke layer composited on export. |
| Rule-of-Thirds Guides, Distraction-Free `Expand` Canvas, Keyboard Shortcuts (`Cmd+Z`, `Cmd+Shift+Z`, `0`), Local Draft Recovery | **implemented** | `localStorage` draft autosave (`omni_image_editor_draft_v1`). |

## 6. Export & Persistence
| Feature | Status | Details |
| :--- | :--- | :--- |
| PNG, JPEG, WebP, AVIF, **TIFF** Export | **implemented** | All 5 formats encoded server-side via `sharp` (`/api/image/edit`). |
| EXIF/Metadata Strip, Quality, Social Export Presets, Border, Rounded Corners, Watermark | **implemented** | Processed in `/api/image/edit`. |
| Batch Queue + ZIP Export | **implemented** | Multi-file batch resize/process + `createZipBlob()`. |
| Project Save/Reopen & Asset Library | **implemented** | Persisted via `/api/image/projects` and `/api/image/assets`. |
| PSD Export | **blocked** | No PSD writer dependency installed; intentionally not advertised. |
