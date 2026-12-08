import { isEffectAllowedOnRoute } from './registry.ts'
import type { MotionQuality } from './types.ts'

export type NavigationDirection = 'forward' | 'back' | 'lateral'

export interface WorkspaceTransitionSpec {
  id: string
  motionId: string
  durationMs: number
  mode:
    | 'canvas'
    | 'css-bands'
    | 'css-fold'
    | 'css-blinds'
    | 'css-scanline'
    | 'css-shutter'
    | 'css-rule'
    | 'css-ribbon'
    | 'css-veil'
    | 'css-depth'
    | 'css-bars'
  accent: string
}

/**
 * Deterministic spatial ordering of workspace sections used by MOTION-000248
 * to classify navigation direction (forward / back / lateral).
 */
export const WORKSPACE_SECTION_ORDER: readonly string[] = [
  'overview',
  'chat',
  'ai-studio',
  'research',
  'media',
  'projects',
  'knowledge',
  'data-lab',
  'agents',
  'history',
  'usage',
  'premium',
  'settings',
  'admin',
] as const

/**
 * All 14 distinct per-workspace transition identities (MOTION-0101..MOTION-0114).
 * Never falls back to universal Glass Shatter.
 */
export const TRANSITION_BY_SECTION: Record<string, WorkspaceTransitionSpec> = {
  overview: {
    id: 'spatial-iris-overview',
    motionId: 'MOTION-0101',
    durationMs: 420,
    mode: 'canvas',
    accent: 'rgba(99, 102, 241, 0.34)',
  },
  chat: {
    id: 'acoustic-wave-chat',
    motionId: 'MOTION-0102',
    durationMs: 400,
    mode: 'canvas',
    accent: 'rgba(59, 130, 246, 0.32)',
  },
  'ai-studio': {
    id: 'prismatic-bands-ai-studio',
    motionId: 'MOTION-0103',
    durationMs: 440,
    mode: 'css-bands',
    accent: 'rgba(139, 92, 246, 0.24)',
  },
  research: {
    id: 'folio-spine-research',
    motionId: 'MOTION-0104',
    durationMs: 420,
    mode: 'css-fold',
    accent: 'rgba(16, 185, 129, 0.26)',
  },
  media: {
    id: 'optical-caustic-media',
    motionId: 'MOTION-0105',
    durationMs: 460,
    mode: 'canvas',
    accent: 'rgba(245, 158, 11, 0.30)',
  },
  projects: {
    id: 'spatial-depth-projects',
    motionId: 'MOTION-0106',
    durationMs: 400,
    mode: 'css-depth',
    accent: 'rgba(99, 102, 241, 0.22)',
  },
  knowledge: {
    id: 'indexed-blind-knowledge',
    motionId: 'MOTION-0107',
    durationMs: 420,
    mode: 'css-blinds',
    accent: 'rgba(14, 165, 233, 0.22)',
  },
  'data-lab': {
    id: 'matrix-scanline-datalab',
    motionId: 'MOTION-0108',
    durationMs: 400,
    mode: 'css-scanline',
    accent: 'rgba(34, 197, 94, 0.34)',
  },
  agents: {
    id: 'neural-orbit-agents',
    motionId: 'MOTION-0109',
    durationMs: 440,
    mode: 'canvas',
    accent: 'rgba(168, 85, 247, 0.30)',
  },
  history: {
    id: 'chronological-ribbon-history',
    motionId: 'MOTION-0110',
    durationMs: 380,
    mode: 'css-ribbon',
    accent: 'rgba(148, 163, 184, 0.28)',
  },
  usage: {
    id: 'telemetry-bar-usage',
    motionId: 'MOTION-0111',
    durationMs: 400,
    mode: 'css-bars',
    accent: 'rgba(59, 130, 246, 0.26)',
  },
  premium: {
    id: 'refractive-veil-premium',
    motionId: 'MOTION-0112',
    durationMs: 440,
    mode: 'css-veil',
    accent: 'rgba(212, 175, 55, 0.24)',
  },
  settings: {
    id: 'precision-shutter-settings',
    motionId: 'MOTION-0113',
    durationMs: 360,
    mode: 'css-shutter',
    accent: 'rgba(113, 113, 122, 0.24)',
  },
  admin: {
    id: 'editorial-rule-admin',
    motionId: 'MOTION-0114',
    durationMs: 300,
    mode: 'css-rule',
    accent: 'rgba(113, 113, 122, 0.45)',
  },
}

export const DEFAULT_WORKSPACE_TRANSITION_SPEC: WorkspaceTransitionSpec =
  TRANSITION_BY_SECTION.overview

/**
 * Resolves the deterministic per-workspace transition spec, navigation direction,
 * and whether the controlled Media Studio shatter accent is permitted (MOTION-000248).
 */
export function resolveWorkspaceTransition(params: {
  fromSection: string
  toSection: string
  pathname: string
  quality: MotionQuality
}): {
  spec: WorkspaceTransitionSpec
  direction: NavigationDirection
  useShatterAccent: boolean
} {
  const { fromSection, toSection, pathname, quality } = params
  const spec = TRANSITION_BY_SECTION[toSection] ?? DEFAULT_WORKSPACE_TRANSITION_SPEC

  const fromIdx = WORKSPACE_SECTION_ORDER.indexOf(fromSection)
  const toIdx = WORKSPACE_SECTION_ORDER.indexOf(toSection)
  let direction: NavigationDirection = 'lateral'
  if (fromIdx !== -1 && toIdx !== -1 && fromIdx !== toIdx) {
    direction = toIdx > fromIdx ? 'forward' : 'back'
  }

  const isRestrictedRoute =
    pathname.startsWith('/workspace/video/search') || pathname.startsWith('/admin')

  const useShatterAccent =
    quality !== 'static' &&
    !isRestrictedRoute &&
    toSection === 'media' &&
    (fromSection === 'overview' || fromSection === 'ai-studio') &&
    isEffectAllowedOnRoute('glass-shatter', pathname)

  return { spec, direction, useShatterAccent }
}
