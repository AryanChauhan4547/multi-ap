export type AssignablePlan = {
  key: string
  isActive: boolean
  trialDays: number
}

export type SubscriptionTarget = {
  isActive: boolean
  emailVerified: Date | null
  trialStartedAt: Date | null
}

export type ManualSubscriptionInput = {
  status: 'TRIALING' | 'ACTIVE'
  periodDays?: number
}

export function validateManualSubscriptionAssignment(
  input: ManualSubscriptionInput,
  plan: AssignablePlan,
  target: SubscriptionTarget,
): string | null {
  if (!target.isActive || !target.emailVerified) return 'Only an active, verified account can receive access.'
  if (!plan.isActive) return 'The selected plan is inactive.'
  if (input.status === 'TRIALING') {
    if (plan.key !== 'free-trial') return 'Only the free-trial plan can be assigned as a trial.'
    if (target.trialStartedAt) return 'This account has already used its free trial.'
    if (plan.trialDays < 1 || plan.trialDays > 90) return 'The free-trial plan must have a duration from 1 to 90 days.'
    return null
  }
  if (plan.key === 'free-trial') return 'The free-trial plan cannot be granted as a paid or manual active plan.'
  if (!input.periodDays || !Number.isInteger(input.periodDays) || input.periodDays < 1 || input.periodDays > 366) {
    return 'Manual active access requires a duration from 1 to 366 days.'
  }
  return null
}
