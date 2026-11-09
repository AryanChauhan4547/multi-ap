import { z } from 'zod'

export const planInputSchema = z.object({
  key: z.string().trim().toLowerCase().min(2).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable(),
  monthlyPriceMinor: z.number().int().min(0).max(1_000_000_000).nullable(),
  yearlyPriceMinor: z.number().int().min(0).max(1_000_000_000).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  trialDays: z.number().int().min(0).max(90),
  monthlyTokenAllowance: z.string().regex(/^\d{1,20}$/).nullable(),
  isActive: z.boolean(),
  featureEntitlements: z.object({
    features: z.array(z.enum(['chat', 'compare'])).max(2).refine((features) => new Set(features).size === features.length),
    modelIds: z.array(z.string().min(3).max(192)).max(100).refine((ids) => new Set(ids).size === ids.length),
  }).strict(),
}).strict()

export type PlanInput = z.infer<typeof planInputSchema>

export function validatePlanSemantics(plan: PlanInput, operationalModelKeys: ReadonlySet<string>): string | null {
  const { features, modelIds } = plan.featureEntitlements
  if (features.includes('compare') && !features.includes('chat')) return 'Comparison access requires chat access.'
  if (features.includes('chat') && modelIds.length === 0) return 'A plan with chat access must include at least one model.'
  if (features.includes('compare') && modelIds.length < 2) return 'A comparison plan must include at least two models.'
  if (modelIds.some((modelId) => !operationalModelKeys.has(modelId))) return 'Plan model access can include only currently operational models.'
  if (plan.key === 'free-trial') {
    if (plan.trialDays < 1) return 'The free trial must last from 1 to 90 days.'
    if (plan.monthlyTokenAllowance === null || BigInt(plan.monthlyTokenAllowance) < BigInt(1)) return 'The free trial must have a positive monthly token allowance.'
    if (!features.includes('chat') || modelIds.length < 1) return 'The free trial must include chat access and at least one model.'
  } else if (plan.trialDays !== 0) {
    return 'Only the free-trial plan can have trial days.'
  }
  return null
}
