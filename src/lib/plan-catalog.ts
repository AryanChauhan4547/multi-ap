export interface PlanCatalogCandidate {
  key?: string | null
  name?: string | null
  description?: string | null
}

/**
 * Identifies ephemeral test-generated subscription plan fixtures so they
 * never appear in customer-facing subscription catalogs.
 */
export function isTestFixturePlan(plan: PlanCatalogCandidate): boolean {
  const key = (plan.key ?? '').trim().toLowerCase()
  const name = (plan.name ?? '').trim().toLowerCase()
  const description = (plan.description ?? '').trim().toLowerCase()

  if (key.startsWith('e2e-plan-') || key.startsWith('test-plan-')) return true
  if (name.startsWith('e2e test plan') || name.includes('e2e test')) return true
  if (description.includes('ephemeral e2e test plan')) return true
  return false
}
