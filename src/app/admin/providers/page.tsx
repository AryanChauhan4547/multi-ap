import { redirect } from 'next/navigation'
import { MODEL_LINEUP, isAllowedChatModel } from '@/lib/flagship-models'
import { getAdminViewerContext } from '@/lib/admin-auth'
import { hasAdminPermission } from '@/lib/admin-permissions'
import { getPrisma } from '@/lib/prisma'
import { getProviderCredentialEnvironmentKey } from '@/lib/providers'
import { hasEnvironmentProviderCredential } from '@/lib/providers/provider-config'
import type { TextProviderKey } from '@/lib/providers/types'
import ProviderCredentialForm from '@/components/provider-credential-form'
import ProviderVerificationForm from '@/components/provider-verification-form'
import ModelPricingForm from '@/components/model-pricing-form'
import { AdminPageHeader, AdminPanelCard, StatusBadge } from '@/components/admin/admin-ui'

export const dynamic = 'force-dynamic'

const PROVIDERS: Array<{ key: TextProviderKey; name: string }> = [
  { key: 'openai', name: 'OpenAI' },
  { key: 'anthropic', name: 'Anthropic' },
  { key: 'gemini', name: 'Google Gemini' },
  { key: 'groq', name: 'Groq' },
  { key: 'openrouter', name: 'OpenRouter' },
  { key: 'nvidia', name: 'NVIDIA NIM' },
  { key: 'cohere', name: 'Cohere' },
  { key: 'sambanova', name: 'SambaNova' },
  { key: 'mistral', name: 'Mistral AI' },
  { key: 'ollama-cloud', name: 'Ollama Cloud' },
  { key: 'pollinations', name: 'Pollinations AI' },
  { key: 'ovhcloud', name: 'OVHcloud AI' },
  { key: 'cloudflare', name: 'Cloudflare Workers AI' },
  { key: 'deepseek', name: 'DeepSeek' },
  { key: 'ollama', name: 'Ollama · Local models' },
]

export default async function AdminProvidersPage() {
  const ctx = await getAdminViewerContext()
  if (!ctx) redirect('/auth/signin?callbackUrl=/admin/providers')
  if (!hasAdminPermission(ctx.permissions, 'providers.read')) redirect('/admin')

  const db = getPrisma()
  const registeredProviders = await db.provider.findMany({
    where: { key: { in: PROVIDERS.map((p) => p.key) } },
    select: {
      key: true,
      status: true,
      costCurrency: true,
      encryptedCredential: true,
      models: {
        orderBy: { displayName: 'asc' },
        select: {
          id: true,
          displayName: true,
          providerModelId: true,
          status: true,
          lastVerifiedAt: true,
          inputPricePerMTok: true,
          outputPricePerMTok: true,
        },
      },
    },
  })

  const providerByKey = new Map(registeredProviders.map((p) => [p.key, p]))
  const canManageCredentials = ctx.isOwner
  const canVerify = ctx.isOwner
  const encryptionReady = Boolean(process.env.PROVIDER_CREDENTIAL_ENCRYPTION_KEY)


  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="AI & Usage"
        title="Providers & Models"
        description="Manage encrypted API credentials, verify model access, and configure token pricing per million tokens."
      />

      {!encryptionReady && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-600 dark:text-amber-300">
          <p className="font-semibold">Server-side credential encryption key not configured</p>
          <p className="mt-1 opacity-90">
            Set <code className="font-mono">PROVIDER_CREDENTIAL_ENCRYPTION_KEY</code> in <code className="font-mono">.env.local</code> (generate with <code className="font-mono">openssl rand -hex 32</code>) to enable encrypted API key storage in the database. Environment-managed keys (<code className="font-mono">OPENAI_API_KEY</code>, <code className="font-mono">GEMINI_API_KEY</code>, etc.) still work without it.
          </p>
        </div>
      )}

      <div data-motion-id="MOTION-000348" className="omni-card-stagger space-y-5">
        {PROVIDERS.map((definition) => {
          const storedProvider = providerByKey.get(definition.key)
          const provider = storedProvider
            ? {
                ...storedProvider,
                models: storedProvider.models.filter((m) =>
                  isAllowedChatModel(definition.key, m.providerModelId),
                ),
              }
            : undefined
          const credentialKey = getProviderCredentialEnvironmentKey(definition.key)
          const environmentManaged = hasEnvironmentProviderCredential(definition.key)
          const hasCredential = environmentManaged || Boolean(provider?.encryptedCredential)
          const rawStatus = provider?.status ?? (hasCredential ? 'CONFIGURED' : 'NOT_CONFIGURED')
          const verifiedOperational = rawStatus === 'OPERATIONAL' && provider?.models.some((m) => Boolean(m.lastVerifiedAt))
          const displayStatus =
            rawStatus === 'OPERATIONAL' && !verifiedOperational
              ? 'CONFIGURED_UNVERIFIED'
              : rawStatus === 'OPERATIONAL'
                ? 'VERIFIED_OPERATIONAL'
                : rawStatus

          return (
            <AdminPanelCard
              key={definition.key}
              title={definition.name}
              description="Credentials are encrypted server-side and never returned to the browser."
              actions={
                <StatusBadge
                  tone={
                    displayStatus === 'VERIFIED_OPERATIONAL'
                      ? 'success'
                      : displayStatus === 'DEGRADED' || displayStatus === 'DISABLED'
                        ? 'danger'
                        : 'warning'
                  }
                  dot
                >
                  {displayStatus}
                </StatusBadge>
              }
            >
              {canManageCredentials ? (
                <ProviderCredentialForm
                  providerKey={definition.key}
                  providerName={definition.name}
                  configured={hasCredential}
                  environmentManaged={environmentManaged}
                  encryptionReady={encryptionReady}
                />
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  Credential management is reserved for the Super Admin Owner.
                </p>
              )}

              {canVerify && hasCredential ? (
                <ProviderVerificationForm
                  providerKey={definition.key}
                  providerName={definition.name}
                />
              ) : !hasCredential ? (
                <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
                  {`Add an encrypted credential above or set ${credentialKey ?? 'API_KEY'} on the server before verifying a model.`}
                </p>
              ) : (
                <p className="mt-4 rounded-xl border border-[var(--omni-border)] bg-[var(--omni-surface-2)] p-3 text-xs text-[var(--omni-text-muted)]">
                  Model verification and pricing updates are reserved for the Super Admin Owner.
                </p>
              )}

              <div className="mt-6 border-t border-[var(--omni-border)] pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--omni-text-muted)]">
                  Registered Models ({provider?.models.length ?? 0})
                </h3>
                {!provider?.models.length ? (
                  <p className="mt-2 text-xs text-[var(--omni-text-muted)]">
                    No models have been tested yet.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--omni-border)]">
                    {provider.models.map((model) => (
                      <li key={model.id} className="py-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <span className="font-medium text-[var(--omni-text)]">{model.displayName}</span>
                            <span className="ml-2 font-mono text-xs text-[var(--omni-text-muted)]">
                              {model.providerModelId}
                            </span>
                          </span>
                          <StatusBadge
                            tone={model.status === 'OPERATIONAL' ? 'success' : 'neutral'}
                            dot
                          >
                            {model.status}
                          </StatusBadge>
                        </div>
                        {canVerify && (
                          <ModelPricingForm
                            modelId={model.id}
                            displayName={model.displayName}
                            inputPrice={model.inputPricePerMTok?.toString() ?? null}
                            outputPrice={model.outputPricePerMTok?.toString() ?? null}
                            currency={provider.costCurrency}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </AdminPanelCard>
          )
        })}
      </div>
    </div>
  )
}
