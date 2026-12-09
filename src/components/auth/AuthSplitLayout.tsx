// ==============================================================================
// GRIMSKY READINESS — Responsive Split-Screen Enterprise Authentication Shell
// Founder & Lead Architect: Caroline Ikiriinya
//
// Preserves Grimsky's existing navy-blue (#00205b) and white corporate branding,
// IBM Plex typography, and introduces the five integrated product modules.
// ==============================================================================

import React from 'react';
import { ShieldCheck } from 'lucide-react';

const PRODUCT_MODULES = [
  {
    name: 'Grimsky Assess',
    summary: 'Cross-framework readiness diagnostics, regulatory obligations, and control scoring.',
  },
  {
    name: 'Grimsky Risk',
    summary: 'Enterprise risk register, residual exposure tracking, and third-party vendor oversight.',
  },
  {
    name: 'Grimsky Govern',
    summary: 'Policies, governance committees, workforce training, and institutional maturity.',
  },
  {
    name: 'Grimsky Assurance',
    summary: 'Verified evidence vault, control testing, continuous monitoring, and scoped auditor portal.',
  },
  {
    name: 'Grimsky Trust',
    summary: 'Provenance-tiered disclosures, certifications, and NDA-gated stakeholder due diligence.',
  },
];

interface AuthSplitLayoutProps {
  children: React.ReactNode;
  subtitle?: string;
}

export const AuthSplitLayout: React.FC<AuthSplitLayoutProps> = ({ children, subtitle }) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row font-sans text-slate-900">
      {/* Left Brand & Platform Positioning Panel */}
      <aside className="lg:w-[48%] xl:w-[46%] bg-[#00205b] text-white flex flex-col justify-between p-8 sm:p-10 lg:p-14 shrink-0">
        <div className="space-y-10">
          {/* Brand Lockup */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-lg font-bold tracking-tight text-white">
                Grimsky<span className="text-blue-300 font-normal">Readiness</span>
              </div>
              <div className="text-xs text-blue-200/80">
                Enterprise Compliance & Audit-Readiness Platform
              </div>
            </div>
          </div>

          {/* Corporate Positioning */}
          <div className="space-y-4 max-w-lg">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug text-white text-balance">
              One central readiness engine across five integrated governance modules.
            </h1>
            <p className="text-sm text-blue-100/85 leading-relaxed">
              {subtitle ||
                'Grimsky Readiness unifies control implementation, evidence assurance, risk management, institutional governance, and stakeholder trust under a single organization-isolated security boundary.'}
            </p>
          </div>

          {/* Concise Five Product Modules Introduction */}
          <div className="border-t border-blue-800/70 pt-6 space-y-4 max-w-lg">
            <div className="text-xs font-medium text-blue-200/80">
              Integrated Product Suite
            </div>
            <dl className="space-y-3.5">
              {PRODUCT_MODULES.map((mod, idx) => (
                <div key={mod.name} className="grid grid-cols-[24px_1fr] gap-2 items-baseline">
                  <dt className="font-mono text-xs text-blue-300/80 tabular-nums">
                    0{idx + 1}.
                  </dt>
                  <dd className="text-xs leading-relaxed">
                    <span className="font-semibold text-white">{mod.name}</span>
                    <span className="text-blue-300/70 mx-1.5" aria-hidden="true">·</span>
                    <span className="text-blue-100/80">{mod.summary}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Quiet Attribution Footer */}
        <div className="mt-10 pt-6 border-t border-blue-900/80 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-200/75">
          <span>Grimsky Readiness · Invitation-Controlled Enterprise Access</span>
          <span>Founded by Caroline Ikiriinya</span>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex-1 flex flex-col justify-center items-center px-6 py-10 sm:px-10 lg:px-14 bg-white">
        <div className="w-full max-w-[440px]">{children}</div>
      </main>
    </div>
  );
};
