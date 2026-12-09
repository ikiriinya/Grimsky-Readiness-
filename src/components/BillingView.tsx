import React, { useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  ArrowUpRight,
  Lock,
  Download,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { useAuthSession } from '../context/AuthSessionContext';
import { COMMERCIAL_PLAN_CATALOG } from '../config/commercialConfig';
import { formatCurrencyAmount, SUPPORTED_CURRENCIES } from '../config/internationalConfig';

interface BillingViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
  onPlanUpdated: (newPlan: string) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  onAttemptRestrictedAction,
  onPlanUpdated,
}) => {
  const { currentOrg, perspective, backendRole, authOrgContext, fetchApi } = useAuthSession();
  const [selectedCycle, setSelectedCycle] = useState<'ANNUAL' | 'MONTHLY'>('ANNUAL');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const isGlobalCommercialAdmin =
    Boolean(authOrgContext?.isPlatformAdmin) ||
    Boolean(authOrgContext?.authorizedPermissions?.includes('platform.commercial.manage'));

  const invoices = [
    { id: 'INV-2025-001', date: '2025-01-01', amountMinor: 389000, status: 'PAID', plan: 'Enterprise Audit-Ready', cycle: '2025-2026' },
    { id: 'INV-2024-001', date: '2024-01-01', amountMinor: 389000, status: 'PAID', plan: 'Enterprise Audit-Ready', cycle: '2024-2025' },
  ];

  const handleUpgradeClick = async (planCode: string) => {
    setErrorMessage(null);
    setNoticeMessage(null);

    if (backendRole !== 'OWNER' && !isGlobalCommercialAdmin) {
      onAttemptRestrictedAction(
        `Modify Subscription Plan to ${planCode}`,
        'OWNER',
        'Migration 001 Commercial Boundary: commercial plan & quota fields are protected by Grimsky Global Administration triggers.'
      );
      return;
    }

    setUpgradingPlan(planCode);
    try {
      const response = await fetchApi('/api/v1/billing/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          plan: planCode,
          billingCycle: selectedCycle,
        }),
      });

      const result = await response.json();
      if (result.success) {
        onPlanUpdated(planCode);
        setSuccessMessage(
          `Commercial entitlement record updated to ${planCode} (${selectedCycle}). Readiness Engine scoring remains independent of subscription tier.`
        );
        setTimeout(() => setSuccessMessage(null), 5000);
      } else {
        setErrorMessage(result.message || result.error || 'Subscription plan update was rejected by commercial authorization policy.');
      }
    } catch (e: any) {
      setErrorMessage(`Unable to reach billing service: ${e.message}`);
    } finally {
      setUpgradingPlan(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                Commercial Subscriptions & Module Entitlements
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Current Plan: <code className="text-slate-800 font-bold">{currentOrg.plan}</code>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Subscription Tiers & Multi-Tenant Entitlements
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Plans and module entitlements are sourced from Grimsky&apos;s centralized commercial configuration and remain decoupled from Readiness Engine methodology scoring.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCurrency}
              onChange={(e) => setSelectedCurrency(e.target.value)}
              aria-label="Display Currency"
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-800 font-mono font-semibold"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                onClick={() => setSelectedCycle('ANNUAL')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  selectedCycle === 'ANNUAL'
                    ? 'bg-white text-[#00205b] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual <span className="text-[10px] text-emerald-700 font-bold ml-1">(Save ~20%)</span>
              </button>
              <button
                onClick={() => setSelectedCycle('MONTHLY')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  selectedCycle === 'MONTHLY'
                    ? 'bg-white text-[#00205b] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>
        </div>

        {/* Commercial Governance & Retention Guard Notice */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Commercial Boundary & Data Preservation:</strong> Live plan, quota, and billing mutations are governed by <strong>Grimsky Global Administration</strong> (Migration 001 triggers block client self-escalation). Subscription cancellation or suspension never auto-deletes organizational audit records; data remains preserved under contractual retention policy.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500 shrink-0">
            Active Role: <code className="text-slate-800 font-bold">{perspective}</code> ({backendRole})
          </span>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {successMessage}
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          {errorMessage}
        </div>
      )}

      {noticeMessage && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-[#00205b] text-xs font-medium flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00205b] shrink-0" />
          {noticeMessage}
        </div>
      )}

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {COMMERCIAL_PLAN_CATALOG.map((p) => {
          const isCurrent = currentOrg.plan === p.code;
          const isUpgrading = upgradingPlan === p.code;
          const displayAmount =
            selectedCycle === 'ANNUAL'
              ? formatCurrencyAmount(p.annualAmountMinor, selectedCurrency)
              : formatCurrencyAmount(p.monthlyAmountMinor, selectedCurrency);

          return (
            <div
              key={p.code}
              className={`bg-white rounded-xl border p-6 flex flex-col justify-between transition-all relative ${
                p.recommended
                  ? 'border-blue-600 shadow-md ring-1 ring-blue-600/30'
                  : 'border-slate-200 shadow-xs'
              }`}
            >
              {p.recommended && p.badge && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#00205b] text-white text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-0.5 rounded-full shadow-xs">
                  {p.badge}
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-600 uppercase">
                    {p.displayName}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                      CURRENT PLAN
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-slate-900 font-sans">
                      {displayAmount}
                    </span>
                    <span className="text-xs text-slate-500">
                      /{selectedCycle === 'ANNUAL' ? 'year' : 'month'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {p.tierSummary}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-[11px] font-mono text-slate-700 grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Modules</span>
                    <strong>{p.includedModules.join(', ')}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Quotas</span>
                    <strong>
                      {p.limits.maxFrameworks === null ? 'Unlimited fw' : `${p.limits.maxFrameworks} fw`} ·{' '}
                      {p.limits.maxSeats === null ? 'Unlimited seats' : `${p.limits.maxSeats} seats`}
                    </strong>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                    Included Capabilities:
                  </span>
                  {p.capabilitiesSummary.map((feat: string, idx: number) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-slate-100">
                <button
                  onClick={() => handleUpgradeClick(p.code)}
                  disabled={isCurrent || isUpgrading}
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                    isCurrent
                      ? 'bg-slate-100 text-slate-400 cursor-default'
                      : p.recommended
                      ? 'bg-[#00205b] hover:bg-[#001740] text-white shadow-xs'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {isUpgrading
                    ? 'Updating Entitlements...'
                    : isCurrent
                    ? 'Active Plan'
                    : `Request Switch to ${p.displayName}`}
                  {!isCurrent && <ArrowUpRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Invoices History Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 px-6 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-700" />
            Billing Invoices & Payment Provider Adapter Receipts
          </h2>
          <span className="text-[11px] text-slate-500 font-mono">
            Provider Adapter: Pluggable (Stripe / Manual Invoice)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Invoice ID</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Plan Tier</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                    {inv.id}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{inv.cycle}</td>
                  <td className="py-3 px-4 text-slate-800 font-medium">{inv.plan}</td>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                    {formatCurrencyAmount(inv.amountMinor, selectedCurrency)}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() =>
                        setNoticeMessage(
                          `Invoice ${inv.id} receipt download is queued behind the live payment provider adapter once commercial billing migrations are deployed.`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                    >
                      <Download className="w-3.5 h-3.5" /> Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
