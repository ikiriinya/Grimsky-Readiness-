// ==============================================================================
// MODULE THREE: GRIMSKY GOVERN — Institutional Governance, Policies & Workforce
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 11: Governance committees, RACI accountability, policy approval
// cross-module workflow (Workflow 1), workforce training, and 8-domain
// Institutional Maturity assessment (Levels 0-4) wired live to Dimension 5.
// ==============================================================================

import React, { useState } from 'react';
import {
  Landmark,
  CheckCircle2,
  FileText,
  Users,
  ArrowUpRight,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { GovernanceMaturityLevel, PrimaryNavSection } from '../../types/gre';

interface GrimskyGovernModuleProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
}

const MATURITY_LABELS: Record<GovernanceMaturityLevel, string> = {
  0: 'Level 0: Absent',
  1: 'Level 1: Reactive',
  2: 'Level 2: Developing',
  3: 'Level 3: Institutionalized',
  4: 'Level 4: Sustainable & adaptive',
};

export const GrimskyGovernModule: React.FC<GrimskyGovernModuleProps> = ({
  subView,
  onChangeSubView,
  onNavigateModule,
}) => {
  const {
    evaluation,
    policies,
    committees,
    trainingRequirements,
    governanceDomains,
    approvePolicyWorkflow,
    updateGovernanceDomainLevel,
  } = useGramAssessment();
  const { session } = useAuthSession();
  const [notice, setNotice] = useState<string | null>(null);

  const policiesNeedingReview = policies.filter((p) => p.status !== 'APPROVED');
  const avgTrainingRate = Math.round(
    trainingRequirements.reduce((sum, t) => sum + t.completionRate, 0) /
      (trainingRequirements.length || 1)
  );
  const avgDomainMaturity = (
    governanceDomains.reduce((sum, d) => sum + d.level, 0) / (governanceDomains.length || 1)
  ).toFixed(1);

  const handleApprovePolicy = (policyId: string, code: string) => {
    approvePolicyWorkflow(policyId, session.user.fullName);
    setNotice(
      `Policy ${code} approved. Linked controls & obligations flagged for reassessment and supporting evidence requested (does not artificially inflate readiness scores until verified).`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  const handleDomainLevelChange = (
    domainId: string,
    domainName: string,
    level: GovernanceMaturityLevel,
    ownerName: string,
    evidenceSummary: string
  ) => {
    updateGovernanceDomainLevel(domainId, level, ownerName, evidenceSummary);
    setNotice(
      `Institutional maturity domain "${domainName}" updated to ${MATURITY_LABELS[level]}. Dimension 5 recalculated in the central Readiness Engine.`
    );
    setTimeout(() => setNotice(null), 5000);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Module 3 · Grimsky Govern</span>
            <span aria-hidden="true">·</span>
            <span>Primary Engine Contribution: Institutional Capacity & Governance Sustainability (10%)</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Institutional Governance, Policies & Workforce Compliance
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onChangeSubView('policies')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Policies ({policies.length})
          </button>
          <button
            onClick={() => onChangeSubView('maturity')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg whitespace-nowrap"
          >
            8-Domain Maturity Assessment
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="text-emerald-700 font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW: GOVERNANCE OVERVIEW */}
      {subView === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Policies Requiring Review</div>
              <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {policiesNeedingReview.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Out of {policies.length} governed policies</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Workforce Training Rate</div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {avgTrainingRate}%
              </div>
              <div className="text-xs text-slate-500 mt-1">Across {trainingRequirements.length} mandatory programs</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">8-Domain Average Maturity</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {avgDomainMaturity} / 4.0
              </div>
              <div className="text-xs text-slate-500 mt-1">Sustained institutional capacity</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">D5 Institutional Maturity Score</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {evaluation.dimensions.INSTITUTIONAL_MATURITY.score ?? 'N/A'}%
              </div>
              <div className="text-xs text-slate-500 mt-1">Live Readiness Engine output</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Distinguishing Temporary Compliance from Embedded Governance
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              Grimsky Govern evaluates whether policies, committees, training, and accountability structures would continue operating effectively despite changes in leadership, personnel, budget cycles, or new regulatory obligations. Policy approvals trigger reassessment workflows rather than automatically inflating readiness scores.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={() => onChangeSubView('maturity')}
                className="text-xs font-semibold text-[#00205b] hover:underline inline-flex items-center gap-1"
              >
                Evaluate 8 Institutional Maturity Domains <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeSubView('policies')}
                className="text-xs font-semibold text-[#00205b] hover:underline inline-flex items-center gap-1"
              >
                Manage Policy Approval Workflows <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: GOVERNANCE STRUCTURE, ACCOUNTABILITY & OVERSIGHT */}
      {(subView === 'structure' || subView === 'accountability' || subView === 'oversight') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Governance Committees, Accountability & Management Oversight
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Formal charters, meeting cadence, executive chairs, and open oversight action tracking.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {committees.map((c) => (
              <div key={c.id} className="p-5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[#00205b] font-semibold">{c.cadence}</span>
                  <span className="text-emerald-700 font-semibold">
                    {c.charterApproved ? 'Charter Approved' : 'Draft Charter'}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{c.name}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{c.mandate}</p>
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  <div>Chair: <strong className="text-slate-800">{c.chair}</strong></div>
                  <div className="font-mono">Last: {c.lastMeetingDate} · Next: {c.nextMeetingDate}</div>
                  <div>Open Oversight Actions: <strong className="text-slate-900">{c.openActionsCount}</strong></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: POLICIES & PROCEDURES (LIVE CROSS-MODULE WORKFLOW 1) */}
      {subView === 'policies' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Policy Library, Version Control & Approval Workflows
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Approving a policy updates version history, identifies linked controls and obligations, creates an engine reassessment observation, and requests supporting evidence without artificially increasing scores.
            </p>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {policies.map((pol) => (
              <div key={pol.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <FileText className="w-3.5 h-3.5 text-[#00205b]" />
                    <span className="font-mono font-bold text-[#00205b]">{pol.code}</span>
                    <span className="font-bold text-slate-900 text-sm">{pol.title}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-slate-600">{pol.version}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={`font-semibold ${
                        pol.status === 'APPROVED'
                          ? 'text-emerald-700'
                          : pol.status === 'REVIEW_OVERDUE'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {pol.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Owner: {pol.ownerName} · Approver: {pol.approverName} · Next Review: <span className="font-mono">{pol.nextReviewDate}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Linked Controls: <span className="font-mono text-slate-700">{pol.linkedControlCodes.join(', ')}</span> · Obligations:{' '}
                    <span className="font-mono text-slate-700">{pol.linkedObligations.join(', ')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-xs">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-slate-500 font-sans">Acknowledged</div>
                    <div className="font-bold text-slate-900">
                      {pol.acknowledgmentRate}% ({pol.acknowledgedEmployees}/{pol.totalTargetEmployees})
                    </div>
                  </div>
                  {pol.status !== 'APPROVED' && (
                    <button
                      onClick={() => handleApprovePolicy(pol.id, pol.code)}
                      className="px-3.5 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg font-semibold whitespace-nowrap"
                    >
                      Approve Policy
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: WORKFORCE COMPLIANCE & TRAINING */}
      {(subView === 'workforce' || subView === 'training') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#00205b]" />
            <h2 className="text-base font-bold text-slate-900">
              Workforce Compliance & Mandatory Training Tracking
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {trainingRequirements.map((tr) => (
              <div key={tr.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold text-sm text-slate-900">{tr.title}</div>
                  <div className="text-xs text-slate-500">
                    Audience: {tr.audience} · Cadence: {tr.frequency} · Controls:{' '}
                    <span className="font-mono text-slate-700">{tr.linkedControlCodes.join(', ')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0 text-xs font-mono tabular-nums">
                  <div>
                    <span className="font-bold text-[#00205b]">{tr.completionRate}%</span>{' '}
                    <span className="text-slate-500">({tr.completedCount}/{tr.assignedCount})</span>
                  </div>
                  <span className={tr.overdueCount > 10 ? 'text-rose-700 font-semibold' : 'text-amber-700'}>
                    {tr.overdueCount} overdue
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: 8-DOMAIN INSTITUTIONAL MATURITY ASSESSMENT (LIVE LINKED TO D5 / TEST C) */}
      {subView === 'maturity' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Institutional Maturity Assessment (8 Governance Domains)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Scores each domain from Level 0 (Absent) to Level 4 (Sustainable & adaptive) and automatically reassesses Dimension 5 in the central Readiness Engine.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-xs text-slate-500 font-sans">Live D5 Dimension Score</div>
              <div className="text-lg font-bold text-[#00205b]">
                {evaluation.dimensions.INSTITUTIONAL_MATURITY.score ?? 'N/A'}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {governanceDomains.map((dom) => (
              <div key={dom.id} className="p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      Domain 0{dom.domainNumber} · Owner: {dom.ownerName}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">{dom.name}</h3>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#00205b] whitespace-nowrap">
                    L{dom.level} / 4
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{dom.description}</p>
                <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <strong className="text-slate-900">Continuity Test:</strong> {dom.continuityQuestion}
                </p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    {MATURITY_LABELS[dom.level]}
                  </span>
                  <div className="flex items-center gap-1">
                    {([0, 1, 2, 3, 4] as GovernanceMaturityLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() =>
                          handleDomainLevelChange(
                            dom.id,
                            dom.name,
                            lvl,
                            dom.ownerName,
                            dom.evidenceSummary
                          )
                        }
                        className={`w-7 h-7 rounded-md font-mono text-xs font-bold border transition-colors ${
                          dom.level === lvl
                            ? 'bg-[#00205b] text-white border-[#00205b]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                        title={MATURITY_LABELS[lvl]}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: GOVERNANCE IMPROVEMENT & REPORTS */}
      {(subView === 'improvement' || subView === 'reports') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {subView === 'improvement' ? 'Governance Improvement Plan' : 'Governance & Institutional Maturity Reports'}
          </h2>
          <p className="text-xs text-slate-600">
            Governance improvement initiatives are synchronized with the Unified Action Center and incorporated into Section 9 of the 16-section GRAM Executive Report.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => onNavigateModule('ACTION_CENTER', 'overview')}
              className="px-4 py-2 bg-[#00205b] text-white rounded-lg text-xs font-semibold"
            >
              Open Unified Action Center
            </button>
            <button
              onClick={() => onNavigateModule('REPORTS', 'overview')}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold"
            >
              Export Governance & Readiness Reports
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
