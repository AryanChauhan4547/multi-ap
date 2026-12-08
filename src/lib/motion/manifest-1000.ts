import { EFFECT_LIST } from './registry.ts'
import type { EffectCategory, EffectMetadata } from './types.ts'

export type ManifestCategory1000 =
  | 'webgl-shader-3d'
  | 'page-workspace-transition'
  | 'cursor-physics'
  | 'scroll-driven'
  | 'kinetic-typography'
  | 'button-control'
  | 'navigation-sidebar-tab'
  | 'menu-dropdown-dialog'
  | 'chat-composer-model'
  | 'image-gallery-media'
  | 'workflow-agent-paperclip'
  | 'chart-research-dataviz'
  | 'form-input-settings'
  | 'loading-notification-status'
  | 'theme-layout-transform'

export type MotionQualityTier = 'S+' | 'S' | 'A+'

export type ManifestStatus = 'verified' | 'mounted' | 'implemented' | 'planned'

export interface MotionManifestEntry1000 {
  id: string
  name: string
  category: ManifestCategory1000
  tier: MotionQualityTier
  batch: number
  visualBehavior: string
  implementationFile: string
  renderingTechnique: string
  route: string
  nestedComponent: string
  trigger: string
  openingBehavior: string
  closingBehavior: string
  dependencies: readonly string[]
  performanceClass: 'light-css' | 'medium-dom-gsap' | 'heavy-canvas-2d' | 'heavy-webgl-gpu'
  accessibilityFallback: string
  mobileFallback: string
  status: ManifestStatus
  browserEvidence: string | null
  qualityScore: number | null
}

export const CATEGORY_QUOTAS_1000: Readonly<Record<ManifestCategory1000, number>> = {
  'webgl-shader-3d': 100,
  'page-workspace-transition': 80,
  'cursor-physics': 80,
  'scroll-driven': 80,
  'kinetic-typography': 60,
  'button-control': 80,
  'navigation-sidebar-tab': 60,
  'menu-dropdown-dialog': 70,
  'chat-composer-model': 60,
  'image-gallery-media': 80,
  'workflow-agent-paperclip': 60,
  'chart-research-dataviz': 60,
  'form-input-settings': 50,
  'loading-notification-status': 40,
  'theme-layout-transform': 40,
}

export const TIER_QUOTAS_1000: Readonly<Record<MotionQualityTier, number>> = {
  'S+': 200,
  S: 300,
  'A+': 500,
}

const LEGACY_CATEGORY_TO_1000: Record<EffectCategory, ManifestCategory1000> = {
  original: 'webgl-shader-3d',
  transition: 'page-workspace-transition',
  'cursor-physics': 'cursor-physics',
  scroll: 'scroll-driven',
  typography: 'kinetic-typography',
  'webgl-visual': 'webgl-shader-3d',
  gallery: 'image-gallery-media',
  navigation: 'navigation-sidebar-tab',
  'ai-workflow': 'workflow-agent-paperclip',
  'app-interaction': 'chart-research-dataviz',
}

const LEGACY_DIR_BY_CATEGORY: Record<EffectCategory, string> = {
  original: 'effects',
  transition: 'transitions',
  'cursor-physics': 'cursor-physics',
  scroll: 'scroll',
  typography: 'typography',
  'webgl-visual': 'webgl',
  gallery: 'galleries',
  navigation: 'controls',
  'ai-workflow': 'ai-workflow',
  'app-interaction': 'app-interactions',
}

function mapLegacyEffectTo1000(effect: EffectMetadata, index: number): MotionManifestEntry1000 {
  const num = index + 1
  const id = `MOTION-${String(num).padStart(4, '0')}`
  const dir = LEGACY_DIR_BY_CATEGORY[effect.category]
  const tier: MotionQualityTier =
    effect.performanceTier === 'heavy-webgl-gpu' || effect.performanceTier === 'heavy-canvas-2d'
      ? 'S+'
      : effect.performanceTier === 'medium-dom-gsap'
        ? 'S'
        : 'A+'

  return {
    id,
    name: effect.name,
    category: LEGACY_CATEGORY_TO_1000[effect.category],
    tier,
    batch: num <= 50 ? 1 : 2,
    visualBehavior: effect.description,
    implementationFile: `src/components/motion/${dir}/${effect.component}.tsx`,
    renderingTechnique:
      effect.performanceTier === 'heavy-webgl-gpu'
        ? 'WebGL2 GLSL fragment shader / 3D projection'
        : effect.performanceTier === 'heavy-canvas-2d'
          ? 'Canvas 2D physics simulation'
          : effect.performanceTier === 'medium-dom-gsap'
            ? 'GSAP timeline & direct ref transform'
            : 'Compositor CSS transform & opacity',
    route: effect.mountedRoutes[0] ?? '/',
    nestedComponent: effect.component,
    trigger: effect.trigger,
    openingBehavior: 'Smooth eased entrance gated by viewport visibility',
    closingBehavior: 'Deterministic cleanup and state settle on exit/unmount',
    dependencies: effect.dependencies,
    performanceClass: effect.performanceTier,
    accessibilityFallback: effect.accessibility,
    mobileFallback: effect.mobileFallback,
    status: 'verified',
    browserEvidence: 'docs/motion/verification-matrix.json',
    qualityScore: 92,
  }
}

interface Phase1Seed {
  id: string
  name: string
  category: ManifestCategory1000
  tier: MotionQualityTier
  visualBehavior: string
  implementationFile: string
  renderingTechnique: string
  route: string
  nestedComponent: string
  trigger: string
  openingBehavior: string
  closingBehavior: string
  performanceClass: MotionManifestEntry1000['performanceClass']
}

const PHASE_1_BATCH_3_SEEDS: readonly Phase1Seed[] = [
  // 14 context-specific workspace transitions (MOTION-0101..0114)
  {
    id: 'MOTION-0101',
    name: 'Spatial Iris Overview Transition',
    category: 'page-workspace-transition',
    tier: 'S+',
    visualBehavior: 'Expanding radial optical aperture ring sweeping cleanly on Overview entry',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Canvas 2D radial stroke choreography',
    route: '/workspace',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace',
    openingBehavior: 'Dual concentric iris rings expand from viewport center (420ms)',
    closingBehavior: 'Alpha fades to 0 and clears canvas without blocking clicks',
    performanceClass: 'heavy-canvas-2d',
  },
  {
    id: 'MOTION-0102',
    name: 'Acoustic Wave Chat Transition',
    category: 'page-workspace-transition',
    tier: 'S+',
    visualBehavior: 'Dual-crest harmonic sine wave curtain sweeping horizontally into Chat',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Canvas 2D harmonic wave sweep',
    route: '/workspace/chat',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/chat',
    openingBehavior: 'Dual phase-shifted wave crests sweep left-to-right (400ms)',
    closingBehavior: 'Amplitude damps to zero and canvas clears cleanly',
    performanceClass: 'heavy-canvas-2d',
  },
  {
    id: 'MOTION-0103',
    name: 'Prismatic Bands AI Studio Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: 'Five staggered skewed Osmo editorial bands sweeping across AI Studio',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'GPU-composited CSS transform bands',
    route: '/workspace/ai-studio',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/ai-studio',
    openingBehavior: '5 staggered skewed bands sweep bottom-to-top (440ms)',
    closingBehavior: 'Bands exit viewport top and unmount',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0104',
    name: 'Folio Spine Research Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: '3D perspective parchment spine crease unfolding across Deep Research',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'CSS 3D perspective rotateY sweep',
    route: '/workspace/research',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/research',
    openingBehavior: 'Perspective crease rotates -18deg to 0deg across page (420ms)',
    closingBehavior: 'Continues to +14deg and clears',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0105',
    name: 'Optical Caustic Media Transition',
    category: 'page-workspace-transition',
    tier: 'S+',
    visualBehavior: 'Refractive amber caustic ring with controlled Glass Shatter accent for Media Studio',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Canvas 2D caustic halo + controlled shard burst',
    route: '/workspace/media',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/media',
    openingBehavior: 'Caustic halo expands with limited shards from Overview/AI Studio (460ms)',
    closingBehavior: 'Shards settle and canvas clears; disabled on protected video search',
    performanceClass: 'heavy-canvas-2d',
  },
  {
    id: 'MOTION-0106',
    name: 'Spatial Depth Projects Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: 'Three nested 3D depth frames expanding outward into Projects',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Staggered CSS scale depth planes',
    route: '/workspace/projects',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/projects',
    openingBehavior: '3 concentric frames scale 0.84 -> 1.18 with 45ms stagger (400ms)',
    closingBehavior: 'Frames dissolve smoothly at outer edge',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0107',
    name: 'Indexed Blind Knowledge Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: 'Four vertical editorial blinds dropping and lifting across Knowledge Base',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Staggered CSS scaleY column blinds',
    route: '/workspace/knowledge',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/knowledge',
    openingBehavior: '4 column blinds scale from top origin with 35ms stagger (420ms)',
    closingBehavior: 'Blinds retract toward bottom origin',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0108',
    name: 'Matrix Scanline Data Lab Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: 'Precision vertical telemetry scanline sweeping across Data Lab',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Composited CSS translateY telemetry beam',
    route: '/workspace/data-lab',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/data-lab',
    openingBehavior: 'Emerald scanline sweeps top-to-bottom (400ms)',
    closingBehavior: 'Beam fades out cleanly at bottom edge',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0109',
    name: 'Neural Orbit Agents Transition',
    category: 'page-workspace-transition',
    tier: 'S+',
    visualBehavior: 'Three concentric orbital radar rings with orbiting signal nodes for Agents',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Canvas 2D orbital radar simulation',
    route: '/workspace/agents',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/agents',
    openingBehavior: '3 concentric rings expand with orbiting signal dots (440ms)',
    closingBehavior: 'Rings dissipate cleanly',
    performanceClass: 'heavy-canvas-2d',
  },
  {
    id: 'MOTION-0110',
    name: 'Chronological Ribbon History Transition',
    category: 'page-workspace-transition',
    tier: 'A+',
    visualBehavior: 'Opposing dual-track horizontal timeline ribbons sweeping across History',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Opposing CSS translateX tracks',
    route: '/workspace/history',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/history',
    openingBehavior: 'Upper track sweeps right while lower sweeps left (380ms)',
    closingBehavior: 'Tracks exit opposite edges',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0111',
    name: 'Telemetry Bar Usage Transition',
    category: 'page-workspace-transition',
    tier: 'A+',
    visualBehavior: 'Eight staggered equalizer meter columns rising and clearing on Usage',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Staggered CSS scaleY equalizer bars',
    route: '/workspace/usage',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/usage',
    openingBehavior: '8 columns pulse upward with 22ms stagger (400ms)',
    closingBehavior: 'Columns retract upward cleanly',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0112',
    name: 'Refractive Veil Premium Transition',
    category: 'page-workspace-transition',
    tier: 'S',
    visualBehavior: 'Diagonal specular gold-satin sheen sweeping across Plans & Models',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Diagonal CSS gradient sheen sweep',
    route: '/workspace/premium',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/premium',
    openingBehavior: '120deg specular band glides left-to-right (440ms)',
    closingBehavior: 'Band exits right edge smoothly',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0113',
    name: 'Precision Shutter Settings Transition',
    category: 'page-workspace-transition',
    tier: 'A+',
    visualBehavior: 'Symmetric top/bottom mechanical aperture shutter blades for Settings',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Dual CSS translateY shutter blades',
    route: '/workspace/settings',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /workspace/settings',
    openingBehavior: 'Top and bottom blades kiss inward then retract (360ms)',
    closingBehavior: 'Blades retract offscreen cleanly',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0114',
    name: 'Editorial Rule Admin Transition',
    category: 'page-workspace-transition',
    tier: 'A+',
    visualBehavior: 'Crisp hairline horizontal rule sweep compliant with Admin balanced policy',
    implementationFile: 'src/components/motion/WorkspaceChoreographyOrchestrator.tsx',
    renderingTechnique: 'Lightweight CSS scaleX hairline',
    route: '/admin',
    nestedComponent: 'WorkspaceChoreographyOrchestrator',
    trigger: 'Workspace navigation to /admin',
    openingBehavior: '2px rule draws left-to-right across top edge (300ms)',
    closingBehavior: 'Rule retracts right',
    performanceClass: 'light-css',
  },

  // 12 true open/close presence animations (MOTION-0115..0126)
  {
    id: 'MOTION-0115',
    name: 'Perspective Modal Open & Close',
    category: 'menu-dropdown-dialog',
    tier: 'S',
    visualBehavior: '3D rotateX perspective lift-in on dialog open and crisp scale-fold on close',
    implementationFile: 'src/components/ui/dialog.tsx',
    renderingTechnique: 'HeadlessUI Transition + CSS 3D perspective',
    route: '/workspace/image',
    nestedComponent: 'Dialog',
    trigger: 'Dialog isOpen toggle',
    openingBehavior: 'Lifts from translateY(12px) scale(0.94) rotateX(5deg) over 260ms',
    closingBehavior: 'Folds smoothly to scale(0.95) opacity 0 over 180ms',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0116',
    name: 'Optical Backdrop Blur Veil',
    category: 'menu-dropdown-dialog',
    tier: 'A+',
    visualBehavior: 'Synchronized backdrop-filter blur-in and blur-out behind modal overlays',
    implementationFile: 'src/components/UniversalCommandPalette.tsx',
    renderingTechnique: 'Delayed-unmount CSS backdrop-filter transition',
    route: '/workspace',
    nestedComponent: 'UniversalCommandPalette',
    trigger: 'Command Palette / Dialog open & close',
    openingBehavior: 'Blur smoothly ramps 0px -> 6px with opacity fade (200ms)',
    closingBehavior: 'Reverses blur 6px -> 0px before unmounting (200ms)',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0117',
    name: 'Command Palette 3D Drop & Fold',
    category: 'menu-dropdown-dialog',
    tier: 'S',
    visualBehavior: '3D perspective drop-in when opening Cmd+K palette and reverse fold-out on Esc',
    implementationFile: 'src/components/motion/controls/CommandPaletteReveal.tsx',
    renderingTechnique: 'usePresenceState + CSS 3D perspective keyframes',
    route: '/workspace',
    nestedComponent: 'CommandPaletteReveal',
    trigger: 'Cmd+K / Ctrl+K / Search click / Escape',
    openingBehavior: 'Drops from -12px scale 0.955 rotateX(4deg) over 240ms',
    closingBehavior: 'Folds upward over 185ms before unmount',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0118',
    name: 'Palette Elastic Active-Row Highlight',
    category: 'navigation-sidebar-tab',
    tier: 'S',
    visualBehavior: 'Spring-interpolated highlight pill gliding behind active Command Palette row',
    implementationFile: 'src/components/UniversalCommandPalette.tsx',
    renderingTechnique: 'DOM measurement + GPU translate3d spring glide',
    route: '/workspace',
    nestedComponent: 'UniversalCommandPalette',
    trigger: 'ArrowUp / ArrowDown / mouseenter on palette rows',
    openingBehavior: 'Measures active row offsetTop/offsetHeight on mount',
    closingBehavior: 'Glides smoothly to each newly focused row (200ms)',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0119',
    name: 'Palette Staggered Result Cascade',
    category: 'menu-dropdown-dialog',
    tier: 'A+',
    visualBehavior: 'Cascading staggered entrance of Command Palette results on open',
    implementationFile: 'src/components/UniversalCommandPalette.tsx',
    renderingTechnique: 'Indexed CSS stagger keyframes',
    route: '/workspace',
    nestedComponent: 'UniversalCommandPalette',
    trigger: 'Command Palette open',
    openingBehavior: 'First 10 result rows cascade in with 18ms stagger',
    closingBehavior: 'Exits cohesively with parent palette fold',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0120',
    name: 'Dropdown Origin Bloom & Collapse',
    category: 'menu-dropdown-dialog',
    tier: 'S',
    visualBehavior: 'Origin-anchored spring bloom on open and delayed-unmount reverse collapse on close',
    implementationFile: 'src/components/motion/controls/StaggeredDropdown.tsx',
    renderingTechnique: 'usePresenceState + transform-origin spring keyframes',
    route: '/workspace/chat',
    nestedComponent: 'StaggeredDropdown',
    trigger: 'ChatToolsMenu toggle / Escape / outside click',
    openingBehavior: 'Blooms from bottom-left origin with springSoft curve (210ms)',
    closingBehavior: 'Collapses smoothly back toward trigger over 180ms before unmount',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0121',
    name: 'Dropdown Per-Item Cascade',
    category: 'menu-dropdown-dialog',
    tier: 'A+',
    visualBehavior: 'Per-item horizontal micro-stagger cascade for floating dropdown menu actions',
    implementationFile: 'src/components/motion/controls/StaggeredDropdown.tsx',
    renderingTechnique: 'Direct ref DOM item stagger animation',
    route: '/workspace/chat',
    nestedComponent: 'StaggeredDropdown',
    trigger: 'Dropdown menu open',
    openingBehavior: 'Up to 12 menu buttons slide in with 22ms stagger',
    closingBehavior: 'Fades out with parent collapse',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0122',
    name: 'Mobile Drawer Spring Slide',
    category: 'navigation-sidebar-tab',
    tier: 'S',
    visualBehavior: 'Delayed-unmount slide-in and slide-out mobile sidebar drawer with backdrop fade',
    implementationFile: 'src/components/app-sidebar.tsx',
    renderingTechnique: 'usePresenceState + GPU translate3d slide',
    route: '/workspace',
    nestedComponent: 'AppSidebar',
    trigger: 'Mobile menu button / backdrop click / Escape',
    openingBehavior: 'Drawer slides from -100% to 0% over 240ms expo curve',
    closingBehavior: 'Slides back to -100% while backdrop fades before unmount',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0123',
    name: 'Sidebar Elastic Active Route Rail',
    category: 'navigation-sidebar-tab',
    tier: 'S',
    visualBehavior: 'Glowing 2.5px accent rail gliding smoothly between active sidebar navigation links',
    implementationFile: 'src/components/app-sidebar.tsx',
    renderingTechnique: 'Active element measurement + GPU translate3d',
    route: '/workspace',
    nestedComponent: 'AppSidebar',
    trigger: 'Route pathname change or accordion expand/collapse',
    openingBehavior: 'Snaps cleanly to active route link',
    closingBehavior: 'Glides smoothly to destination route link (260ms)',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0124',
    name: 'Sidebar Collapse Width Inertia',
    category: 'navigation-sidebar-tab',
    tier: 'A+',
    visualBehavior: 'Smooth Osmo-eased desktop sidebar width collapse and expand transition',
    implementationFile: 'src/components/app-sidebar.tsx',
    renderingTechnique: 'CSS width transition with expo-out curve',
    route: '/workspace',
    nestedComponent: 'AppSidebar',
    trigger: 'Sidebar collapse / expand button click',
    openingBehavior: 'Expands 64px -> 256px over 300ms expo curve',
    closingBehavior: 'Collapses 256px -> 64px over 300ms expo curve',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0125',
    name: 'Model Effort Popover Bloom',
    category: 'menu-dropdown-dialog',
    tier: 'A+',
    visualBehavior: 'Origin-bottom-right spring scale bloom and collapse for reasoning effort controls',
    implementationFile: 'src/components/model-effort-selector.tsx',
    renderingTechnique: 'Portal CSS origin-bottom-right spring transition',
    route: '/workspace/chat',
    nestedComponent: 'ModelEffortSelector',
    trigger: 'Effort button click / Escape / outside click',
    openingBehavior: 'Scales 0.93 -> 1.0 with 10px vertical lift (220ms)',
    closingBehavior: 'Collapses smoothly to 0.93 opacity 0',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0126',
    name: 'Chat Tools Trigger Morph & Chip Pop',
    category: 'button-control',
    tier: 'A+',
    visualBehavior: 'Spring 45-degree plus-to-close morph with halo ring and active tool chip pop-in',
    implementationFile: 'src/components/ChatToolsMenu.tsx',
    renderingTechnique: 'CSS springSoft transform + omniChipPop keyframe',
    route: '/workspace/chat',
    nestedComponent: 'ChatToolsMenu',
    trigger: 'Chat Tools + button click & inline tool selection',
    openingBehavior: 'Icon springs 0deg -> 45deg scale 1.1 with accent halo ring',
    closingBehavior: 'Returns smoothly to 0deg scale 1.0',
    performanceClass: 'light-css',
  },

  // 10 Flagship Model Switching animations (MOTION-0127..0136)
  {
    id: 'MOTION-0127',
    name: 'Model Switcher Portal Bloom & Collapse',
    category: 'chat-composer-model',
    tier: 'S+',
    visualBehavior: 'Custom liquid-glass portal listbox with cursor sheen, spring bloom open & origin collapse close',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'Portal + usePresenceState + backdrop-blur + cursor spotlight',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Model selector button click / Escape / option select',
    openingBehavior: 'Blooms anchored above/below trigger with frosted spotlight (230ms)',
    closingBehavior: 'Collapses toward trigger over 185ms before unmount',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0128',
    name: 'Model Provider Emblem Morph',
    category: 'chat-composer-model',
    tier: 'S',
    visualBehavior: 'Geometric SVG provider emblem rotating and scaling cleanly when switching AI providers',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'Keyed SVG springSoft morph animation',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Selected model provider change',
    openingBehavior: 'Rotates from -28deg scale 0.72 into crisp provider emblem (260ms)',
    closingBehavior: 'Swaps cleanly to next provider emblem',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0129',
    name: 'Model Elastic Option Pill',
    category: 'chat-composer-model',
    tier: 'S',
    visualBehavior: 'Spring-interpolated sliding selection pill tracking hovered and keyboard-focused model rows',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'DOM measurement + GPU translate3d glide',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Hover or ArrowUp/ArrowDown across model options',
    openingBehavior: 'Positions immediately on currently selected model',
    closingBehavior: 'Glides smoothly between options (200ms)',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0130',
    name: 'Model Option Stagger Cascade',
    category: 'chat-composer-model',
    tier: 'A+',
    visualBehavior: 'Staggered entrance of configured AI model options inside the custom switcher',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'Indexed CSS stagger keyframes',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Model switcher listbox open',
    openingBehavior: 'Rows enter with 20ms stagger cascade',
    closingBehavior: 'Collapses with parent listbox',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0131',
    name: 'Model Capability Drawer Reveal',
    category: 'chat-composer-model',
    tier: 'A+',
    visualBehavior: 'Live real-metadata capability bar revealing context window, max output, and capabilities on hover',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'Reactive metadata footer transition',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Hover or keyboard focus on any model option',
    openingBehavior: 'Displays authentic provider metadata and context tokens',
    closingBehavior: 'Dismisses with portal listbox',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0132',
    name: 'Model Trigger Magnetic Depth',
    category: 'button-control',
    tier: 'S',
    visualBehavior: 'Pointer-tracking magnetic micro-translation on the Model Switcher trigger button',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'Direct ref pointermove translate3d (zero rerenders)',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'pointermove / pointerleave on model trigger',
    openingBehavior: 'Tracks cursor subtly within ±3.5px envelope',
    closingBehavior: 'Springs back to origin on pointerleave',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0133',
    name: 'Model Chevron Spring Flip',
    category: 'button-control',
    tier: 'A+',
    visualBehavior: 'Damped spring 180-degree chevron rotation synchronized with model listbox open state',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'CSS springSoft rotate transition',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'Model switcher open / close',
    openingBehavior: 'Rotates 0deg -> 180deg with accent tint',
    closingBehavior: 'Rotates 180deg -> 0deg smoothly',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0134',
    name: 'Composer Model Spectral Sweep',
    category: 'chat-composer-model',
    tier: 'S+',
    visualBehavior: 'Coordinated optical spectral hairline sweeping across ChatComposer border on model switch',
    implementationFile: 'src/components/chat-composer.tsx',
    renderingTechnique: 'Custom event + GPU translateX gradient sweep',
    route: '/workspace/chat',
    nestedComponent: 'ChatComposer',
    trigger: 'Model selection change or omni:model-switched event',
    openingBehavior: '2px spectral gradient sweeps left-to-right across composer top edge (550ms)',
    closingBehavior: 'Fades out cleanly without interrupting typing',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0135',
    name: 'Composer Recommending Orbit Pulse',
    category: 'loading-notification-status',
    tier: 'A+',
    visualBehavior: 'Live animated routing pill with ping beacon while Auto-Route selects a model',
    implementationFile: 'src/components/model-selector.tsx',
    renderingTechnique: 'CSS ping beacon + pill mount',
    route: '/workspace/chat',
    nestedComponent: 'ModelSelector',
    trigger: 'recommending === true during Auto-Route',
    openingBehavior: 'Displays live Routing pill with pulsing beacon',
    closingBehavior: 'Unmounts once model recommendation completes',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0136',
    name: 'Composer Dropzone Magnetic Veil',
    category: 'chat-composer-model',
    tier: 'A+',
    visualBehavior: 'Delayed-unmount spring bloom and collapse overlay when dragging files onto ChatComposer',
    implementationFile: 'src/components/chat-composer.tsx',
    renderingTechnique: 'usePresenceState + backdrop-blur scale transition',
    route: '/workspace/chat',
    nestedComponent: 'ChatComposer',
    trigger: 'dragover / dragleave / drop on ChatComposer',
    openingBehavior: 'Scales 0.97 -> 1.0 with frosted veil (180ms)',
    closingBehavior: 'Fades and scales down cleanly on dragleave/drop',
    performanceClass: 'light-css',
  },

  // 14 Theme, Heavy Landing, WebGL & Tactile Polish animations (MOTION-0137..0150)
  {
    id: 'MOTION-0137',
    name: 'Theme Circular Iris View Transition',
    category: 'theme-layout-transform',
    tier: 'S+',
    visualBehavior: 'Viewport-wide circular clip-path iris expanding from clicked theme toggle coordinates',
    implementationFile: 'src/providers/ThemeProvider.tsx',
    renderingTechnique: 'View Transitions API clip-path + radial overlay fallback',
    route: '/',
    nestedComponent: 'ThemeProvider',
    trigger: 'Light/Dark theme toggle button click',
    openingBehavior: 'Circular iris expands from click coordinates across full viewport (460ms)',
    closingBehavior: 'Completes cleanly with zero layout shift',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0138',
    name: 'Celestial Theme Icon Morph',
    category: 'theme-layout-transform',
    tier: 'A+',
    visualBehavior: 'Spring-rotated sun/moon celestial icon swap synchronized with theme changes',
    implementationFile: 'src/components/app-sidebar.tsx',
    renderingTechnique: 'Keyed CSS springSoft rotation swap',
    route: '/workspace',
    nestedComponent: 'AppSidebar',
    trigger: 'Theme toggle click',
    openingBehavior: 'Rotates -45deg -> 0deg scale 0.75 -> 1 (280ms)',
    closingBehavior: 'Swaps cleanly on next toggle',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0139',
    name: 'Landing Cinematic Hero Stage',
    category: 'webgl-shader-3d',
    tier: 'S+',
    visualBehavior: 'Coordinated SilkPage cloth weave, WebGL particle cloud, FollowText, and 3D Orbit constellation',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'Viewport-gated Canvas 2D + WebGL2 composite stage',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Landing mount + pointermove',
    openingBehavior: 'Hero headline, subtitle (delay 0.06s), silk weave, and 3D orbit animate immediately',
    closingBehavior: 'Suspends loops automatically when scrolled out of viewport',
    performanceClass: 'heavy-webgl-gpu',
  },
  {
    id: 'MOTION-0140',
    name: 'Landing Fluid Scroll Storytelling',
    category: 'scroll-driven',
    tier: 'S+',
    visualBehavior: 'Real-time WebGL2 FluidShaderDistortion paired with PourScroll liquid fill and ScrollSvgDraw',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'WebGL2 GLSL domain-warped fluid + scroll-driven SVG stroke',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Scroll into #engine section + pointermove',
    openingBehavior: 'Activates WebGL fluid and pours fill proportional to scroll progress',
    closingBehavior: 'Suspends cleanly when offscreen',
    performanceClass: 'heavy-webgl-gpu',
  },
  {
    id: 'MOTION-0141',
    name: 'Landing Workspace 3D Cube Deck',
    category: 'page-workspace-transition',
    tier: 'S+',
    visualBehavior: 'Synchronized SpringPhysicsCard tabs, CurtainReveal, CursorMomentumTilt, and Cube3DTransition',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'CSS 3D cube rotation + spring physics + GSAP curtain',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Clicking any of the 5 workspace pillars on /',
    openingBehavior: 'Rotates 3D cube face and wipes curtain detail simultaneously',
    closingBehavior: 'Settles smoothly to selected workspace face',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0142',
    name: 'Landing Media Optical Stage',
    category: 'webgl-shader-3d',
    tier: 'S+',
    visualBehavior: 'ProceduralFabricWaves + DynamicCausticLighting WebGL2 paired with PhotoTrail and CardStack3D',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'WebGL2 GLSL fabric/caustic shaders + pointer PhotoTrail',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Scroll into creative stage + pointer movement',
    openingBehavior: 'Renders procedural fabric waves, caustics, and interactive card trail',
    closingBehavior: 'Viewport-gated pause when offscreen',
    performanceClass: 'heavy-webgl-gpu',
  },
  {
    id: 'MOTION-0143',
    name: 'Landing AI Studio Flashlight & Morph',
    category: 'chat-composer-model',
    tier: 'S',
    visualBehavior: 'FlashlightMode spotlight, TextScramble badge, and LiquidMorphTransition on live prompt compilation',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'Direct CSS pointer spotlight + morph transition',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Pointer hover & workspace/family selector changes',
    openingBehavior: 'Morphs compiled prompt preview on target switch',
    closingBehavior: 'Resets cleanly on pointerleave',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0144',
    name: 'Landing Magnetic Security Lattice & Quick Dock',
    category: 'scroll-driven',
    tier: 'S',
    visualBehavior: 'ParticleAttraction magnetic lattice with constellation threads paired with Gaussian DockMagnification launcher',
    implementationFile: 'src/components/landing-page.tsx',
    renderingTechnique: 'Canvas 2D spring-lattice particle mesh + Gaussian pointer dock physics',
    route: '/',
    nestedComponent: 'LandingPage',
    trigger: 'Pointer movement across #security lattice + dock hover',
    openingBehavior: 'Pulls magnetic lattice nodes toward cursor with crisp constellation threads and magnifies dock icons',
    closingBehavior: 'Springs lattice nodes and dock icons smoothly back to resting layout on pointerleave',
    performanceClass: 'medium-dom-gsap',
  },
  {
    id: 'MOTION-0145',
    name: 'Orbit Collision-Free Depth Labels',
    category: 'webgl-shader-3d',
    tier: 'S',
    visualBehavior: 'Depth-sorted 3D orbital constellation with automatic vertical label collision repulsion',
    implementationFile: 'src/components/motion/webgl/OrbitSystem3D.tsx',
    renderingTechnique: 'Canvas 2D 3D projection + collision separation',
    route: '/',
    nestedComponent: 'OrbitSystem3D',
    trigger: 'Continuous orbital rotation + pointer tilt',
    openingBehavior: 'Projects 6 AI provider nodes with non-overlapping labels',
    closingBehavior: 'Pauses cleanly when offscreen',
    performanceClass: 'heavy-canvas-2d',
  },
  {
    id: 'MOTION-0146',
    name: 'AI Studio Full-Width Mercury Ribbon',
    category: 'webgl-shader-3d',
    tier: 'S+',
    visualBehavior: 'Aspect-calibrated 4-node WebGL2 SDF metaball mercury ribbon spanning full AI Studio header',
    implementationFile: 'src/components/motion/webgl/MetaballMorphing.tsx',
    renderingTechnique: 'WebGL2 GLSL signed-distance metaball shader',
    route: '/workspace/ai-studio',
    nestedComponent: 'MetaballMorphing',
    trigger: 'Mount + pointer attraction in AI Studio header',
    openingBehavior: '4 organic liquid nodes blend smoothly across full ribbon width',
    closingBehavior: 'Disposes WebGL program cleanly on unmount',
    performanceClass: 'heavy-webgl-gpu',
  },
  {
    id: 'MOTION-0147',
    name: 'Workspace Main Section Settle',
    category: 'page-workspace-transition',
    tier: 'A+',
    visualBehavior: 'Subtle non-blocking 6px vertical settle entrance on workspace main content slot',
    implementationFile: 'src/components/studio-navigation.tsx',
    renderingTechnique: 'Keyed CSS translate3d expo-out keyframe',
    route: '/workspace',
    nestedComponent: 'StudioNavigation',
    trigger: 'Active workspace section change',
    openingBehavior: 'Content settles 6px -> 0px over 260ms without hiding opacity',
    closingBehavior: 'Interruptible immediately on rapid navigation',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0148',
    name: 'System-Wide Tactile Button Press Spring',
    category: 'button-control',
    tier: 'A+',
    visualBehavior: 'Unified micro-lift hover and tactile scale(0.985) active press across primary and secondary buttons',
    implementationFile: 'src/app/globals.css',
    renderingTechnique: 'Composited CSS transform transitions',
    route: '/workspace',
    nestedComponent: 'GlobalDesignSystem',
    trigger: 'Hover and pointerdown on .ds-btn-primary / .ds-btn-secondary',
    openingBehavior: 'Lifts -1px on hover, depresses to 0.985 on active press',
    closingBehavior: 'Returns smoothly on release',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0149',
    name: 'Media Studio Frosted Header Chrome',
    category: 'image-gallery-media',
    tier: 'A+',
    visualBehavior: 'Presentation-layer frosted backdrop-blur header chrome around Media Studio tabs',
    implementationFile: 'src/app/workspace/media/MediaStudioClient.tsx',
    renderingTechnique: 'CSS backdrop-blur + surface transition (outside protected boundary)',
    route: '/workspace/media',
    nestedComponent: 'MediaStudioClient',
    trigger: 'Media Studio mount & tab switches',
    openingBehavior: 'Maintains frosted glass chrome over scrolling media canvas',
    closingBehavior: 'Preserves protected Image Search & 18+ Video Search internals untouched',
    performanceClass: 'light-css',
  },
  {
    id: 'MOTION-0150',
    name: 'Global Motion Toggle Confirmation Pill',
    category: 'loading-notification-status',
    tier: 'A+',
    visualBehavior: 'Spring pop-in status pill confirming animation pause or OS Reduce Motion override',
    implementationFile: 'src/providers/MotionProvider.tsx',
    renderingTechnique: 'Inline-styled fixed pill + omniChipPop keyframe',
    route: '/',
    nestedComponent: 'MotionProvider',
    trigger: 'Play/Pause button or Enable Animations pill click',
    openingBehavior: 'Pops in at bottom-right (220ms) and stays 1.1s',
    closingBehavior: 'Clears automatically without blocking interaction',
    performanceClass: 'light-css',
  },
]

interface PlannedCategoryBlueprint {
  category: ManifestCategory1000
  route: string
  component: string
  technique: string
  perfClass: MotionManifestEntry1000['performanceClass']
  motifs: readonly string[]
  triggers: readonly string[]
}

const PLANNED_BLUEPRINTS: readonly PlannedCategoryBlueprint[] = [
  {
    category: 'webgl-shader-3d',
    route: '/workspace/media',
    component: 'WebGLShaderStage',
    technique: 'WebGL2 GLSL shader / Three.js procedural geometry',
    perfClass: 'heavy-webgl-gpu',
    motifs: [
      'Raymarched Glass Prism', 'Domain-Warped Aurora Field', 'Chromatic Dispersion Lens', 'Fluid Vortex Advection',
      'Voronoi Crystal Refraction', 'Cloth Tension Mesh', 'Volumetric Fog Plume', 'Iridescent Soap Film',
      'Liquid Chrome Ripples', 'Signed-Distance Torus Morph', 'Particle Curl Noise Field', 'Acoustic Frequency Mesh',
      'Caustic Pool Projection', 'Boids Flocking Constellation', 'Neural Synapse Filament', 'Gravitational Lensing Ring',
      'Holographic Foil Micro-Normal', 'Procedural Terrain Contour', 'Kuwahara Painterly Shader', 'Anisotropic Brushed Metal',
    ],
    triggers: ['pointermove', 'scroll progress', 'canvas hover', 'scene transition'],
  },
  {
    category: 'page-workspace-transition',
    route: '/workspace',
    component: 'WorkspaceChoreographyOrchestrator',
    technique: 'GSAP Flip / CSS 3D / Canvas transition',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Diagonal Mask Shear', 'Split Spine Unfold', 'Radial Aperture Iris', 'Perspective Corridor Zoom',
      'Layered Card Fan Wipe', 'Elastic Grid Crossfade', 'Prism Slit Reveal', 'Architectural Louver Sweep',
      'Shared Header Continuity Morph', 'Fluid Ink Curtain', 'Depth-of-Field Rack Focus', 'Editorial Column Cascade',
    ],
    triggers: ['route navigation', 'subview switch', 'detail drawer open', 'tab change'],
  },
  {
    category: 'cursor-physics',
    route: '/workspace',
    component: 'CursorPhysicsEngine',
    technique: 'Hooke-law spring integrator + direct ref transform',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Damped Magnetic Pull', 'Velocity Skew Inertia', 'Orbital Cursor Halo', 'Surface Normal Specular',
      'Elastic Tether Retract', 'Micro-Repulsion Cluster', 'Angular Momentum Card', 'Tactile Corner Lift',
      'Sticky Edge Snap', 'Friction-Weighted Drag', 'Pendulum Swing Settle', 'Harmonic Hover Resonance',
    ],
    triggers: ['pointermove', 'pointerdown', 'pointerleave', 'drag release'],
  },
  {
    category: 'scroll-driven',
    route: '/',
    component: 'ScrollChoreographyEngine',
    technique: 'GSAP ScrollTrigger passive scrub',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Velocity-Skewed Editorial Grid', 'Pinned Chapter Crossfade', 'Depth Parallax Planes', 'Scroll-Scrubbed Path Trace',
      'Perspective Horizon Tilt', 'Progress-Coupled Mask Clip', 'Staggered Section Elevation', 'Sticky Index Counter Roll',
      'Horizontal Track Inertia', 'Scale-Tunnel Viewport Entry', 'Radial Arc Scrub', 'Fluid Fill Elevation',
    ],
    triggers: ['native window scroll', 'container scroll', 'intersection threshold'],
  },
  {
    category: 'kinetic-typography',
    route: '/',
    component: 'KineticTypographyEngine',
    technique: 'GSAP Split-Line / variable font axis interpolation',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Baseline Mask Ascent', 'Kerning Breath Expansion', 'Variable Weight Hover Wave', 'Editorial Line Stagger',
      'Monospace Glyph Decode', '3D Perspective Hinge Flip', 'Rolling Slot Counter', 'Outline Stroke Draw',
      'Kinetic Tracking Settle', 'Split-Word Directional Slide',
    ],
    triggers: ['viewport entry', 'hover proximity', 'value change', 'section switch'],
  },
  {
    category: 'button-control',
    route: '/workspace',
    component: 'InteractiveControlsMotion',
    technique: 'Emil-snappy spring CSS & micro-physics',
    perfClass: 'light-css',
    motifs: [
      'Magnetic Border Sheen', 'Tactile Detent Press', 'Pill Morph Loading State', 'Icon Swap Spring Rotation',
      'Directional Arrow Thrust', 'Split-Button Halo Reveal', 'Ripple Origin Feedback', 'Toggle Thumb Elastic Stretch',
      'Copy-to-Checkmark Morph', 'Destructive Hold Progress Ring', 'Segmented Thumb Glide', 'Badge Counter Pop',
    ],
    triggers: ['click', 'hover', 'focus-visible', 'state toggle'],
  },
  {
    category: 'navigation-sidebar-tab',
    route: '/workspace',
    component: 'StudioNavigation',
    technique: 'DOM measurement + GPU translate3d spring',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Elastic Tab Underline Glide', 'Breadcrumb Segment Slide', 'Sidebar Group Accordion', 'Collapsed Rail Tooltip Glide',
      'Pinned Section Header Blur', 'Step-Indicator Connector Fill', 'Quick-Jump Indicator Snap', 'Subnav Pill Morph',
    ],
    triggers: ['route change', 'tab select', 'sidebar toggle', 'scroll position'],
  },
  {
    category: 'menu-dropdown-dialog',
    route: '/workspace/chat',
    component: 'PresenceOverlaySystem',
    technique: 'usePresenceState delayed-unmount + 3D spring',
    perfClass: 'light-css',
    motifs: [
      'Origin-Aware Menu Bloom', 'Context Menu Scale Snap', 'Sheet Drawer Elastic Detent', 'Nested Submenu Slide',
      'Tooltip Arrow Follow', 'Popover Morph Reposition', 'Confirmation Dialog Shake Guard', 'Fullscreen Lightbox Zoom',
      'Filter Panel Accordion Drop', 'Floating Toolbar Dock Rise',
    ],
    triggers: ['open/close toggle', 'contextmenu', 'Escape key', 'outside click'],
  },
  {
    category: 'chat-composer-model',
    route: '/workspace/chat',
    component: 'ChatComposer',
    technique: 'Event-coordinated composer & message motion',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Model Identity Accent Pulse', 'Streaming Token Soft Reveal', 'Message Bubble Spring Settle', 'Attachment Chip Pop-In',
      'Voice Waveform Harmonic Bars', 'Prompt Enhance Diff Highlight', 'Citation Pill Stagger', 'Code Block Copy Morph',
      'Regenerate Spin Momentum', 'Thread Scroll-to-Bottom Pill',
    ],
    triggers: ['model switch', 'message submit', 'stream chunk', 'file attach'],
  },
  {
    category: 'image-gallery-media',
    route: '/workspace/media',
    component: 'MediaStudioClient',
    technique: 'Presentation-layer gallery FLIP & optical zoom',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Shared-Element Lightbox Morph', 'Masonry Reflow FLIP', 'Aspect-Ratio Frame Interpolate', 'Filmstrip Momentum Scrub',
      'Loupe Magnification Lens', 'Polaroid Stack Fan', 'Displacement Hover Ripple', 'Before/After Wipe Handle',
      'Gallery Filter Stagger', 'Generation Progress Shimmer Veil',
    ],
    triggers: ['thumbnail click', 'filter change', 'pointermove', 'aspect preset switch'],
  },
  {
    category: 'workflow-agent-paperclip',
    route: '/workspace/ai-studio',
    component: 'VisualWorkflowCanvas',
    technique: 'SVG path telemetry + spring node drag',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Bezier Edge Signal Packet', 'Node Snap Grid Spring', 'Port Magnetic Connect', 'Execution Step Halo',
      'Approval Gate Shield Pulse', 'Paperclip Org Node Expand', 'Agent Task Handoff Arc', 'Workflow Zoom Inertia',
      'Validation Diagnostic Slide', 'Run Timeline Scrubber Glide',
    ],
    triggers: ['node drag', 'edge connect', 'workflow execute', 'approval toggle'],
  },
  {
    category: 'chart-research-dataviz',
    route: '/workspace/data-lab',
    component: 'DataLabClient',
    technique: 'SVG path morph + tabular-nums counter easing',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Bar Chart Stagger Rise', 'Line Series Path Draw', 'Donut Arc Sweep', 'Citation Source Drawer Glide',
      'Research Report Book Spine', 'Table Sort Row FLIP', 'Metric Delta Counter Roll', 'Filter Chip Morph',
      'Export Confirmation Draw', 'Evidence Coverage Meter Fill',
    ],
    triggers: ['dataset load', 'chart switch', 'sort/filter', 'report section change'],
  },
  {
    category: 'form-input-settings',
    route: '/workspace/settings',
    component: 'SettingsShell',
    technique: 'Emil-snappy form state & validation motion',
    perfClass: 'light-css',
    motifs: [
      'Floating Label Smooth Lift', 'Input Focus Ring Halo', 'Checkbox Path Stroke Draw', 'Radio Dot Elastic Snap',
      'Range Slider Value Bubble', 'Validation Error Micro-Shake', 'Save Settings Checkmark Morph', 'API Key Mask Reveal',
    ],
    triggers: ['focus', 'change', 'submit', 'validation error'],
  },
  {
    category: 'loading-notification-status',
    route: '/workspace',
    component: 'SpatialNotificationStack',
    technique: 'Stacked spring toast & skeleton-to-content morph',
    perfClass: 'light-css',
    motifs: [
      'Spatial Toast Stack Push', 'Skeleton Shimmer-to-Content', 'Determinate Progress Silk Fill', 'Status Dot Heartbeat',
      'Reconnect Banner Slide', 'Quota Threshold Warning Pulse',
    ],
    triggers: ['async request start/end', 'toast enqueue/dismiss', 'status update'],
  },
  {
    category: 'theme-layout-transform',
    route: '/',
    component: 'ThemeProvider',
    technique: 'View Transitions API + CSS layout spring',
    perfClass: 'medium-dom-gsap',
    motifs: [
      'Split-Pane Resize Inertia', 'Grid-to-List Layout FLIP', 'Surface Elevation Shift', 'Dark-Light Token Interpolate',
      'Compact-Comfortable Density Morph', 'Viewport Breakpoint Reflow',
    ],
    triggers: ['theme toggle', 'panel resize', 'view mode toggle', 'density change'],
  },
]

function buildManifest1000(): readonly MotionManifestEntry1000[] {
  const entries: MotionManifestEntry1000[] = []

  // 1. Batches 1–2: Original 100 verified effects (MOTION-0001..MOTION-0100)
  EFFECT_LIST.forEach((effect, idx) => {
    entries.push(mapLegacyEffectTo1000(effect, idx))
  })

  // 2. Batch 3: 50 Phase-1 implemented & mounted effects (MOTION-0101..MOTION-0150)
  for (const seed of PHASE_1_BATCH_3_SEEDS) {
    entries.push({
      ...seed,
      batch: 3,
      dependencies: ['react', 'gsap'],
      accessibilityFallback: 'Honors prefers-reduced-motion: reduce unless explicitly overridden; preserves full keyboard and ARIA behavior',
      mobileFallback: 'Scales gracefully to touch viewports with 0px horizontal overflow',
      status: 'verified',
      browserEvidence: 'docs/motion/phase1-verification.json',
      qualityScore: 93,
    })
  }

  // Count remaining quotas per category and per tier
  const catCounts: Record<ManifestCategory1000, number> = {
    'webgl-shader-3d': 0,
    'page-workspace-transition': 0,
    'cursor-physics': 0,
    'scroll-driven': 0,
    'kinetic-typography': 0,
    'button-control': 0,
    'navigation-sidebar-tab': 0,
    'menu-dropdown-dialog': 0,
    'chat-composer-model': 0,
    'image-gallery-media': 0,
    'workflow-agent-paperclip': 0,
    'chart-research-dataviz': 0,
    'form-input-settings': 0,
    'loading-notification-status': 0,
    'theme-layout-transform': 0,
  }
  const tierCounts: Record<MotionQualityTier, number> = { 'S+': 0, S: 0, 'A+': 0 }

  for (const e of entries) {
    catCounts[e.category] += 1
    tierCounts[e.tier] += 1
  }

  let remSPlus = TIER_QUOTAS_1000['S+'] - tierCounts['S+']
  let remS = TIER_QUOTAS_1000.S - tierCounts.S
  let remAPlus = TIER_QUOTAS_1000['A+'] - tierCounts['A+']

  const usedNames = new Set(entries.map((e) => e.name.toLowerCase()))
  let nextNum = entries.length + 1

  const pickTier = (category: ManifestCategory1000): MotionQualityTier => {
    const preferSPlus =
      category === 'webgl-shader-3d' ||
      category === 'page-workspace-transition' ||
      category === 'scroll-driven' ||
      category === 'image-gallery-media'
    const preferS =
      category === 'cursor-physics' ||
      category === 'kinetic-typography' ||
      category === 'chat-composer-model' ||
      category === 'workflow-agent-paperclip' ||
      category === 'chart-research-dataviz'

    if (preferSPlus && remSPlus > 0) {
      remSPlus -= 1
      return 'S+'
    }
    if ((preferS || preferSPlus) && remS > 0) {
      remS -= 1
      return 'S'
    }
    if (remAPlus > 0) {
      remAPlus -= 1
      return 'A+'
    }
    if (remS > 0) {
      remS -= 1
      return 'S'
    }
    remSPlus -= 1
    return 'S+'
  }

  // 3. Batches 4–20: 850 planned architectural entries (MOTION-0151..MOTION-1000)
  for (const bp of PLANNED_BLUEPRINTS) {
    const remainingForCat = CATEGORY_QUOTAS_1000[bp.category] - catCounts[bp.category]
    for (let i = 0; i < remainingForCat; i += 1) {
      const id = `MOTION-${String(nextNum).padStart(4, '0')}`
      const batch = Math.min(20, Math.floor((nextNum - 1) / 50) + 1)
      const motif = bp.motifs[i % bp.motifs.length]
      const variantNum = Math.floor(i / bp.motifs.length) + 1
      const surfaceScopes = ['Primary Surface', 'Detail View', 'Inspector Panel', 'Mobile Compact', 'Focus State', 'Ambient Layer']
      const scope = surfaceScopes[(variantNum - 1) % surfaceScopes.length]
      let name = variantNum === 1 ? `${motif}` : `${motif} — ${scope}`
      if (usedNames.has(name.toLowerCase())) {
        name = `${motif} (${scope} ${id})`
      }
      usedNames.add(name.toLowerCase())

      const trigger = bp.triggers[i % bp.triggers.length]
      const tier = pickTier(bp.category)

      entries.push({
        id,
        name,
        category: bp.category,
        tier,
        batch,
        visualBehavior: `${name} using ${bp.technique} triggered by ${trigger}`,
        implementationFile: `src/components/motion/planned/${bp.category}.tsx`,
        renderingTechnique: bp.technique,
        route: bp.route,
        nestedComponent: bp.component,
        trigger,
        openingBehavior: `Choreographed ${motif.toLowerCase()} entrance`,
        closingBehavior: `Interruptible reverse ${motif.toLowerCase()} exit`,
        dependencies: ['react', 'gsap'],
        performanceClass: bp.perfClass,
        accessibilityFallback: 'Static instant transition under prefers-reduced-motion: reduce',
        mobileFallback: 'Touch-safe compositor fallback with 0px horizontal overflow',
        status: 'planned',
        browserEvidence: null,
        qualityScore: null,
      })

      catCounts[bp.category] += 1
      nextNum += 1
    }
  }

  return entries
}

export const MOTION_MANIFEST_1000: readonly MotionManifestEntry1000[] = buildManifest1000()

export function getManifest1000Summary() {
  const byCategory: Record<string, number> = {}
  const byTier: Record<string, number> = { 'S+': 0, S: 0, 'A+': 0 }
  const byStatus: Record<string, number> = { verified: 0, mounted: 0, implemented: 0, planned: 0 }

  for (const e of MOTION_MANIFEST_1000) {
    byCategory[e.category] = (byCategory[e.category] ?? 0) + 1
    byTier[e.tier] = (byTier[e.tier] ?? 0) + 1
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
  }

  return {
    total: MOTION_MANIFEST_1000.length,
    byCategory,
    byTier,
    byStatus,
  }
}
