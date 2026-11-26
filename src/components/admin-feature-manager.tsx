'use client'

import { useState, useEffect } from 'react'

export default function AdminFeatureManager() {
  const [activeTab, setActiveTab] = useState('models')
  const [loading, setLoading] = useState(false)
  const [analyticsData, setAnalyticsData] = useState<any>(null)
  const [securityData, setSecurityData] = useState<any>(null)
  const [couponData, setCouponData] = useState<any>(null)

  useEffect(() => {
    if (activeTab === 'analytics') fetchAnalytics()
    if (activeTab === 'security') fetchSecurity()
    if (activeTab === 'billing') fetchCoupons()
  }, [activeTab])

  async function fetchAnalytics() {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/usage')
      const data = await res.json()
      setAnalyticsData(data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function fetchSecurity() {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/security')
      const data = await res.json()
      setSecurityData(data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function fetchCoupons() {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/coupons')
      const data = await res.json()
      setCouponData(data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function rotateCredential(provider: string) {
    if (!confirm(`Are you sure you want to rotate credentials for ${provider}?`)) return
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        body: JSON.stringify({ action: 'rotate-credential', provider }),
      })
      if (res.ok) fetchSecurity()
    } catch (e) {
      console.error(e)
    }
  }

  function badgeClass(variant: 'default' | 'outline' | 'secondary') {
    switch (variant) {
      case 'default': return 'bg-primary text-white'
      case 'outline': return 'border border-primary text-primary hover:bg-primary/10'
      case 'secondary': return 'text-[var(--text-secondary)]'
      default: return 'bg-primary text-white'
    }
  }

  return (
    <div className="mt-8 bg-[var(--sidebar)] rounded-2xl border border-[var(--border)] p-6">
      <div className="flex items-center justify-between mb-6 border-b border-[var(--border)] pb-4">
        <h2 className="text-xl font-semibold">Platform Operations</h2>
        <p className="text-sm text-[var(--text-secondary)]">Manage models, billing, security, and usage analytics.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl text-[var(--primary)]">🛡️</span>
            <div>
              <h3 className="font-medium">Model Verification</h3>
              <p className="text-sm text-[var(--text-secondary)]">Monitor all provider models status and performance</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl text-[var(--primary)]">💳</span>
            <div>
              <h3 className="font-medium">Billing & Coupons</h3>
              <p className="text-sm text-[var(--text-secondary)]">Manage subscription plans and discounts</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl text-[var(--primary)]">📊</span>
            <div>
              <h3 className="font-medium">Usage Analytics</h3>
              <p className="text-sm text-[var(--text-secondary)]">Usage trends and provider costs</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl text-[var(--primary)]">🔒</span>
            <div>
              <h3 className="font-medium">Security & API Keys</h3>
              <p className="text-sm text-[var(--text-secondary)]">Credential rotation and audit logs</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabbed content */}
      {activeTab === 'models' && (
        <div className="mt-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Model verification is handled in the provider sections below. All registered models are monitored
            for operational status and performance metrics.
          </p>
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
            <h3 className="font-medium mb-3">Provider Model Status</h3>
            {[{ label: 'OpenAI', value: 'openai' }, { label: 'Anthropic', value: 'anthropic' }, { label: 'Google Gemini', value: 'gemini' }, { label: 'xAI', value: 'xai' }].map((item) => (
              <div key={item.value} className="flex items-center gap-2 py-2">
                <span className="text-sm capitalize">{item.label}:</span>
                <span className="px-2 py-1 text-xs rounded bg-[var(--primary)]/10 text-[var(--primary)]">{item.value === 'openai' ? 'Operational' : item.value === 'anthropic' ? 'Verified' : 'Pending'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'billing' && (
        <div className="mt-6">
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            Manage subscription plans and coupon codes here. Use the API routes for coupon operations.
          </p>

          {/* Coupons Table */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4 mb-6">
            <h3 className="font-medium mb-3">Coupons & Discounts</h3>
            {couponData?.coupons?.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-[var(--border)]">
                      <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Code</th>
                      <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Discount</th>
                      <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Expires</th>
                      <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Uses</th>
                      <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {couponData.coupons.map((c: any) => (
                      <tr key={c.id} className="border-b border-[var(--border)]">
                        <td className="p-2 font-mono font-bold text-sm">{c.code}</td>
                        <td className="p-2">{c.discountPercentage ? `${c.discountPercentage}%` : `${c.discountAmount} ${c.currency}`}</td>
                        <td className="p-2">{c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'Never'}</td>
                        <td className="p-2">{c.usedCount} / {c.maxUses || '∞'}</td>
                        <td className="p-2">
                          <span className={`px-2 py-1 text-xs rounded ${badgeClass(c.isActive ? 'default' : 'secondary')}`}>
                            {c.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)] py-8 text-center">No coupons created yet.</p>
            )}
          </div>

          {/* Active Plans */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
            <h3 className="font-medium mb-3">Active Subscription Plans</h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Manage individual user subscriptions through the User Management section.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="mt-6">
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            Usage analytics and provider cost tracking.
          </p>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            {analyticsData && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl text-[var(--primary)]">📈</span>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Total Requests</p>
                    <p className="text-2xl font-bold">{analyticsData.totalCount?.toLocaleString() || 0}</p>
                  </div>
                </div>
              </div>
            )}
            {analyticsData && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl text-[var(--primary)]">💰</span>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Total Spend</p>
                    <p className="text-2xl font-bold text-green-600">{analyticsData.totalSpend || 0} USD</p>
                  </div>
                </div>
              </div>
            )}
            {analyticsData && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl text-[var(--primary)]">🌐</span>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Active Providers</p>
                    <p className="text-2xl font-bold">{analyticsData.providers?.length || 0}</p>
                  </div>
                </div>
              </div>
            )}
            {analyticsData && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                <div className="flex items-center gap-2">
                  <span className="text-2xl text-[var(--primary)]">📅</span>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Period</p>
                    <p className="text-2xl font-bold">{analyticsData.period || '30d'}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Provider Breakdown Table */}
          {analyticsData?.usageRecords?.length > 0 && (
            <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
              <h3 className="font-medium mb-3">Provider Cost Breakdown</h3>
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Provider</th>
                    <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Requests</th>
                    <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Total Cost</th>
                    <th className="text-left text-xs font-medium text-[var(--text-secondary)] p-2">Currency</th>
                  </tr>
                </thead>
                <tbody>
                  {analyticsData.usageRecords.map((record: any) => (
                    <tr key={record.providerKey} className="border-b border-[var(--border)]">
                      <td className="p-2 font-medium capitalize">{record.providerKey}</td>
                      <td className="p-2">{record._count._all?.toLocaleString() || '0'}</td>
                      <td className="p-2 text-right">{record._sum.providerCost || '0.00'}</td>
                      <td className="p-2 capitalize">{record.providerCostCurrency || 'USD'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {analyticsData?.usageRecords?.length === 0 && (
            <p className="text-sm text-[var(--text-secondary)] mt-4">No usage records found for the selected period.</p>
          )}
        </div>
      )}

      {activeTab === 'security' && (
        <div className="mt-6">
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            Security audit and API key management.
          </p>

          {/* Provider Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
            {securityData?.providers?.map((p: any) => (
              <div key={p.key} className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-2xl">{p.key.charAt(0).toUpperCase() + p.key.slice(1)}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">Status: <span className="text-[var(--primary)] font-medium">{p.status}</span></p>
                <p className="text-xs text-[var(--text-secondary)]">Last Verified: {p.lastVerifiedAt ? new Date(p.lastVerifiedAt).toLocaleString() : 'Never'}</p>
                <button
                  className="mt-2 w-full rounded-lg border border-[var(--primary)] bg-[var(--primary)] text-white text-sm px-4 py-2 hover:bg-[var(--primary)/90] transition-colors"
                  onClick={() => rotateCredential(p.key)}
                >
                  Rotate Credential
                </button>
              </div>
            ))}
          </div>

          {/* Security Alerts */}
          {securityData?.unknownCostCount > 0 && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 mb-6">
              <div className="flex items-center gap-2 text-red-500">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <h4 className="font-medium">Security Alert</h4>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {securityData.unknownCostCount} usage records found with no cost value in the last 30 days.
                This may indicate a model misconfiguration.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}