export type ProviderLifecycle = 'NOT_CONFIGURED' | 'CONFIGURED_UNVERIFIED' | 'OPERATIONAL' | 'DEGRADED' | 'DISABLED'

export function verificationConfigurationChanged(
  initialProviderUpdatedAt: Date,
  currentProviderUpdatedAt: Date,
  initialModelStatus: ProviderLifecycle,
  currentModelStatus: ProviderLifecycle,
): boolean {
  return initialProviderUpdatedAt.getTime() !== currentProviderUpdatedAt.getTime() ||
    initialModelStatus !== currentModelStatus
}

export function canActivateVerifiedModel(
  providerStatus: ProviderLifecycle,
  modelStatus: ProviderLifecycle,
  configurationChanged: boolean,
): boolean {
  return !configurationChanged && providerStatus !== 'DISABLED' && modelStatus !== 'DISABLED'
}

export function providerStatusAfterFailedVerification(
  currentStatus: ProviderLifecycle,
  otherOperationalModels: number,
  modelWasOperational: boolean,
): ProviderLifecycle {
  if (currentStatus === 'DISABLED') return 'DISABLED'
  if (otherOperationalModels > 0 || modelWasOperational) return 'OPERATIONAL'
  return 'DEGRADED'
}
