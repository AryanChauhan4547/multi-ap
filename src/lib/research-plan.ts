/** Normalize user-edited research subtopics to a small, deterministic budget. */
export type ResearchDepth = 'quick' | 'standard' | 'deep' | 'exhaustive'

const PLAN_LIMITS: Record<ResearchDepth, number> = {
  quick: 1,
  standard: 2,
  deep: 3,
  exhaustive: 5,
}

export function getResearchPlanLimit(depth: ResearchDepth): number {
  return PLAN_LIMITS[depth]
}

export function normalizeResearchPlan(items: string[] | undefined, limit: number): string[] {
  if (!Number.isInteger(limit) || limit < 1) return []
  return [...new Set((items ?? []).map((item) => item.trim()).filter(Boolean))].slice(0, limit)
}
