// ==============================================================================
// GRIMSKY ADVISOR CONSOLE — Internal Professional Services Infrastructure
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 22 & 29: Cross-module advisory oversight (NOT one of the 5 client
// product modules). Includes Client Portfolio with assignment RBAC, Assessment
// Validation (AdvisorWorkspaceView), Methodology Library (CalibrationWorkbenchView),
// and live Automated Acceptance Test Runner (Tests A–J).
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Lock,
  CheckCircle2,
  XCircle,
  Play,
  ArrowUpRight,
} from 'lucide-react';
import { AdvisorWorkspaceView } from '../gram/AdvisorWorkspaceView';
import { CalibrationWorkbenchView } from '../gram/CalibrationWorkbenchView';
import { ADVISOR_PORTFOLIO_CLIENTS } from '../../data/greModuleSeedData';
import { runGreAcceptanceTests } from '../../engine/greAcceptanceTests';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { PrimaryNavSection } from '../../types/gre';

interface AdvisorConsoleViewProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
}

export const AdvisorConsoleView: React.FC<AdvisorConsoleViewProps> = ({
  subView,
  onChangeSubView,
  onNavigateModule,
  onAttemptRestrictedAction,
}) => {
  const { switchScenario } = useGramAssessment();
  const [testRunNonce, setTestRunNonce] = useState(0);

  const testResults = useMemo(() => {
    void testRunNonce;
    return runGreAcceptanceTests();
  }, [testRunNonce]);

  const passedCount = testResults.filter((r) => r.passed).length;

  return (
    <div className="space-y-6">
      {/* Advisor Console Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Grimsky Advisor Console</span>
            <span aria-hidden="true">·</span>
            <span>Internal Professional Services Layer · Operates Across All Five Modules</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Advisory Oversight, Client Portfolio & Methodology Administration
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg self-start">
          {[
            { id: 'portfolio', label: 'Client Portfolio' },
            { id: 'review-queue', label: 'Assessment Oversight' },
            { id: 'methodology', label: 'Methodology Library' },
            { id: 'acceptance-tests', label: `Engine Tests (${passedCount}/${testResults.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => onChangeSubView(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subView === tab.id
                  ? 'bg-white text-[#00205b] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* VIEW: CLIENT PORTFOLIO MANAGEMENT WITH ASSIGNMENT ISOLATION */}
      {subView === 'portfolio' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Assigned Client Portfolio & Readiness Comparisons
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Advisors can navigate across all five modules strictly for assigned client organizations. Unassigned tenants are access-restricted.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 pr-4">Client Organization</th>
                  <th className="py-2.5 px-3">Engagement Stage</th>
                  <th className="py-2.5 px-3 text-right">GRI Score</th>
                  <th className="py-2.5 px-3 text-right">Completeness / Assurance</th>
                  <th className="py-2.5 px-3 text-right">Failed Gates</th>
                  <th className="py-2.5 px-3">Next Milestone</th>
                  <th className="py-2.5 pl-3 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ADVISOR_PORTFOLIO_CLIENTS.map((client) => (
                  <tr key={client.organizationId} className="hover:bg-slate-50">
                    <td className="py-3.5 pr-4">
                      <div className="font-bold text-slate-900">{client.organizationName}</div>
                      <div className="text-[11px] text-slate-500">
                        {client.industry} · Advisor: {client.assignedAdvisor}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {client.engagementStage.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-bold text-[#00205b] tabular-nums">
                      {client.griScore !== null ? `${client.griScore.toFixed(1)}%` : 'Insufficient'}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {client.completenessPercent}% / {client.assurancePercent}%
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                      <span className={client.failedGatesCount > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                        {client.failedGatesCount}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">
                      <div>{client.nextMilestone}</div>
                      <div className="text-[11px] font-mono text-slate-400">{client.nextMilestoneDate}</div>
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      {client.isAssignedToCurrentAdvisor ? (
                        <button
                          onClick={() => {
                            if (client.organizationId === 'org-acme-001') switchScenario('CRITICAL_FAILURE');
                            else if (client.organizationId === 'org-savanna-002') switchScenario('HIGH_READINESS');
                            else switchScenario('INCOMPLETE_ASSESSMENT');
                            onNavigateModule('OVERVIEW', 'overview');
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#00205b] hover:underline"
                        >
                          Open Tenant <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                          <Lock className="w-3.5 h-3.5" /> Unassigned
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW: ASSESSMENT OVERSIGHT (REUSES AdvisorWorkspaceView) */}
      {subView === 'review-queue' && (
        <AdvisorWorkspaceView onAttemptRestrictedAction={onAttemptRestrictedAction} />
      )}

      {/* VIEW: CENTRAL METHODOLOGY LIBRARY (REUSES CalibrationWorkbenchView) */}
      {subView === 'methodology' && <CalibrationWorkbenchView />}

      {/* VIEW: AUTOMATED ACCEPTANCE VALIDATION SUITE (TESTS A–J) */}
      {subView === 'acceptance-tests' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Central Readiness Engine Acceptance Validation Suite (Tests A–J)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live deterministic verification of all 10 methodological and cross-module acceptance criteria against the authoritative scoring engine.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono text-xs font-bold text-emerald-700">
                {passedCount} / {testResults.length} PASSED
              </span>
              <button
                onClick={() => setTestRunNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold"
              >
                <Play className="w-3.5 h-3.5" />
                Re-Run Suite
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {testResults.map((res) => (
              <div key={res.testId} className="py-3.5 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {res.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-mono font-bold text-[#00205b]">{res.testId}</span>
                    <span className="font-bold text-slate-900 text-sm">{res.name}</span>
                  </div>
                  <p className="text-slate-700 font-medium pl-6">{res.summary}</p>
                  <p className="text-slate-500 pl-6">{res.details}</p>
                </div>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    res.passed ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {res.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
