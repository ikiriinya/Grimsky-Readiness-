import React, { useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Shield,
  Zap,
  Building,
  ArrowUpRight,
  Lock,
  Download,
  Clock,
  Sparkles,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { Organization, MembershipRole } from '../types/schema';

import { useAuthSession } from '../context/AuthSessionContext';

interface BillingViewProps {
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
  onPlanUpdated: (newPlan: string) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  onAttemptRestrictedAction,
  onPlanUpdated,
}) => {
  const { currentOrg, perspective, backendRole, fetchApi } = useAuthSession();
  const [selectedCycle, setSelectedCycle] = useState<'ANNUAL' | 'MONTHLY'>('ANNUAL');
  const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const plans = [
    {
      id: 'STARTER',
      name: 'Starter Readiness',
      priceAnnual: '$590',
      priceMonthly: '$69',
      description: 'Ideal for early-stage startups preparing for their first SOC 2 Type I or HIPAA audit.',
      features: [
        'Single framework scope (SOC 2 or HIPAA)',
        'Up to 10 automated telemetry checks',
        'Hierarchical S3 Evidence Locker (10 GB)',
        '3 Team Member seats',
        '1 Active Auditor Share Token',
      ],
      badge: 'Seed & Early Stage',
    },
    {
      id: 'GROWTH_TIER',
      name: 'Growth Multi-Framework',
      priceAnnual: '$1,490',
      priceMonthly: '$169',
      description: 'Complete cross-mapping for high-growth tech companies scaling to SOC 2 Type II, ISO 27001, and GDPR.',
      features: [
        'Up to 3 Active Frameworks in scope',
        'Continuous AWS & GitHub Telemetry Daemons',
        'Hierarchical S3 Evidence Locker (50 GB)',
        '15 Team Member seats with RBAC roles',
        'Unlimited Auditor Share Tokens with Watermarking',
        'Automated Risk Heatmap & Vendor Registry',
      ],
      badge: 'Most Popular',
      highlight: true,
    },
    {
      id: 'ENTERPRISE_ANNUAL',
      name: 'Enterprise Audit-Ready',
      priceAnnual: '$3,890',
      priceMonthly: '$420',
      description: 'Unified compliance operations across 40+ global & regional frameworks including KDPA, DORA, and PCI DSS.',
      features: [
        'All 40+ Frameworks included (SOC 2, ISO 27001, GDPR, KDPA, etc.)',
        'Automated background workers with real-time log sync',
        'Unlimited S3 Vault storage quota with SHA-256 manifest',
        'Unlimited seats & custom Supabase RLS security policies',
        'Dedicated audit concierge support from Caroline Ikiriinya',
        'Custom domain & white-label auditor gateway',
      ],
      badge: 'Enterprise Standard',
    },
  ];

  const invoices = [
    { id: 'INV-2025-001', date: '2025-01-01', amount: '$3,890.00', status: 'PAID', plan: 'Enterprise Annual', cycle: '2025-2026' },
    { id: 'INV-2024-001', date: '2024-01-01', amount: '$3,890.00', status: 'PAID', plan: 'Enterprise Annual', cycle: '2024-2025' },
  ];

  const handleUpgradeClick = async (planId: string) => {
    if (backendRole !== 'OWNER') {
      onAttemptRestrictedAction(
        `Upgrade Subscription Plan to ${planId}`,
        'OWNER',
        'CREATE POLICY "org_update_owner_only" ON public.organizations FOR UPDATE USING (has_org_role(id, ARRAY[\'OWNER\']))'
      );
      return;
    }

    setUpgradingPlan(planId);
    try {
      const response = await fetchApi('/api/v1/billing/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          organizationId: currentOrg.id,
          plan: planId,
          billingCycle: selectedCycle,
        }),
      });

      const result = await response.json();
      if (result.success) {
        onPlanUpdated(planId);
        setSuccessMessage(`Organization plan successfully updated to ${planId}!`);
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        alert(`Upgrade failed: ${result.message || result.error}`);
      }
    } catch (e: any) {
      alert(`API call error: ${e.message}`);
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
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                Tenant Plan & Billing Operations
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Current Plan: <code className="text-slate-800 font-bold">{currentOrg.plan}</code>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Subscription Tiers & Multi-Tenant Entitlements
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Manage framework scope allocations, S3 storage quotas, and auditor seat licenses. 
              As required by SOC 2 compliance boundaries, only <strong className="text-slate-800">OWNER</strong> accounts have billing mutation privileges.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setSelectedCycle('ANNUAL')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                selectedCycle === 'ANNUAL'
                  ? 'bg-white text-[#00205b] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Annual Billing <span className="text-[10px] text-emerald-600 font-bold ml-1">(Save 20%)</span>
            </button>
            <button
              onClick={() => setSelectedCycle('MONTHLY')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                selectedCycle === 'MONTHLY'
                  ? 'bg-white text-[#00205b] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly Billing
            </button>
          </div>
        </div>

        {/* RBAC Security Guard Notice */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>RBAC Isolation:</strong> Editors and Viewers cannot alter billing plans or invoices. Mutations are rejected at both Express Zod middleware and PostgreSQL Row-Level Security.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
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

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((p) => {
          const isCurrent = currentOrg.plan === p.id;
          const isUpgrading = upgradingPlan === p.id;

          return (
            <div
              key={p.id}
              className={`bg-white rounded-xl border p-6 flex flex-col justify-between transition-all relative ${
                p.highlight
                  ? 'border-blue-600 shadow-md ring-1 ring-blue-600/30'
                  : 'border-slate-200 shadow-xs'
              }`}
            >
              {p.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#00205b] text-white text-[10px] font-mono uppercase tracking-wider font-bold px-3 py-0.5 rounded-full shadow-xs">
                  {p.badge}
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-500 uppercase">
                    {p.name}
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
                      {selectedCycle === 'ANNUAL' ? p.priceAnnual : p.priceMonthly}
                    </span>
                    <span className="text-xs text-slate-500">
                      /{selectedCycle === 'ANNUAL' ? 'year' : 'month'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    {p.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                    Included Capabilities:
                  </span>
                  {p.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-slate-100">
                <button
                  onClick={() => handleUpgradeClick(p.id)}
                  disabled={isCurrent || isUpgrading}
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                    isCurrent
                      ? 'bg-slate-100 text-slate-400 cursor-default'
                      : p.highlight
                      ? 'bg-[#00205b] hover:bg-[#001740] text-white shadow-xs'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {isUpgrading
                    ? 'Updating Plan...'
                    : isCurrent
                    ? 'Active Plan'
                    : `Switch to ${p.name}`}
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
            Billing Invoices & Audit Receipts
          </h2>
          <span className="text-[11px] text-slate-500 font-mono">
            Table: billing_invoices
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
                    {inv.amount}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => alert(`Simulated PDF download for invoice ${inv.id}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF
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
