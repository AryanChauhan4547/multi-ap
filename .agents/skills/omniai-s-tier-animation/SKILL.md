---
name: omniai-s-tier-animation
description: S-tier (95/100) and S+-tier (98/100) internal animation quality rubrics, kinetic typography discipline, flagship ModelSelector choreography, and anti-slop craftsmanship for OmniAI Studio.
---

# OmniAI Studio — S & S+ Tier Animation Craftsmanship Skill

## 1. Internal Quality Rubrics: S (95/100) & S+ (98/100)

Every animation in OmniAI Studio is scored across 10 weighted dimensions (10 points each, 100 total):
1. **Visual Originality**: Bespoke choreography rooted in OmniAI's editorial identity; zero recycled SaaS bounce/glow clichés.
2. **Technical Sophistication**: Real physics, GSAP timelines/ScrollTrigger/Flip, SVG path math, or WebGL2 shaders—never fake CSS spin/pulse placeholders.
3. **Fluidity**: Zero frame drops, zero layout thrash, zero subpixel jitter during active motion.
4. **Easing Quality**: Intentional curves from `src/lib/motion/easings.ts` (asymmetric enter/exit, spring overshoot calibrated to mass, snappy exits).
5. **Interaction Responsiveness**: Sub-16ms first-frame response to click, pointer, scroll, or keyboard input; fully interruptible mid-flight.
6. **Contextual Placement**: Mounted where it clarifies hierarchy, state, or spatial origin—never obstructing prose, tables, or text inputs.
7. **Visual Continuity**: Seamless open AND close transitions via `usePresenceState` (`src/lib/motion/presence.ts`) and route transitions via `WorkspaceChoreographyOrchestrator.tsx`.
8. **Functional Usability**: Preserves keyboard navigation, focus management, ARIA roles, and instant operability.
9. **Performance**: Meets 60 FPS GPU/CPU budgets (`<= 16.67ms` avg frame, `0` idle RAF loops).
10. **Accessibility**: Clean contrast in both light and dark modes, plus crisp static fallback under `prefers-reduced-motion: reduce`.

### Tier Thresholds
- **S Tier (Target >= 95/100)**: Physics-driven micro-interactions, spatial choreography, kinetic typography, stateful morphs, and coordinated workspace transitions (e.g., `ModelSelectionMorph`, `ElasticTabIndicator`, `MaskedTextReveal`, `WorkspaceChoreographyOrchestrator`).
- **S+ Tier (Target >= 98/100)**: Flagship experimental WebGL2 shaders, optical refraction, caustic lighting, 3D orbit/metaball fields, and multi-layered spatial scenes (`src/components/motion/webgl/*` using `webgl2-utils.ts`) that maintain 60 FPS and crisp legibility in both themes.

## 2. Flagship Interaction Patterns

### Model Selector (`src/components/model-selector.tsx`)
- **Never** revert to a native `<select>` element.
- Uses a custom portal-rendered listbox with `usePresenceState` for both enter and exit choreography.
- Integrates `ModelSelectionMorph` (`87`) with morphing provider emblem, elastic sliding highlight pill, real capability metadata footer (context window, max output tokens, capability tags), keyboard arrow/Escape navigation, and coordinated `ChatComposer` spectral sweep.

### Kinetic Typography & Scroll Discipline
- **Delay Units Bug Prevention**: GSAP and CSS transition delays MUST use consistent units (seconds in GSAP, ms only when explicitly named `*Ms`). Never pass milliseconds (e.g. `delay={60}`) into a prop expecting seconds—this caused the original `MaskedTextReveal` 60-second invisible hero subtitle failure.
- **Light & Dark Mode Contrast**: Atmospheric scroll surfaces like `SunsetScroll` (`07`) MUST adapt gradients and scrims to both light and dark themes so foreground Inter typography always maintains >= 4.5:1 WCAG contrast.
- **Aspect-Ratio Integrity**: Shader canvases like `MetaballMorphing` (`59`) MUST normalize UV coordinates by `u_resolution` (`aspect = resolution.x / resolution.y`) so organic blobs never appear squashed on wide or narrow containers.

## 3. Strict Anti-Slop & Restraint Rules

- **No Universal Glass Shatter**: `GlassShatter` (`01`) is forbidden as a blanket route transition; use `WorkspaceChoreographyOrchestrator.tsx` section identities instead.
- **No Fabricated Data**: Never invent fake streaming tokens, fake agent runs, or fake telemetry solely to trigger an animation.
- **No Obstructive Overlays**: Never render distortion shaders, particle clouds, or pointer-capturing canvases over editable textareas, data tables, research body prose, or restricted media players.
- **Protected Surfaces**: Never modify any file in `docs/redesign/protected-checksums.sha256` to inject motion.
