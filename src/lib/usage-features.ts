export const USAGE_FEATURES = {
  image: 'Image Studio',
  video: 'Video generation',
  other: 'Chat and other model activity',
} as const

export type UsageFeature = keyof typeof USAGE_FEATURES

export function usageFeature(requestId: string): UsageFeature {
  const prefix = requestId.split(':', 1)[0]
  if (prefix === 'image' || prefix === 'video') return prefix
  return 'other'
}

export function usageFeatureFilter(feature: UsageFeature) {
  if (feature === 'other') {
    return { NOT: (['image', 'video'] as const).map(key => ({ requestId: { startsWith: `${key}:` } })) }
  }
  return { requestId: { startsWith: `${feature}:` } }
}
