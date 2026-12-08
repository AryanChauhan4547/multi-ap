import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import ts from 'typescript'
const nativeRequire = createRequire(import.meta.url)
function Link({ href, children, ...props }) { return jsx.jsx('a', { href, ...props, children }) }
function load(path) {
  const exports = {}
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, {
    exports, TextEncoder,
    require(name) {
      if (name === 'react') return React
      if (name === 'react/jsx-runtime') return jsx
      if (name === 'next/link') return { __esModule: true, default: Link }
      if (name === '@/components/chat-markdown') return { __esModule: true, default: ({ content }) => jsx.jsx('div', { children: content }) }
      if (name === '@/components/omni-logo') return { __esModule: true, OmniLogoMark: () => jsx.jsx('span', {}), OmniBrand: ({ href }) => jsx.jsx('a', { href, children: 'OmniAI' }) }
      if (name === '@/hooks/use-theme') return { __esModule: true, useTheme: () => ({ theme: 'dark', toggleTheme: () => {} }) }
      if (name === '@/providers/MotionProvider') return { __esModule: true, useMotion: () => ({ effectiveQuality: 'static', preference: 'static', setPreference: () => {}, capabilities: { isTouchPrimary: false, prefersReducedMotion: true }, isPageVisible: true, activeEffects: 0, registerActiveEffect: () => () => {}, frameMetrics: { currentFps: 0, avgFrameMs: 0, p95FrameMs: 0, droppedFrames: 0, sampleCount: 0 }, setMonitoringEnabled: () => {} }) }
      if (name === '@/lib/prompt-intelligence') return { __esModule: true, compilePrompt: ({ prompt }) => ({ originalPrompt: prompt, optimizedPrompt: prompt, passThrough: false, passThroughReason: null, detectedLanguage: { language: 'english', confidence: 0.9, script: 'latin' }, tokenEstimateBefore: 1, tokenEstimateAfter: 10, diff: [], diagnostics: [], evaluation: { criteria: [], passedCount: 0, totalCount: 0, tokenDelta: 0, clarityNote: '' }, assumptions: [], variables: [], variations: [] }), TARGET_FAMILY_LABELS: { general: 'General', openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Gemini', 'local-ollama': 'Local Ollama', 'image-diffusion': 'Image', 'coding-agent': 'Coding' }, WORKSPACE_LABELS: { chat: 'Chat', image: 'Image Studio', research: 'Deep Research', coding: 'Coding Workspace' } }
      if (
        name === '@/components/motion' ||
        name.startsWith('@/components/motion/effects/') ||
        name.startsWith('@/components/motion/controls/') ||
        name.startsWith('@/components/motion/typography/') ||
        name.startsWith('@/components/motion/cursor-physics/') ||
        name.startsWith('@/components/motion/scroll/') ||
        name.startsWith('@/components/motion/webgl/') ||
        name.startsWith('@/components/motion/galleries/') ||
        name.startsWith('@/components/motion/transitions/') ||
        name.startsWith('@/components/motion/app-interactions/')
      ) {
        const Passthrough = ({ children, text, frontContent, revealedContent, pages, ...props }) => jsx.jsx('div', { ...props, children: children ?? text ?? frontContent ?? revealedContent ?? (Array.isArray(pages) ? pages.map((p) => p.title).join(' ') : null) })
        return {
          __esModule: true,
          BookFlip: Passthrough,
          FlashlightMode: Passthrough,
          FollowText: Passthrough,
          GlassShatter: Passthrough,
          LiquidGlass: Passthrough,
          PhotoTrail: Passthrough,
          PondRipple: Passthrough,
          PourScroll: Passthrough,
          SilkPage: Passthrough,
          SunsetScroll: Passthrough,
          MorphingMenuIcon: Passthrough,
          ExpandingNavigation: Passthrough,
          RollingText: Passthrough,
          MaskedTextReveal: Passthrough,
          MagneticButton: Passthrough,
          OrbitSystem3D: Passthrough,
          InteractiveParticleCloud: Passthrough,
          FluidShaderDistortion: Passthrough,
          OpticalRefractionLens: Passthrough,
          DynamicCausticLighting: Passthrough,
          GpuSmokeSimulation: Passthrough,
          CurtainReveal: Passthrough,
          MaskedWindowReveal: Passthrough,
          ElasticCursor: Passthrough,
          CursorInertia: Passthrough,
          GooeyCursorTrail: Passthrough,
          ParticleAttraction: Passthrough,
          RepulsionField: Passthrough,
          GravityField: Passthrough,
          CursorMomentumTilt: Passthrough,
          MultiLayerParallax: Passthrough,
          CardStack3D: Passthrough,
          ScrollDrivenCamera: Passthrough,
          ScrollControlledVideo: Passthrough,
          StickyChapterReveal: Passthrough,
          ScrollSvgDraw: Passthrough,
          RadialScrollCarousel: Passthrough,
          ScrollZoomTunnel: Passthrough,
          CharacterStagger: Passthrough,
          WordCascade: Passthrough,
          TextScramble: Passthrough,
          WaveTypography: Passthrough,
          VariableFontMorph: Passthrough,
          TextOutlineDraw: Passthrough,
          RadialTextMarquee: Passthrough,
          PerspectiveTextRotation: Passthrough,
          InfiniteDraggableGallery: Passthrough,
          ImageDisplacementReveal: Passthrough,
          LayeredImageSlider: Passthrough,
          ImageAccordion: Passthrough,
          PolaroidScatter: Passthrough,
          DepthTilesCarousel: Passthrough,
          InteractiveComparisonSlider: Passthrough,
          SpringPhysicsCard: Passthrough,
          Cube3DTransition: Passthrough,
          LiquidMorphTransition: Passthrough,
          DockMagnification: Passthrough,
          ProceduralFabricWaves: Passthrough,
        }
      }
      if (name === '@/components/motion/MotionShowcase') return { __esModule: true, MotionShowcase: () => jsx.jsx('div', { children: 'Motion Lab' }) }
      if (name === '@heroicons/react/24/outline' || name === 'lucide-react') return nativeRequire(name)
      throw new Error(name)
    },
  })
  return exports.default
}
const Guest = load('../src/components/guest-workspace.tsx'), Landing = load('../src/components/landing-page.tsx')
const visitor = renderToStaticMarkup(jsx.jsx(Guest, { signedIn: false }))
assert.match(visitor, /Try OmniAI without signing in/); assert.match(visitor, /Opening your temporary guest session/)
assert.match(visitor, /href="\/auth\/register"/); assert.doesNotMatch(visitor, /Import to Account/)
assert.match(visitor, /<button[^>]*disabled[^>]*>[\s\S]*Send[\s\S]*<\/button>/)
const authenticated = renderToStaticMarkup(jsx.jsx(Guest, { signedIn: true }))
assert.match(authenticated, /href="\/workspace\/chat"/)
const landing = renderToStaticMarkup(jsx.jsx(Landing, {}))
assert.match(landing, /href="\/guest"[^>]*>Try Without Login/)
assert.match(landing, /href="\/auth\/signin"[^>]*>Sign In \/ Create Account/)
assert.doesNotMatch(landing, /value="coding-agent"|Coding &amp; Repo Agent|value="coding"|Coding Workspace/)
console.log('PASS: production React guest/landing entry, safe initial send state, and auth entry points')
