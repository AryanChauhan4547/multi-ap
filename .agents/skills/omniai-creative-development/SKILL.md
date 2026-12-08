---
name: omniai-creative-development
description: Permanent OmniAI Studio creative-development, Osmo-inspired motion craftsmanship, 100-animation registry, 60 FPS GPU budgets, protected-file boundaries, and browser verification acceptance criteria.
---

# OmniAI Studio — Creative Development & 100-Animation Engineering Skill

## 1. Core Creative Direction (Osmo-Inspired Craftsmanship)

OmniAI Studio adopts the visual craftsmanship, motion choreography, and interaction discipline of **Osmo Supply** and world-class creative studios (Dennis Snellenberg, Lusion, Locomotive, Studio Freight, Active Theory, Resn, Pangram Pangram, Unseen Studio) adapted to OmniAI's neutral editorial surfaces and **Inter** typography system.

### Mandatory Aesthetic Rules
- **Human-designed editorial precision**: Swiss editorial hierarchy, crisp 1px borders (`--ds-line`), neutral elevated surfaces (`--ds-bg`, `--ds-panel`, `--ds-panel-2`), deliberate whitespace, asymmetric compositions where purposeful.
- **Zero generic AI SaaS tropes**: No neon glow everywhere, no purple/blue decorative gradients, no floating AI brain illustrations, no indiscriminate glassmorphism, no identical SaaS card grids, no unnecessary marketing badges, no listing animation names in public marketing copy.
- **Purposeful motion only**: Every effect must have a real interaction trigger (scroll, pointer, click, route/state transition, streaming token, workflow execution, chart update) and a clear functional or narrative purpose.
- **Always enabled by default**: Do not require users to toggle a "Cinematic Mode" or "Motion Lab". Animations activate naturally on capable devices, step down gracefully under sustained frame drops, and fall back to crisp static layouts on constrained devices or `prefers-reduced-motion: reduce`.

## 2. Approved Skills & Technical Stack

Reuse installed skills without reinstalling:
- **Design & Critique**: `impeccable`, `frontend-design`, `design-taste-frontend`, `high-end-visual-design`, `minimalist-ui`, `ui-ux-pro-max`, `omniai-premium-design`
- **Microinteractions & Motion**: `emil-design-eng`, official `gsap` (ScrollTrigger, Flip, Draggable)
- **GPU & Shaders**: `shader-programming-glsl`, `threejs-*` (WebGL2 / Canvas 2D / CSS 3D)
- **React & Web Standards**: `react-best-practices`, `web-design-guidelines`

### GSAP & WebGL2 Lifecycle Standards
- Register GSAP plugins (`ScrollTrigger`, `Flip`, `Draggable`) exclusively on the client via `src/lib/motion/gsap-setup.ts` (`ensureGsapPlugins()`).
- Wrap all GSAP timelines and ScrollTriggers in `gsap.context()` (`useGsapContext`) so React 19 Strict Mode double-mounts clean up deterministically.
- Never hijack native window scrolling; synchronize scroll effects via passive scroll listeners or GSAP `ScrollTrigger`.
- Zero per-frame React `setState` in animation loops (`requestAnimationFrame`, `pointermove`, `scroll`). Mutate DOM styles, CSS custom properties, Canvas 2D, or WebGL uniforms directly via refs.
- Gate every continuous loop with BOTH `useElementVisibility(ref)` (IntersectionObserver) and `useMotion().isPageVisible` (Page Visibility API).
- Always dispose WebGL buffers/programs, cancel `requestAnimationFrame`, disconnect `ResizeObserver` and `IntersectionObserver`, and remove event listeners on unmount.
- Emit `data-effect="<id>"`, `data-effect-number="<01..100>"`, and `data-quality="<full|balanced|static>"` on every mounted effect root element for deterministic browser verification.

## 3. Complete 100-Animation Inventory

All 100 distinct effects are registered in `src/lib/motion/registry.ts` (`EFFECT_REGISTRY` / `EFFECT_LIST`):

### Original Cinematic Effects (`01`–`10`)
- `01` `glass-shatter` — Glass Shatter (workspace & showcase transitions)
- `02` `silk-page` — Silk Page (landing hero & Overview decorative artwork)
- `03` `flashlight-mode` — Flashlight Mode (tool discovery & focus surfaces)
- `04` `pour-scroll` — Pour Scroll (scroll-driven product storytelling)
- `05` `pond-ripple` — Pond Ripple (eligible Media Studio & showcase surfaces)
- `06` `photo-trail` — Photo Trail (permitted creative imagery & galleries)
- `07` `sunset-scroll` — Sunset Scroll (atmospheric landing & Overview sections)
- `08` `follow-text` — Follow Text (selected expressive headlines)
- `09` `book-flip` — Book Flip (Deep Research & document presentation)
- `10` `liquid-glass` — Liquid Glass (navigation, command palette & floating controls)

### Advanced Page Transitions (`11`–`20`)
- `11` `curtain-reveal` — Curtain Reveal
- `12` `cube-3d-transition` — 3D Cube Transition
- `13` `pixel-dissolve` — Pixel Dissolve
- `14` `liquid-morph-transition` — Liquid Morph Transition
- `15` `masked-window-reveal` — Masked Window Reveal
- `16` `circular-iris-transition` — Circular Iris Transition
- `17` `paper-fold-transition` — Paper Fold Transition
- `18` `perspective-zoom-transition` — Perspective Zoom Transition
- `19` `shared-element-morph` — Shared Element Morph
- `20` `horizontal-panel-wipe` — Horizontal Panel Wipe

### Cursor & Physics (`21`–`30`)
- `21` `magnetic-buttons` — Magnetic Buttons
- `22` `elastic-cursor` — Elastic Cursor
- `23` `cursor-inertia` — Cursor Inertia
- `24` `gooey-cursor-trail` — Gooey Cursor Trail
- `25` `particle-attraction` — Particle Attraction
- `26` `repulsion-field` — Repulsion Field
- `27` `spring-physics` — Spring Physics
- `28` `cursor-image-lens` — Cursor Image Lens
- `29` `interactive-gravity-field` — Interactive Gravity Field
- `30` `cursor-momentum-tilt` — Cursor Momentum Tilt

### Advanced Scroll (`31`–`40`)
- `31` `multi-layer-parallax` — Multi-layer Parallax
- `32` `card-stack-3d` — 3D Card Stacking
- `33` `horizontal-scroll-gallery` — Horizontal Scroll Gallery
- `34` `scroll-driven-camera` — Scroll-driven Camera
- `35` `scroll-controlled-video` — Scroll-controlled Video
- `36` `elastic-scroll-grid` — Elastic Scroll Grid
- `37` `sticky-chapter-reveal` — Sticky Chapter Reveal
- `38` `scroll-driven-svg-drawing` — Scroll-driven SVG Drawing
- `39` `radial-scroll-carousel` — Radial Scroll Carousel
- `40` `scroll-driven-zoom-tunnel` — Scroll-driven Zoom Tunnel

### Kinetic Typography (`41`–`50`)
- `41` `masked-text-reveal` — Masked Text Reveal
- `42` `character-stagger` — Character Stagger
- `43` `word-cascade` — Word Cascade
- `44` `text-scramble` — Text Scramble
- `45` `rolling-text` — Rolling Text
- `46` `wave-typography` — Wave Typography
- `47` `variable-font-morph` — Variable Font Morph
- `48` `text-outline-drawing` — Text Outline Drawing
- `49` `radial-text-marquee` — Radial Text Marquee
- `50` `perspective-text-rotation` — Perspective Text Rotation

### Advanced WebGL & Visual Effects (`51`–`60`)
- `51` `orbit-system-3d` — 3D Orbit System
- `52` `fluid-shader-distortion` — Fluid Shader Distortion
- `53` `interactive-particle-cloud` — Interactive Particle Cloud
- `54` `procedural-fabric-waves` — Procedural Fabric Waves
- `55` `optical-refraction-lens` — Optical Refraction Lens
- `56` `dynamic-caustic-lighting` — Dynamic Caustic Lighting
- `57` `gpu-smoke-simulation` — GPU Smoke Simulation
- `58` `interactive-voxel-field` — Interactive Voxel Field
- `59` `metaball-morphing` — Metaball Morphing
- `60` `procedural-ink-diffusion` — Procedural Ink Diffusion

### Images & Galleries (`61`–`70`)
- `61` `infinite-draggable-gallery` — Infinite Draggable Gallery
- `62` `image-displacement-reveal` — Image Displacement Reveal
- `63` `cover-flow-3d` — 3D Cover Flow
- `64` `layered-image-slider` — Layered Image Slider
- `65` `masonry-layout-morph` — Masonry Layout Morph
- `66` `image-accordion` — Image Accordion
- `67` `filmstrip-motion` — Filmstrip Motion
- `68` `image-lens-zoom` — Image Lens Zoom
- `69` `polaroid-scatter` — Polaroid Scatter
- `70` `depth-tiles-carousel` — Depth Tiles Carousel

### Navigation & Control Motion (`71`–`80`)
- `71` `expanding-navigation` — Expanding Navigation
- `72` `morphing-menu-icon` — Morphing Menu Icon
- `73` `elastic-tab-indicator` — Elastic Tab Indicator
- `74` `staggered-dropdown` — Staggered Dropdown
- `75` `sidebar-accordion-motion` — Sidebar Accordion Motion
- `76` `command-palette-reveal` — Command Palette Reveal
- `77` `contextual-popover-morph` — Contextual Popover Morph
- `78` `dock-magnification` — Dock Magnification
- `79` `breadcrumb-slide-transition` — Breadcrumb Slide Transition
- `80` `animated-segmented-control` — Animated Segmented Control

### AI & Workflow Animations (`81`–`90`)
- `81` `streaming-text-reveal` — Streaming Text Reveal
- `82` `agent-activity-pulse` — Agent Activity Pulse
- `83` `workflow-signal-propagation` — Workflow Signal Propagation
- `84` `node-connection-drawing` — Node Connection Drawing
- `85` `task-completion-morph` — Task Completion Morph
- `86` `approval-gate-transition` — Approval Gate Transition
- `87` `model-selection-morph` — Model Selection Morph
- `88` `live-progress-ring` — Live Progress Ring
- `89` `message-layout-transition` — Message Layout Transition
- `90` `execution-timeline-animation` — Execution Timeline Animation

### Advanced Application Interactions (`91`–`100`)
- `91` `animated-chart-morph` — Animated Chart Morph
- `92` `data-flow-particles` — Data Flow Particles
- `93` `drag-and-drop-inertia` — Drag-and-drop Inertia
- `94` `expandable-detail-morph` — Expandable Detail Morph
- `95` `skeleton-to-content-transition` — Skeleton-to-Content Transition
- `96` `spatial-notification-stack` — Spatial Notification Stack
- `97` `interactive-comparison-slider` — Interactive Comparison Slider
- `98` `panel-resize-spring` — Panel Resize Spring
- `99` `animated-number-interpolation` — Animated Number Interpolation
- `100` `success-checkmark-drawing` — Success Checkmark Drawing

## 4. Deep Component-Level Integration Requirements

- Mount effects across `/`, `/auth`, `/workspace`, `/workspace/chat`, `/workspace/ai-studio`, `/workspace/research`, `/workspace/search`, `/workspace/media`, `/workspace/projects`, `/workspace/knowledge`, `/workspace/data-lab`, `/workspace/agents`, `/workspace/history`, `/workspace/usage`, `/workspace/plans`, `/workspace/settings`, and subtle functional controls only on `/admin`.
- Never place heavy GPU or distortion effects over editable text inputs, ordinary data tables, research body prose, external browser webpages, or restricted media players.
- Never fabricate model responses, agent activity, workflow runs, or metrics solely to show an animation.
- Never restore retired Coding Workspace or Compare Models.

## 5. Performance Budgets (60 FPS Target)

- **Frame budget**: Target 60 FPS (`<= 16.67ms` average frame time, `p95 <= 24ms`) on capable desktop hardware.
- **Idle CPU/GPU**: Zero running `requestAnimationFrame` loops when offscreen, tab hidden, or settled.
- **Canvas DPR cap**: Cap canvas backing resolution at `min(1.5, devicePixelRatio)` for balanced/ambient surfaces and `min(2, devicePixelRatio)` for crisp transitions.
- **Bounded entities**: Particle systems `<= 160` particles on desktop (`<= 70` balanced); shard counts `<= 48`; trail pools `<= 8`.
- **Adaptive hysteresis**: `MotionProvider` steps down `full -> balanced` only after 2 consecutive slow windows (`avgFrameMs > 24 || p95FrameMs > 36`) and caps high-tier desktops at `balanced` so transient jank never freezes UI motion.

## 6. Protected Functionality & Immutable Checksums

- **Never touch** the 28 files listed in `docs/redesign/protected-checksums.sha256` without explicit authorization (including `src/app/layout.tsx`, `tailwind.config.ts`, `AdultVideoSearch.tsx`, `VideoSearchStudioClient.tsx`, `ImageSearchGallery.tsx`, `GoogleImageSearchPanel.tsx`, and `src/lib/media-providers/*`).
- Never rewrite `docs/redesign/protected-checksums.sha256` to hide edits.
- Preserve Inter font system, auth, RBAC, billing, user data, CSP, and standalone Image Search / 18+ Video Search isolation.

## 7. Browser Verification Acceptance Criteria

An effect is **not verified** merely because its component exists in source code or renders a static DOM node. To mark `verifiedStatus: 'verified'`, browser verification must confirm:
1. Mounted on its designated production route (`data-effect` and `data-effect-number` present).
2. Real user interaction (click, pointer move, scroll, keyboard, or state change) triggers genuine visual movement, transform delta, canvas pixel mutation, or SVG path progression.
3. Zero console errors, zero uncaught page errors, zero WebGL shader compilation errors.
4. Clean accessibility (`aria-label`, keyboard operability, `prefers-reduced-motion: reduce` static fallback).
5. Representative FPS and frame-pacing within budget (`>= 50 FPS` under active interaction on capable hardware).

## 8. 1,000-Animation Enforcement & Quality Architecture (`MOTION-0001`–`MOTION-1000`)

- **Manifest Source of Truth**: `src/lib/motion/manifest-1000.ts` (emitted to `docs/motion/manifest-1000.json`, validated by `scripts/validate-motion-manifest.mjs` and `tests/motion-manifest-1000.test.mjs`).
- **Exact 15-Category Quotas (Total = 1,000)**:
  - `webgl-shader-3d`: 100 | `page-workspace-transition`: 80 | `cursor-physics`: 80 | `scroll-driven`: 80 | `kinetic-typography`: 60
  - `button-control`: 80 | `navigation-sidebar-tab`: 60 | `menu-dropdown-dialog`: 70 | `chat-composer-model`: 60 | `image-gallery-media`: 80
  - `workflow-agent-paperclip`: 60 | `chart-research-dataviz`: 60 | `form-input-settings`: 50 | `loading-notification-status`: 40 | `theme-layout-transform`: 40
- **Strict Tier Distribution**: `200 S+` (experimental WebGL/shaders/3D/optical) + `300 S` (physics/choreography/spatial/typography) + `500 A+` (polished functional open/close/controls/model-switching).
- **10-Dimension Quality Rubric (Target >= 90/100)**: Visual originality, technical sophistication, fluidity, easing quality, interaction responsiveness, contextual placement, visual continuity, functional usability, performance, accessibility.
- **Anti-Glass-Shatter Overuse**: Never use `GlassShatter` as a universal page transition. Every workspace uses a deterministic, non-blocking transition identity via `WorkspaceChoreographyOrchestrator.tsx`; `GlassShatter` is strictly restricted to targeted cinematic transitions (e.g. Media Studio jump).
- **Mandatory Open & Close Presence**: Overlays, dialogs, command palettes, dropdown menus, drawers, and popovers MUST animate both opening AND closing using `usePresenceState` (`src/lib/motion/presence.ts`) with rapid interruptibility.
- **Flagship Model Switching**: Always use the custom animated portal listbox (`src/components/model-selector.tsx`) with morphing provider emblem, elastic sliding highlight pill, real capability metadata footer, and coordinated `ChatComposer` spectral sweep.
- **20-Batch Checkpoint Progression**: Implement in verified batches of 50 (`Batch 1..20`). Never mark `'planned'` entries as implemented or verified; report exact verified counts truthfully in `CODEX-TAKEOVER-CHECKPOINT.md`.

## 9. Modular OmniAI Motion Skill Suite (Cross-References)

For focused execution, consult the 5 modular OmniAI Studio motion skills alongside this master reference:
- **[`omniai-motion-master`](../omniai-motion-master/SKILL.md)** — Core architecture, always-enabled policy, OS Reduce Motion override, Anti-Glass-Shatter discipline, `usePresenceState`, and protected-checksum boundaries.
- **[`omniai-s-tier-animation`](../omniai-s-tier-animation/SKILL.md)** — S (95/100) & S+ (98/100) internal quality rubrics, kinetic typography discipline, flagship `ModelSelector` choreography, and anti-slop rules.
- **[`omniai-gpu-engineering`](../omniai-gpu-engineering/SKILL.md)** — 60 FPS budgets, `webgl2-utils.ts` shader lifecycle, DPR caps, bounded entity limits, dual visibility gating, and adaptive hysteresis.
- **[`omniai-motion-coverage`](../omniai-motion-coverage/SKILL.md)** — Complete route/component inventory (`docs/motion/route-component-coverage.json` & `docs/motion/coverage-audit.md`), truthful 5-stage counting, and honest capacity discipline.
- **[`omniai-motion-browser-audit`](../omniai-motion-browser-audit/SKILL.md)** — Live browser verification acceptance gates, two-mode Reduce Motion matrix, open/close presence testing, and checksum regression verification.
