---
name: omniai-gpu-engineering
description: 60 FPS GPU/CPU budgets, WebGL2 shader lifecycle via webgl2-utils.ts, DPR caps, visibility gating, and adaptive frame-pacing hysteresis for OmniAI Studio.
---

# OmniAI Studio — GPU & 60 FPS Motion Engineering Skill

## 1. Hard Performance Budgets

- **Target Frame Rate**: 60 FPS (`<= 16.67ms` average frame time, `p95 <= 24ms`) on capable desktop hardware; `>= 50 FPS` minimum under active interaction in browser audits.
- **Zero Idle Loops**: `0` running `requestAnimationFrame` loops when an effect is scrolled offscreen, the browser tab is hidden, or a transition has settled.
- **Zero Per-Frame React `setState`**: Never call React `setState` inside `requestAnimationFrame`, `pointermove`, or `scroll` handlers. Mutate DOM transforms, CSS custom properties, Canvas 2D contexts, or WebGL2 uniforms directly via refs.
- **GPU-Composited Properties Only**: Animate `transform`, `opacity`, `clip-path`, and canvas/WebGL pixels. Avoid per-frame layout reads/writes (`width`, `height`, `top`, `left`, `box-shadow` blur storms).

## 2. WebGL2 Shader Harness (`src/components/motion/webgl/webgl2-utils.ts`)

All fullscreen GLSL ES 3.00 effects MUST use `createFullscreenShader()` and `resizeCanvasToContainer()`:
- **Context Creation**: `{ alpha: true, antialias: false, powerPreference: 'default', preserveDrawingBuffer: false }`.
- **Aspect-Ratio Uniforms**: Always pass `u_resolution` (CSS or backing pixel dimensions) and normalize UVs with `aspect = u_resolution.x / max(u_resolution.y, 1.0)` to prevent squashed geometry (as fixed in `MetaballMorphing.tsx`).
- **DPR Caps**:
  - Ambient / background shader surfaces: `maxDpr = 1.5` (`Math.min(1.5, window.devicePixelRatio || 1)`).
  - Crisp interactive transitions & foreground canvases: `maxDpr = 2`.
- **Deterministic Cleanup**: Always call `shader.dispose()` (`deleteBuffer`, `deleteVertexArray`, `deleteProgram`), cancel `requestAnimationFrame`, disconnect `ResizeObserver`/`IntersectionObserver`, and remove listeners on unmount.
- **Graceful Fallback**: If WebGL2 context creation or shader compilation returns `null`, render a clean CSS/SVG editorial fallback—never throw uncaught errors or leave a blank black box.

## 3. Bounded Entity Limits

- **Particle Systems** (`InteractiveParticleCloud`, `ParticleAttraction`, `DataFlowParticles`): `<= 160` particles in `full` mode, `<= 70` in `balanced` mode.
- **Shatter / Geometry Shards** (`GlassShatter`, `WorkspaceChoreographyOrchestrator` canvas modes): `<= 48` shards.
- **Pointer Trail Pools** (`PhotoTrail`, `GooeyCursorTrail`): `<= 8` active nodes.

## 4. Dual Visibility Gating & Adaptive Hysteresis

- **Dual Gate**: Every continuous loop MUST gate on BOTH:
  1. `useElementVisibility(ref)` (`src/components/motion/useElementVisibility.ts`, IntersectionObserver)
  2. `useMotion().isPageVisible` (`src/providers/MotionProvider.tsx`, Page Visibility API)
- **GSAP Strict Mode Safety**: Register plugins once via `ensureGsapPlugins()` (`src/lib/motion/gsap-setup.ts`) and wrap timelines/ScrollTriggers in `gsap.context()` so React 19 Strict Mode double-mounts never leak listeners or duplicate tweens.
- **Adaptive Step-Down**: `MotionProvider` (`src/lib/motion/capabilities.ts`) steps down `full -> balanced` only after 2 consecutive slow frame windows (`avgFrameMs > 24 || p95FrameMs > 36`) and caps high-tier desktops at `balanced` so transient jank never freezes UI motion to `static`.
- **Presence Timers**: `usePresenceState` (`src/lib/motion/presence.ts`) cancels pending timeouts and RAF handles on unmount and rapid toggles to prevent memory leaks.

## 5. Protected-File & Architecture Safety

- Never modify `src/app/layout.tsx`, `tailwind.config.ts`, or any of the 28 checksum-protected files in `docs/redesign/protected-checksums.sha256` to inject global canvases or WebGL contexts.
- Keep `WorkspaceChoreographyOrchestrator.tsx` overlays strictly `pointer-events-none` and bounded to `300ms–460ms` durations.
