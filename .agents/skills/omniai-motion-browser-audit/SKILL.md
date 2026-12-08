---
name: omniai-motion-browser-audit
description: Live browser verification acceptance gates, Playwright audit protocol, OS Reduce Motion test matrix, visual contrast checks, and FPS validation for OmniAI Studio.
---

# OmniAI Studio — Motion Browser Audit & Verification Skill

## 1. Definition of "Verified"

An animation is **NOT** `verified` because its `.tsx` file compiles, exports cleanly, or renders a static DOM node. To mark any effect or batch as `verified`, live browser verification MUST confirm all 6 acceptance gates:

1. **Production Route Mount**: Present on its designated route with `data-effect="<id>"`, `data-effect-number="<01..100>"` (or `data-motion-id="MOTION-XXXX"`), and `data-quality="<full|balanced|static>"`.
2. **Real Interaction Delta**: A real user trigger (click, pointer move, scroll, keyboard navigation, open/close toggle, or route switch) produces measurable visual change—transform/opacity delta, SVG `stroke-dashoffset` progression, Canvas 2D / WebGL2 pixel mutation, or `usePresenceState` phase progression (`entering -> entered -> exiting -> exited`).
3. **Zero Runtime Errors**: `0` console errors, `0` uncaught `pageerror` exceptions, `0` WebGL2 shader compilation/link errors, and `0` React hydration mismatches.
4. **Open & Close Presence Verification**: Dialogs, menus, popovers, command palettes, and `src/components/model-selector.tsx` MUST be tested for BOTH opening AND closing animations plus rapid double-toggle interruptibility.
5. **Visual & Theme Integrity**: Verified in both light and dark modes for text readability (`>= 4.5:1` contrast, e.g., `SunsetScroll` light mode), hero subtitle immediate visibility (preventing `MaskedTextReveal` delay-unit regressions), and undistorted shader aspect ratios (`MetaballMorphing`).
6. **Performance & Accessibility Budget**:
   - Active interaction FPS `>= 50 FPS` (target 60 FPS, `avgFrameMs <= 16.67ms`, `p95 <= 24ms`) on capable desktop hardware.
   - `0` active RAF loops when offscreen or hidden.
   - Clean static fallback under `prefers-reduced-motion: reduce` (`emulateMedia({ reducedMotion: 'reduce' })`) with all content immediately readable (`opacity: 1`).

## 2. Two-Mode OS Reduce Motion Audit Matrix

Because macOS machines frequently run with OS Reduce Motion enabled (`reduceMotion = 1`), every browser audit MUST explicitly control media emulation:
- **Pass A — Active Motion Audit**: Launch browser context with `reducedMotion: 'no-preference'` and verify `data-quality="full"` (or `"balanced"`), active deltas, `WorkspaceChoreographyOrchestrator.tsx` section transitions (confirming `GlassShatter` is NOT firing on every route switch), and `ModelSelector` portal listbox choreography.
- **Pass B — Reduced Motion Accessibility Audit**: Launch or emulate `reducedMotion: 'reduce'` and verify `data-quality="static"`, instant visibility (`opacity: 1`, non-zero bounding box), zero infinite animations, and `0ms` exit in `usePresenceState`.

## 3. Evidence & Regression Artifacts

- Record machine-readable verification evidence in `docs/motion/verification-matrix.json` and phase reports (e.g., `docs/motion/phase1-verification.json`) with timestamps, observed effect IDs, FPS metrics, and screenshot paths under `docs/motion/screenshots/`.
- Verify `shasum -c docs/redesign/protected-checksums.sha256` passes with `0` mismatches after every motion batch.
- Report exact verified counts truthfully—never extrapolate unvisited routes or unclicked overlays as verified.
