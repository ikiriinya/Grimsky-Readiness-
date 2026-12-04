// ==============================================================================
// MODULE FOUR: GRIMSKY ASSURANCE — Evidence Verification, Control Testing & Audit
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 12: Reuses EvidenceLockerView, MonitoringView, AuditorPortalView,
// adds Evidence Requests, Verification & Expiration Workflow (Workflow 4 / Test E),
// Control Testing (Design/Implementation/Effectiveness + Workflow 2 / Test A),
// and Findings & Exceptions.
// ==============================================================================

import React, { useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldAlert,
  ArrowUpRight,
  Info,
} from 'lucide-react';
import { EvidenceLockerView } from '../EvidenceLockerView';
import { MonitoringView } from '../MonitoringView';
import { AuditorPortalView } from '../AuditorPortalView';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { Control } from '../../types/schema';
import { PrimaryNavSection } from '../../types/gre';

interface GrimskyAssuranceModuleProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
  controls: Control[];
  preselectedControlCode?: string;
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
}

export const GrimskyAssuranceModule: React.FC<GrimskyAssuranceModuleProps> = ({
  subView,
  onChangeSubView,
  onNavigateModule,
  controls,
  preselectedControlCode,
  onAttemptRestrictedAction,
}) => {
  const {
    activeAssessment,
    evaluation,
    evidenceRequests,
    verifyEvidenceArtifact,
    expireEvidenceWorkflow,
    recordCriticalTestFailureWorkflow,
    updateTestingRecord,
  } = useGramAssessment();
  const { perspective, session } = useAuthSession();
  const [notice, setNotice] = useState<string | null>(null);

  const allEvidenceRows = activeAssessment.indicators.flatMap((ind) =>
    ind.evidenceRefs.map((ev) => ({
      indicator: ind,
      evidence: ev,
    }))
  );
  const unverifiedEvidenceCount = allEvidenceRows.filter(
    (r) => r.evidence.classification !== 'VERIFIED'
  ).length;
  const testingIndicators = activeAssessment.indicators.filter(
    (i) => i.dimensionId === 'OPERATIONAL_EFFECTIVENESS' || Boolean(i.testingRecord)
  );
  const failedTestsCount = testingIndicators.filter(
    (i) =>
      i.testingRecord?.classification === 'INEFFECTIVE' ||
      i.testingRecord?.classification === 'MATERIAL_DEFICIENCIES'
  ).length;

  const handleVerifyEvidence = (indicatorId: string, evidenceId: string, filename: string) => {
    const authority = perspective === 'AUDITOR' ? 'INDEPENDENT_AUDITOR' : 'GRIMSKY_ADVISOR';
    verifyEvidenceArtifact({
      indicatorId,
      evidenceId,
      classification: 'VERIFIED',
      authority,
      reviewerName: session.user.fullName,
      reviewNotes: `Verified in Grimsky Assurance via ${authority.replace(/_/g, ' ')}.`,
    });
    setNotice(
      `Evidence "${filename}" marked VERIFIED (${authority.replace(/_/g, ' ')}). Evidence Assurance and Assessment Assurance recalculated.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  const handleExpireEvidence = (indicatorId: string, evidenceId: string, filename: string) => {
    expireEvidenceWorkflow({
      indicatorId,
      evidenceId,
      actorName: session.user.fullName,
    });
    setNotice(
      `Evidence "${filename}" expired. Status updated to EXPIRED, Evidence Assurance downgraded, mandatory gate reevaluated, and renewal request issued.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  const handleTriggerCriticalFailure = (indicatorId: string, ctrlCode: string) => {
    recordCriticalTestFailureWorkflow({
      indicatorId,
      reviewerName: session.user.fullName,
      findingSummary: `Operational effectiveness sample test failed for ${ctrlCode}: unapproved production exception detected during observation window.`,
    });
    setNotice(
      `Critical control test failure recorded for ${ctrlCode}. Linked risk elevated, mandatory readiness gate set to FAILED, and unified remediation action generated.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Module 4 · Grimsky Assurance</span>
            <span aria-hidden="true">·</span>
            <span>Primary Engine Contributions: Evidence Assurance (20%) & Operational Effectiveness (20%)</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Evidence Verification, Control Testing & Audit Preparation
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onChangeSubView('verification')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Evidence Verification ({unverifiedEvidenceCount} pending)
          </button>
          <button
            onClick={() => onChangeSubView('testing')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg whitespace-nowrap"
          >
            Control Testing ({testingIndicators.length})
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

      {/* VIEW: ASSURANCE OVERVIEW */}
      {subView === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Evidence Awaiting Verification</div>
              <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {unverifiedEvidenceCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">Out of {allEvidenceRows.length} linked artifacts</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Failed / Deficient Control Tests</div>
              <div className="text-2xl font-bold text-rose-700 font-mono tabular-nums mt-2">
                {failedTestsCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">Directly impacts D3 & readiness gates</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Open Evidence Requests</div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {evidenceRequests.filter((r) => r.status !== 'FULFILLED').length}
              </div>
              <div className="text-xs text-slate-500 mt-1">Including expired renewals</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">D2 & D3 Live Scores</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {evaluation.dimensions.EVIDENCE_ASSURANCE.score ?? 'N/A'}% /{' '}
                {evaluation.dimensions.OPERATIONAL_EFFECTIVENESS.score ?? 'N/A'}%
              </div>
              <div className="text-xs text-slate-500 mt-1">Evidence Assurance / Operational Effectiveness</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: 'Evidence Repository (S3 Vault)',
                desc: 'Hierarchical multi-tenant evidence storage. Uploading documents never automatically verifies controls.',
                action: 'Open Evidence Vault',
                view: 'evidence',
              },
              {
                title: 'Operational Control Testing',
                desc: 'Distinguishes design, implementation, and operating effectiveness over observation windows.',
                action: 'Run Control Testing',
                view: 'testing',
              },
              {
                title: 'Independent Auditor Portal',
                desc: 'Time-limited, read-only auditor collaboration tokens with watermarked evidence downloads.',
                action: 'Open Auditor Portal',
                view: 'auditor',
              },
            ].map((card) => (
              <div key={card.view} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{card.desc}</p>
                </div>
                <button
                  onClick={() => onChangeSubView(card.view)}
                  className="text-xs font-semibold text-[#00205b] hover:underline inline-flex items-center gap-1 self-start"
                >
                  {card.action} <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: EVIDENCE REPOSITORY (REUSES EvidenceLockerView) */}
      {subView === 'evidence' && (
        <EvidenceLockerView
          controls={controls}
          onAttemptRestrictedAction={onAttemptRestrictedAction}
          preselectedControlCode={preselectedControlCode}
        />
      )}

      {/* VIEW: EVIDENCE REQUESTS */}
      {subView === 'requests' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Evidence Collection & Renewal Requests
          </h2>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {evidenceRequests.map((req) => (
              <div key={req.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#00205b]">{req.controlCode}</span>
                    <span className="font-semibold text-slate-900 text-sm">{req.title}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={req.status === 'OVERDUE' ? 'text-rose-700 font-bold' : 'text-amber-700 font-semibold'}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-slate-600">{req.reason}</p>
                  <div className="text-slate-500">
                    Requested by {req.requestedBy} · Assigned to {req.assignedTo} · Due <span className="font-mono">{req.dueDate}</span>
                  </div>
                </div>
                <button
                  onClick={() => onChangeSubView('evidence')}
                  className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg font-semibold text-slate-700 whitespace-nowrap"
                >
                  Upload Artifact
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: EVIDENCE VERIFICATION & EXPIRATION WORKFLOW (WORKFLOW 4 / TEST B & E) */}
      {subView === 'verification' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Evidence Verification & Expiration Governance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify submitted artifacts as Grimsky Advisor or Independent Auditor, or simulate mandatory evidence expiration to observe immediate Readiness Engine recalculation.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {allEvidenceRows.map(({ indicator, evidence }) => (
              <div key={evidence.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#00205b]">
                      {indicator.controlCode || indicator.code}
                    </span>
                    <span className="font-semibold text-slate-900">{evidence.filename}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={`font-semibold ${
                        evidence.classification === 'VERIFIED'
                          ? 'text-emerald-700'
                          : evidence.classification === 'EXPIRED' || evidence.classification === 'REJECTED'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {evidence.classification}
                    </span>
                  </div>
                  <div className="text-slate-500 font-mono text-[11px]">
                    Authority: {evidence.verificationAuthority.replace(/_/g, ' ')} · Valid until: {evidence.validUntil || 'Not set'} · Indicator: {indicator.title}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {evidence.classification !== 'VERIFIED' && (
                    <button
                      onClick={() => handleVerifyEvidence(indicator.id, evidence.id, evidence.filename)}
                      className="px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg font-semibold whitespace-nowrap"
                    >
                      Verify Artifact
                    </button>
                  )}
                  {evidence.classification === 'VERIFIED' && (
                    <button
                      onClick={() => handleExpireEvidence(indicator.id, evidence.id, evidence.filename)}
                      className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold whitespace-nowrap"
                    >
                      Trigger Expiration
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: CONTROL TESTING (WORKFLOW 2: CRITICAL TEST FAILURE) */}
      {subView === 'testing' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Control Design, Implementation & Operational Effectiveness Testing
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Operational effectiveness is never inferred from policies or document uploads. Recording a critical failure updates D3, elevates linked risk, trips mandatory readiness gates, and creates a unified remediation action.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {testingIndicators.map((ind) => (
              <div key={ind.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#00205b]">{ind.controlCode || ind.code}</span>
                    <span className="font-bold text-slate-900 text-sm">{ind.title}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-700">{ind.criticality}</span>
                  </div>
                  <div className="text-slate-600">
                    Testing State:{' '}
                    <strong className="text-slate-900">
                      {ind.testingRecord?.classification.replace(/_/g, ' ') || 'NOT TESTED'}
                    </strong>{' '}
                    · Method: {ind.testingRecord?.testingMethod || 'Pending'} · Exceptions:{' '}
                    <span className="font-mono font-bold">{ind.testingRecord?.exceptionsFound ?? 0}</span>
                  </div>
                  {ind.testingRecord?.summary && (
                    <p className="text-slate-600">{ind.testingRecord.summary}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      updateTestingRecord({
                        indicatorId: ind.id,
                        classification: 'DEMONSTRATED_OVER_PERIOD',
                        testingMethod: 'Observation Period Audit',
                        reviewerName: session.user.fullName,
                        exceptionsFound: 0,
                        summary: 'Zero exceptions observed across sample population during testing window.',
                      });
                      setNotice(`Control test passed for ${ind.controlCode || ind.code} (Score 4/4).`);
                      setTimeout(() => setNotice(null), 5000);
                    }}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold whitespace-nowrap"
                  >
                    Record Pass (4/4)
                  </button>
                  <button
                    onClick={() => handleTriggerCriticalFailure(ind.id, ind.controlCode || ind.code)}
                    className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold whitespace-nowrap"
                  >
                    Record Critical Failure
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: CONTINUOUS MONITORING & SECURITY INTEGRATIONS (REUSES MonitoringView) */}
      {(subView === 'monitoring' || subView === 'integrations') && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-xl text-xs flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Simulated Integration Layer Notice:</strong> Cybersecurity telemetry below demonstrates the standardized integration and automated evidence-collection layer (AWS, GitHub, Google Workspace, MDM). Prototype telemetry is clearly distinguished from live production verified feeds.
            </div>
          </div>
          <MonitoringView onAttemptRestrictedAction={onAttemptRestrictedAction} />
        </div>
      )}

      {/* VIEW: AUDIT PREPARATION & AUDITOR COLLABORATION (REUSES AuditorPortalView) */}
      {(subView === 'audit-prep' || subView === 'auditor') && (
        <AuditorPortalView onAttemptRestrictedAction={onAttemptRestrictedAction} />
      )}

      {/* VIEW: FINDINGS & ASSURANCE REPORTS */}
      {(subView === 'findings' || subView === 'reports') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            {subView === 'findings' ? 'Open Assurance Findings & Mandatory Gate Exceptions' : 'Assurance & Audit Preparation Reports'}
          </h2>
          <div className="divide-y divide-slate-100">
            {evaluation.criticalBlockers.map((g) => (
              <div key={g.id} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    {g.name} ({g.frameworkCode} · {g.requirementRef})
                  </span>
                  <span className="font-mono font-bold text-rose-700">{g.status}</span>
                </div>
                <p className="text-slate-600">{g.failureReason || g.recommendedRemediation}</p>
              </div>
            ))}
          </div>
          <button
            onClick={() => onNavigateModule('REPORTS', 'overview')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00205b] hover:underline"
          >
            Generate Complete 16-Section Assurance Report <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
