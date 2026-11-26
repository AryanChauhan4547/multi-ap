import Link from 'next/link'
import { MODEL_LINEUP, isAllowedChatModel } from '@/lib/flagship-models'
import { redirect } from 'next/navigation'
import { isOwnerAccount } from '@/lib/access-control'
import { getCurrentUser } from '@/lib/current-user'
import { getPrisma } from '@/lib/prisma'
import { getProviderCredentialEnvironmentKey } from '@/lib/providers'
import { hasEnvironmentProviderCredential } from '@/lib/providers/provider-config'
import type { TextProviderKey } from '@/lib/providers/types'
import ProviderVerificationForm from '@/components/provider-verification-form'
import ProviderCredentialForm from '@/components/provider-credential-form'
import AdminPlanManager from '@/components/admin-plan-manager'
import AdminGuestPolicy from '@/components/admin-guest-policy'
import AdminUserManager from '@/components/admin-user-manager'
import AdminFeatureManager from '@/components/admin-feature-manager'
import { canManageUserTarget } from '@/lib/user-admin-policy'
import ModelPricingForm from '@/components/model-pricing-form'

export const dynamic = 'force-dynamic'

const providers: Array<{ key: TextProviderKey; name: string }> = [
  { key: 'freellmapi', name: 'FreeLLMAPI · Free routes' },
  { key: 'openai', name: 'OpenAI' },
  { key: 'anthropic', name: 'Anthropic' },
  { key: 'gemini', name: 'Google Gemini' },
  { key: 'xai', name: 'xAI' },
  { key: 'deepseek', name: 'DeepSeek' },
  { key: 'alibaba', name: 'Alibaba Cloud Model Studio' },
  { key: 'openrouter', name: 'OpenRouter' },
  { key: 'mistral', name: 'Mistral AI' },
  { key: 'cohere', name: 'Cohere' },
  { key: 'perplexity', name: 'Perplexity' },
  { key: 'moonshot', name: 'Moonshot AI (Kimi)' },
  { key: 'groq', name: 'Groq' },
  { key: 'bedrock', name: 'Amazon Bedrock' },
  { key: 'ollama', name: 'Ollama · Local models' },
  { key: 'meshapi', name: 'MeshAPI · 900+ Models' },
]

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []
}

export default async function AdminPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/signin?callbackUrl=/admin')
  if (!isOwnerAccount(user)) redirect('/workspace')

  const owner = isOwnerAccount(user)
  const db = getPrisma()
  const [{ spendWindowStart }] = await db.$queryRaw<Array<{ spendWindowStart: Date }>>`SELECT NOW() - INTERVAL '30 days' AS "spendWindowStart"`
  const [registeredProviders, plans, operationalModels, initialUserRows, initialUserCount, auditEvents, providerSpend, unknownCostCount] = await Promise.all([db.provider.findMany({
    where: { key: { in: providers.map((provider) => provider.key) } },
    select: {
      key: true,
      status: true,
      costCurrency: true,
      encryptedCredential: true,
      models: {
        orderBy: { displayName: 'asc' },
        select: { id: true, displayName: true, providerModelId: true, status: true, lastVerifiedAt: true, inputPricePerMTok: true, outputPricePerMTok: true },
      },
    },
  }), db.subscriptionPlan.findMany({ orderBy: { createdAt: 'asc' } }), db.aIModel.findMany({
    where: { status: 'OPERATIONAL', provider: { status: 'OPERATIONAL' } },
    orderBy: [{ provider: { name: 'asc' } }, { displayName: 'asc' }],
    select: { providerModelId: true, displayName: true, provider: { select: { key: true, name: true } } },
  }), owner ? db.user.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 25,
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
      isActive: true,
      billingExempt: true,
      createdAt: true,
      subscriptions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { status: true, trialEndsAt: true, currentPeriodEndsAt: true, plan: { select: { name: true, key: true } } },
      },
    },
  }) : Promise.resolve([]), owner ? db.user.count() : Promise.resolve(0), owner ? db.auditLog.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 40,
    select: {
      id: true,
      action: true,
      targetType: true,
      targetId: true,
      metadata: true,
      createdAt: true,
      actor: { select: { email: true } },
    },
  }) : Promise.resolve([]), owner ? db.usageRecord.groupBy({
    by: ['providerKey', 'providerCostCurrency'],
    where: { createdAt: { gte: spendWindowStart }, providerCost: { not: null } },
    _sum: { providerCost: true },
    _count: { _all: true },
    orderBy: { providerKey: 'asc' },
  }) : Promise.resolve([]), owner ? db.usageRecord.count({
    where: { createdAt: { gte: spendWindowStart }, providerCost: null },
  }) : Promise.resolve(0)])
  const providerByKey = new Map(registeredProviders.map((provider) => [provider.key, provider]))
  const planValues = plans.map((plan) => {
    const entitlements = plan.featureEntitlements as { features?: unknown; modelIds?: unknown }
    return {
      id: plan.id,
      key: plan.key,
      name: plan.name,
      description: plan.description,
      monthlyPriceMinor: plan.monthlyPriceMinor,
      yearlyPriceMinor: plan.yearlyPriceMinor,
      currency: plan.currency,
      trialDays: plan.trialDays,
      monthlyTokenAllowance: plan.monthlyTokenAllowance?.toString() ?? null,
      isActive: plan.isActive,
      features: stringArray(entitlements.features),
      modelIds: stringArray(entitlements.modelIds),
    }
  })
  const modelOptions = operationalModels.map((model) => ({
    key: `${model.provider.key}:${model.providerModelId}`,
    name: `${model.displayName} · ${model.provider.name}`,
  }))
  const userValues = initialUserRows.map((target) => ({
    ...target,
    emailVerified: target.emailVerified?.toISOString() ?? null,
    createdAt: target.createdAt.toISOString(),
    subscriptions: target.subscriptions.map((subscription) => ({
      ...subscription,
      trialEndsAt: subscription.trialEndsAt?.toISOString() ?? null,
      currentPeriodEndsAt: subscription.currentPeriodEndsAt?.toISOString() ?? null,
    })),
    canManage: canManageUserTarget(user.id, target),
  }))

  return (
    <main className="min-h-screen bg-[var(--background)] px-5 py-12 text-[var(--foreground)] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/workspace" className="text-sm font-medium text-[var(--primary)]">← Workspace</Link>
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">Protected administration</p>
        <h1 className="mt-3 text-3xl font-semibold">Admin Dashboard</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
          {owner ? 'Owner identity is checked against the verified email and persisted Super Admin role. Platform billing exemption is separate from upstream provider costs.' : 'Administrator access is verified against the persisted account role.'}
        </p>

        {/* Enhanced Platform Operations Manager */}
        {owner && <AdminFeatureManager />}

        <div className="mt-8 space-y-5">
          {providers.filter((definition) => MODEL_LINEUP.some((model) => model.key === definition.key)).map((definition) => {
            const storedProvider = providerByKey.get(definition.key)
            const provider = storedProvider ? { ...storedProvider, models: storedProvider.models.filter((model) => isAllowedChatModel(definition.key, model.providerModelId)) } : undefined
            const credentialKey = getProviderCredentialEnvironmentKey(definition.key)
            const environmentManaged = definition.key === 'bedrock'
              ? Boolean(process.env.AWS_REGION?.trim() || process.env.AWS_DEFAULT_REGION?.trim())
              : hasEnvironmentProviderCredential(definition.key)
            const hasCredential = environmentManaged || Boolean(provider?.encryptedCredential)
            return (
              <section key={definition.key} className="rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-semibold">{definition.name} provider</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{definition.key === 'bedrock' ? 'Uses AWS IAM credentials from the server credential provider chain; static AWS keys are never stored in OmniAI.' : 'Credentials are managed server-side and never returned to the browser.'}</p></div>
                  <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium">{provider?.status ?? 'NOT_CONFIGURED'}</span>
                </div>
                <ProviderCredentialForm providerKey={definition.key} providerName={definition.name} configured={hasCredential} environmentManaged={environmentManaged} encryptionReady={Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)} />
                {definition.key === 'freellmapi' && <p className="mt-3 text-sm text-[var(--text-secondary)]">Text routes: Qwen 3.5 397B via anonymous OVH and Dots3 Note Preview via anonymous Kilo. Kilo free routes may collect data for training and require manual chat consent. Free access is rate limited. <a className="underline" href="http://127.0.0.1:3001" target="_blank" rel="noreferrer">Open local gateway dashboard</a></p>}
                  {hasCredential ? (
                  <ProviderVerificationForm providerKey={definition.key} providerName={definition.name} />
                ) : (
                  <p className="mt-5 rounded-lg border border-[var(--warning)]/30 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">{definition.key === 'bedrock' ? 'Set AWS_REGION and provide the server with an AWS IAM role or standard AWS SDK credentials before discovering or verifying models.' : `Add an encrypted credential above or set ${credentialKey} on the server before verifying a model.`}</p>
                )}
                <div className="mt-6 border-t border-[var(--border)] pt-5">
                  <h3 className="text-sm font-semibold">Registered models</h3>
                  {!provider?.models.length ? (
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">No models have been tested yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[var(--border)]">
                      {provider.models.map((model) => (
                        <li key={model.id} className="py-3 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>{model.displayName}<span className="ml-2 text-xs text-[var(--text-secondary)]">{model.providerModelId}</span></span>
                            <span className="text-xs text-[var(--text-secondary)]">{model.status}{model.lastVerifiedAt ? ` - verified ${model.lastVerifiedAt.toLocaleString()}` : ''}</span>
                          </div>
                          <ModelPricingForm
                            modelId={model.id}
                            displayName={model.displayName}
                            inputPrice={model.inputPricePerMTok?.toString() ?? null}
                            outputPrice={model.outputPricePerMTok?.toString() ?? null}
                            currency={provider.costCurrency}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            )
          })}
        </div>

        {owner && <AdminUserManager actorId={user.id} initialUsers={userValues} initialTotal={initialUserCount} plans={plans.filter((plan) => plan.isActive).map((plan) => ({ id: plan.id, key: plan.key, name: plan.name }))} />}

        {owner && (
          <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
            <h2 className="font-semibold">Upstream provider cost · last 30 days</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">Provider charges are separate from OmniAI platform subscriptions. Totals combine provider-reported costs and estimates from configured model rates, grouped by provider currency; currencies are not converted. {unknownCostCount.toLocaleString()} usage records have no cost value.</p>
            {providerSpend.length === 0 ? (
              <p className="mt-4 rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--text-secondary)]">No provider costs are recorded in this period.</p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--border)]">
                {providerSpend.map((item) => (
                  <li key={`${item.providerKey}:${item.providerCostCurrency ?? 'unknown'}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span>{item.providerKey}<span className="ml-2 text-xs text-[var(--text-secondary)]">{item.providerCostCurrency ?? 'Currency unknown'} · {item._count._all.toLocaleString()} requests</span></span>
                    <span className="font-medium tabular-nums">{item._sum.providerCost?.toString() ?? '0'} {item.providerCostCurrency ?? ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {owner && (
          <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">Security audit activity</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Most recent 40 recorded account, provider, plan, and subscription events.</p>
              </div>
              <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">{auditEvents.length} events</span>
            </div>
            {auditEvents.length === 0 ? (
              <p className="mt-5 rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--text-secondary)]">No audit events have been recorded yet.</p>
            ) : (
              <ol className="mt-4 divide-y divide-[var(--border)]">
                {auditEvents.map((event) => (
                  <li key={event.id} className="grid gap-2 py-4 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <p className="font-medium">{event.action.replaceAll('_', ' ')}</p>
                      <p className="mt-1 break-all text-xs text-[var(--text-secondary)]">
                        Actor: {event.actor?.email ?? 'System'}{event.targetType ? ` · Target: ${event.targetType}` : ''}{event.targetId ? ` (${event.targetId})` : ''}
                      </p>
                      {event.metadata && <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--background)] p-2 text-[11px] text-[var(--text-secondary)]">{JSON.stringify(event.metadata, null, 2)}</pre>}
                    </div>
                    <time className="text-xs text-[var(--text-secondary)]" dateTime={event.createdAt.toISOString()}>{event.createdAt.toLocaleString()}</time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] p-6">
          <h2 className="font-semibold">PostgreSQL foundation</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">The database schema includes accounts, verified roles, plans, subscriptions, providers, models, conversations, messages, quota reservations, immutable usage rows, and audit logs. User and plan dashboards will show records after a configured migration.</p>
          {owner && <p className="mt-3 text-xs text-[var(--text-secondary)]">Owner registration must be completed with OWNER_EMAIL, then explicitly promoted through the audited bootstrap script.</p>}
        </section>
        <AdminPlanManager plans={planValues} models={modelOptions} />
        <AdminGuestPolicy />
      </div>
    </main>
  )
}
