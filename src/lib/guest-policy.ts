import { z } from 'zod'

/** Anonymous generation is opt-in and always requires explicit model and spending limits. */
export const guestPolicySchema = z.object({
  enabled: z.boolean(),
  modelIds: z.array(z.string().min(1).max(128)).max(20),
  imageModelIds: z.array(z.string().min(1).max(128)).max(20),
  requestsPerSession: z.number().int().min(1).max(100),
  dailyRequestsPerIp: z.number().int().min(1).max(1000),
  maxInputTokens: z.number().int().min(1).max(8000),
  maxOutputTokens: z.number().int().min(1).max(2048),
  concurrentRequests: z.number().int().min(1).max(2),
  imageRequestsPerSession: z.number().int().min(0).max(100).default(0),
  dailyImageRequestsPerIp: z.number().int().min(0).max(1000).default(0),
  imageSpendLimitUsd: z.string().regex(/^(?:0|[1-9]\d{0,3})(?:\.\d{1,6})?$/).default('0'),
  sessionHours: z.number().int().min(1).max(24),
  dailySpendLimitUsd: z.string().regex(/^(?:0|[1-9]\d{0,3})(?:\.\d{1,6})?$/),
}).strict().superRefine((policy, context) => {
  if (new Set(policy.modelIds).size !== policy.modelIds.length) context.addIssue({ code: 'custom', message: 'Model IDs must be unique.', path: ['modelIds'] })
  if (new Set(policy.imageModelIds).size !== policy.imageModelIds.length) context.addIssue({ code: 'custom', message: 'Image model IDs must be unique.', path: ['imageModelIds'] })
  if (policy.enabled && (!policy.modelIds.length || Number(policy.dailySpendLimitUsd) <= 0)) {
    context.addIssue({ code: 'custom', message: 'Enabled guest access requires selected models and a positive spending cap.' })
  }
  if (policy.imageRequestsPerSession > 0 && (!policy.imageModelIds.length || Number(policy.imageSpendLimitUsd) <= 0)) {
    context.addIssue({ code: 'custom', message: 'Enabled guest image generation requires selected image models and a positive spending cap.' })
  }
})

export type GuestPolicy = z.infer<typeof guestPolicySchema>
export const DEFAULT_GUEST_POLICY: Readonly<GuestPolicy> = Object.freeze({
  enabled: false, modelIds: [], imageModelIds: [], requestsPerSession: 3, dailyRequestsPerIp: 5,
  maxInputTokens: 1000, maxOutputTokens: 256, concurrentRequests: 1,
  imageRequestsPerSession: 0, dailyImageRequestsPerIp: 0, imageSpendLimitUsd: '0',
  sessionHours: 2, dailySpendLimitUsd: '0',
})
