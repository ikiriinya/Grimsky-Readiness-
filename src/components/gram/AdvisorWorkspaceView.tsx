// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Advisor Review Workspace
// Component: AdvisorWorkspaceView.tsx
// Covers Spec Section 10: Review client self-assessments, verify evidence
// (Advisor vs Auditor), approve/reject N/A exclusions, validate criticality,
// adjust scores with mandatory justification (preserving original records),
// manage mandatory readiness gates, and sign off final recommendations.
// ==============================================================================

import React, { useState } from 'react';
import {
  UserCheck,
  ShieldCheck,
  FileCheck2,
  Scale,
  AlertTriangle,
  CheckCircle2,
  Lock,
  History,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import {
  AssessmentState,
  ControlCriticality,
  GramEvidenceClassification,
  GramIndicator,
  ReadinessGateStatus,
  VerificationAuthority,
} from '../../types/gram';
import {
  GRAM_DIMENSION_DEFINITIONS,
  getEffectiveIndicatorScore,
} from '../../engine/gramScoringEngine';

interface AdvisorWorkspaceViewProps {
  onAttemptRestrictedAction?: (
    action: string,
    requiredRole: 'OWNER' | 'EDITOR',
    policy: string
  ) => void;
}

export const AdvisorWorkspaceView: React.FC<AdvisorWorkspaceViewProps> = ({
  onAttemptRestrictedAction,
}) => {
  const { perspective, switchPerspective } = useAuthSession();
  const {
    activeAssessment,
    evaluation,
    advisorAdjustIndicator,
    updateIndicatorCriticality,
    reviewApplicabilityExclusion,
    verifyEvidenceArtifact,
    updateReadinessGate,
    finalizeAdvisorSignOff,
  } = useGramAssessment();

  const isAdvisor = perspective === 'ADVISOR';

  const [activeTab, setActiveTab] = useState<'SELF_ASSESSMENTS' | 'EVIDENCE' | 'GATES' | 'EXCLUSIONS' | 'SIGN_OFF'>('SELF_ASSESSMENTS');
  const [selectedIndicator, setSelectedIndicator] = useState<GramIndicator | null>(null);
  const [adjustScore, setAdjustScore] = useState<string>('3');
  const [adjustState, setAdjustState] = useState<AssessmentState>('VERIFIED');
  const [adjustJustification, setAdjustJustification] = useState('');
  const [adjustObservation, setAdjustObservation] = useState('');
  const [signOffNotes, setSignOffNotes] = useState(
    activeAssessment.advisorSignOff.executiveObservations
  );
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg(null), 5000);
  };

  const guardAdvisor = (actionName: string): boolean => {
    if (isAdvisor) return true;
    if (onAttemptRestrictedAction) {
      onAttemptRestrictedAction(actionName, 'OWNER', 'gram_advisor_validation_only');
    } else {
      notify(`Switch perspective to Advisor (Partner) to ${actionName.toLowerCase()}.`);
    }
    return false;
  };

  const openAdjustModal = (ind: GramIndicator) => {
    if (!guardAdvisor('adjust assessment scores')) return;
    setSelectedIndicator(ind);
    setAdjustScore(ind.rawScore !== null ? String(ind.rawScore) : '3');
    setAdjustState('VERIFIED');
    setAdjustJustification('');
    setAdjustObservation(ind.advisorObservations || '');
  };

  const submitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIndicator) return;
    const numericScore = adjustScore === 'NULL' ? null : Number(adjustScore);
    const res = advisorAdjustIndicator({
      indicatorId: selectedIndicator.id,
      newScore: numericScore,
      newState: adjustState,
      justification: adjustJustification,
      advisorObservations: adjustObservation,
      reviewerName: 'Caroline Ikiriinya',
    });
    if (!res.ok) {
      notify(res.error || 'Justification required.');
      return;
    }
    notify(
      `Advisor adjustment recorded for ${selectedIndicator.code}. Original client self-assessment (${selectedIndicator.clientReportedScore ?? 'Unassessed'}) preserved in audit trail.`
    );
    setSelectedIndicator(null);
  };

  // Flatten evidence items across indicators
  const allEvidenceRows = activeAssessment.indicators.flatMap((ind) =>
    ind.evidenceRefs.map((ev) => ({ indicator: ind, evidence: ev }))
  );

  // Indicators with exclusion requests
  const exclusionRows = activeAssessment.indicators.filter((i) => i.exclusion?.requested);

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#00205b]">Grimsky Advisor Validation Workspace</span>
              <span aria-hidden="true">·</span>
              <span>Lead Advisor: Caroline Ikiriinya</span>
              <span aria-hidden="true">·</span>
              <span>Tenant: {activeAssessment.organizationName}</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Independent Review, Evidence Verification & Readiness Gate Sign-Off
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              Maintains strict separation between client self-reported assessments and advisor-validated findings. Every scoring adjustment requires documented justification and preserves immutable historical records.
            </p>
          </div>

          {!isAdvisor && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-3 shrink-0">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold text-amber-900">Read-Only View ({perspective})</div>
                <button
                  onClick={() => switchPerspective('ADVISOR')}
                  className="text-[#00205b] font-semibold underline mt-0.5"
                >
                  Switch to Advisor Perspective to Validate
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Workspace Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
          {(
            [
              { id: 'SELF_ASSESSMENTS', label: `Client vs. Advisor Review (${activeAssessment.indicators.length})` },
              { id: 'EVIDENCE', label: `Evidence Verification (${allEvidenceRows.length})` },
              { id: 'GATES', label: `Mandatory Readiness Gates (${activeAssessment.readinessGates.length})` },
              { id: 'EXCLUSIONS', label: `Applicability Exclusions (${exclusionRows.length})` },
              { id: 'SIGN_OFF', label: 'Final Recommendation Sign-Off' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#00205b] text-white border-[#00205b]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{bannerMsg}</span>
          <button onClick={() => setBannerMsg(null)} className="font-bold ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================
          TAB 1: CLIENT SELF-ASSESSMENTS VS. ADVISOR-VALIDATED SCORING
      ======================================================================== */}
      {activeTab === 'SELF_ASSESSMENTS' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Client Self-Assessments vs. Advisor-Validated Results
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Validate control criticality, inspect client-reported scores, and record justified advisor adjustments without overwriting original client submissions.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Assurance: {evaluation.assurancePercent}%
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 pr-3">Indicator & Dimension</th>
                  <th className="py-2.5 px-2">Criticality</th>
                  <th className="py-2.5 px-2 text-right">Client Reported</th>
                  <th className="py-2.5 px-2 text-right">Advisor Validated</th>
                  <th className="py-2.5 px-2 text-right">Prior Period</th>
                  <th className="py-2.5 px-3">Verification State</th>
                  <th className="py-2.5 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAssessment.indicators.map((ind) => {
                  const dim = GRAM_DIMENSION_DEFINITIONS.find((d) => d.id === ind.dimensionId);
                  const eff = getEffectiveIndicatorScore(ind);
                  const diverged =
                    ind.clientReportedScore !== null &&
                    eff !== null &&
                    ind.clientReportedScore !== eff;

                  return (
                    <tr key={ind.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 max-w-xs">
                        <div className="font-mono text-[11px] font-bold text-[#00205b]">
                          {ind.code} · {dim?.shortName}
                        </div>
                        <div className="font-medium text-slate-900 mt-0.5">{ind.title}</div>
                        {ind.adjustmentHistory.length > 0 && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            {ind.adjustmentHistory.length} documented advisor adjustment(s)
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2">
                        <select
                          value={ind.criticality}
                          disabled={!isAdvisor}
                          onChange={(e) => {
                            if (!guardAdvisor('validate control criticality')) return;
                            updateIndicatorCriticality(ind.id, e.target.value as ControlCriticality);
                            notify(`Updated ${ind.code} criticality to ${e.target.value}.`);
                          }}
                          className="text-xs border border-slate-200 rounded px-2 py-1 bg-white text-slate-800"
                        >
                          <option value="CRITICAL">Critical (4)</option>
                          <option value="HIGH">High (3)</option>
                          <option value="MODERATE">Moderate (2)</option>
                          <option value="LOW">Low (1)</option>
                        </select>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-600">
                        {ind.clientReportedScore !== null ? `${ind.clientReportedScore} / 4` : 'Unassessed'}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums">
                        <span
                          className={`font-bold ${
                            diverged
                              ? 'text-amber-700'
                              : eff === null
                              ? 'text-slate-400'
                              : 'text-[#00205b]'
                          }`}
                        >
                          {eff !== null ? `${eff} / 4` : ind.assessmentState === 'NOT_APPLICABLE' ? 'N/A' : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-500">
                        {ind.previousScore !== null ? `${ind.previousScore} / 4` : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <span
                          className={
                            ind.assessmentState === 'VERIFIED'
                              ? 'text-emerald-700 font-semibold'
                              : ind.assessmentState === 'ADVISOR_REVIEWED'
                              ? 'text-[#00205b] font-semibold'
                              : 'text-amber-700'
                          }
                        >
                          {ind.assessmentState.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          onClick={() => openAdjustModal(ind)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-[#00205b] bg-slate-100 hover:bg-blue-50 border border-slate-200 rounded-md whitespace-nowrap"
                        >
                          Review / Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 2: EVIDENCE VERIFICATION (ADVISOR VS INDEPENDENT AUDITOR)
      ======================================================================== */}
      {activeTab === 'EVIDENCE' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Evidence Assurance Verification Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distinguishes Grimsky Advisor verification from formal Independent Auditor attestation. Uploaded files remain Submitted/Under Review until explicitly verified.
            </p>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {allEvidenceRows.map(({ indicator, evidence }) => (
              <div
                key={evidence.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="font-bold text-[#00205b]">{indicator.code}</span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`font-bold ${
                        evidence.classification === 'VERIFIED'
                          ? 'text-emerald-700'
                          : evidence.classification === 'EXPIRED' ||
                            evidence.classification === 'REJECTED'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {evidence.classification.replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">
                      Authority: {evidence.verificationAuthority.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900">{evidence.filename}</div>
                  <div className="text-slate-600">
                    Uploaded by {evidence.uploadedBy} · Valid until {evidence.validUntil || 'N/A'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(
                    [
                      ['VERIFIED', 'GRIMSKY_ADVISOR', 'Advisor Verify'],
                      ['VERIFIED', 'INDEPENDENT_AUDITOR', 'Auditor Attest'],
                      ['UNDER_REVIEW', 'GRIMSKY_ADVISOR', 'Under Review'],
                      ['REJECTED', 'GRIMSKY_ADVISOR', 'Reject'],
                      ['EXPIRED', 'GRIMSKY_ADVISOR', 'Mark Expired'],
                    ] as [GramEvidenceClassification, VerificationAuthority, string][]
                  ).map(([cls, auth, label]) => (
                    <button
                      key={`${cls}-${auth}`}
                      onClick={() => {
                        if (!guardAdvisor('verify evidence artifacts')) return;
                        verifyEvidenceArtifact({
                          indicatorId: indicator.id,
                          evidenceId: evidence.id,
                          classification: cls,
                          authority: auth,
                          reviewerName:
                            auth === 'INDEPENDENT_AUDITOR'
                              ? 'Independent CPA Assessor'
                              : 'Caroline Ikiriinya',
                        });
                        notify(`Marked ${evidence.filename} as ${cls} (${auth.replace(/_/g, ' ')}).`);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-medium text-xs"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 3: MANDATORY READINESS GATES GOVERNANCE
      ======================================================================== */}
      {activeTab === 'GATES' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Non-Compensatory Mandatory Readiness Gates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluate framework-specific readiness gates. Any failed or pending gate immediately blocks an audit-prepared recommendation regardless of aggregate GRI.
            </p>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {activeAssessment.readinessGates.map((gate) => (
              <div
                key={gate.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="font-bold text-[#00205b]">{gate.code}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-700">{gate.frameworkCode}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500">{gate.requirementRef}</span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`font-bold ${
                        gate.status === 'PASSED'
                          ? 'text-emerald-700'
                          : gate.status === 'FAILED'
                          ? 'text-rose-700'
                          : gate.status === 'PENDING_VERIFICATION'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {gate.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{gate.name}</div>
                  {gate.failureReason && (
                    <div className="text-rose-800">{gate.failureReason}</div>
                  )}
                  <div className="text-slate-600">{gate.regulatoryImplication}</div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {(
                    [
                      ['PASSED', 'Pass Gate'],
                      ['PENDING_VERIFICATION', 'Pending'],
                      ['FAILED', 'Fail Gate'],
                      ['NOT_APPLICABLE', 'N/A (Justified)'],
                    ] as [ReadinessGateStatus, string][]
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      onClick={() => {
                        if (!guardAdvisor('update mandatory readiness gates')) return;
                        updateReadinessGate({
                          gateId: gate.id,
                          status: st,
                          verifiedBy: 'Caroline Ikiriinya',
                          authority: 'GRIMSKY_ADVISOR',
                          note:
                            st === 'NOT_APPLICABLE'
                              ? 'Documented framework exclusion approved by Lead Advisor.'
                              : st === 'FAILED'
                              ? 'Gate failed during Grimsky Advisor validation.'
                              : undefined,
                        });
                        notify(`Readiness gate ${gate.code} updated to ${st.replace(/_/g, ' ')}.`);
                      }}
                      className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                        gate.status === st
                          ? 'bg-[#00205b] text-white border-[#00205b]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================
          TAB 4: APPLICABILITY EXCLUSION APPROVAL QUEUE
      ======================================================================== */}
      {activeTab === 'EXCLUSIONS' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Applicability Exclusion Governance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Controls requested as Not Applicable remain inside the scoring denominator until an authorized Grimsky Advisor reviews and approves the documented justification.
            </p>
          </div>

          {exclusionRows.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No applicability exclusion requests recorded for this assessment.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {exclusionRows.map((ind) => (
                <div
                  key={ind.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1 flex-1">
                    <div className="font-mono text-[11px] font-bold text-[#00205b]">
                      {ind.code} · Status: {ind.exclusion?.approvalStatus}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{ind.title}</div>
                    <p className="text-slate-700">
                      <span className="font-semibold">Justification: </span>
                      {ind.exclusion?.justification}
                    </p>
                    <div className="text-slate-500">
                      Requested by {ind.exclusion?.requestedBy}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        if (!guardAdvisor('approve applicability exclusions')) return;
                        reviewApplicabilityExclusion(
                          ind.id,
                          'APPROVED',
                          'Justification verified against infrastructure scope; excluded from denominator.',
                          'Caroline Ikiriinya'
                        );
                        notify(`Approved N/A exclusion for ${ind.code}.`);
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold"
                    >
                      Approve Exclusion
                    </button>
                    <button
                      onClick={() => {
                        if (!guardAdvisor('reject applicability exclusions')) return;
                        reviewApplicabilityExclusion(
                          ind.id,
                          'REJECTED',
                          'Control remains applicable within audit scope; exclusion rejected.',
                          'Caroline Ikiriinya'
                        );
                        notify(`Rejected N/A exclusion for ${ind.code}; indicator retained in denominator.`);
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          TAB 5: FINAL ADVISOR SIGN-OFF & OBSERVATIONS
      ======================================================================== */}
      {activeTab === 'SIGN_OFF' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Final Preparation Recommendation & Professional Advisor Observations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Engine-determined recommendation incorporates aggregate GRI ({evaluation.griScore ?? 'Insufficient'}%), dimension floors, completeness ({evaluation.completenessPercent}%), assurance ({evaluation.assurancePercent}%), and mandatory readiness gates.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
            <div>
              <div className="text-slate-500">Computed GRI / Maturity</div>
              <div className="text-base font-bold text-[#00205b] font-mono mt-0.5">
                {evaluation.griScore !== null ? `${evaluation.griScore}%` : 'Insufficient'} · {evaluation.maturityTier}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Engine Preparation Recommendation</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">
                {evaluation.recommendation}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Sign-Off Status</div>
              <div className="text-sm font-semibold text-slate-800 mt-0.5">
                {activeAssessment.advisorSignOff.isFinalized
                  ? `Finalized by ${activeAssessment.advisorSignOff.advisorName}`
                  : 'Pending Advisor Sign-Off'}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Lead Advisor Professional Observations (Included in 16-Section PDF & Word Reports)
            </label>
            <textarea
              rows={4}
              value={signOffNotes}
              onChange={(e) => setSignOffNotes(e.target.value)}
              disabled={!isAdvisor}
              className="w-full text-xs border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00205b]/20"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-[11px] text-slate-500 max-w-xl">
              Disclaimer: Advisor validation confirms organizational audit preparation under GRAM methodology and does not constitute legal compliance, certification, or independent attestation.
            </p>
            <button
              onClick={() => {
                if (!guardAdvisor('finalize advisor recommendation sign-off')) return;
                finalizeAdvisorSignOff(
                  evaluation.recommendation,
                  signOffNotes,
                  'Caroline Ikiriinya'
                );
                notify('Advisor validation and executive observations formally signed off.');
              }}
              className="px-4 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              Sign Off Advisor Validation
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: ADVISOR SCORE ADJUSTMENT (REQUIRES MANDATORY JUSTIFICATION)
      ======================================================================== */}
      {selectedIndicator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitAdjustment}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="font-mono font-bold text-[#00205b]">{selectedIndicator.code}</div>
                <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                  Advisor Score Validation & Adjustment
                </h3>
                <p className="text-slate-500 mt-0.5">{selectedIndicator.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIndicator(null)}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between">
              <span>Original Client Self-Reported Score (Preserved):</span>
              <span className="font-mono font-bold text-slate-900">
                {selectedIndicator.clientReportedScore !== null
                  ? `${selectedIndicator.clientReportedScore} / 4`
                  : 'Not Assessed'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Validated Score (0–4)
                </label>
                <select
                  value={adjustScore}
                  onChange={(e) => setAdjustScore(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-white"
                >
                  <option value="NULL">Not Assessed</option>
                  <option value="0">0 — Absent / Ineffective</option>
                  <option value="1">1 — Initial / Unsubstantiated</option>
                  <option value="2">2 — Partial / Material Gaps</option>
                  <option value="3">3 — Substantially Adequate</option>
                  <option value="4">4 — Fully Implemented & Verified</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Verification State
                </label>
                <select
                  value={adjustState}
                  onChange={(e) => setAdjustState(e.target.value as AssessmentState)}
                  className="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-white"
                >
                  <option value="VERIFIED">Verified against criteria</option>
                  <option value="ADVISOR_REVIEWED">Advisor-reviewed</option>
                  <option value="SELF_ASSESSED">Return to self-assessed</option>
                  <option value="NOT_ASSESSED">Mark not assessed</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Documented Justification (Required for Audit Trail) *
              </label>
              <textarea
                required
                rows={3}
                value={adjustJustification}
                onChange={(e) => setAdjustJustification(e.target.value)}
                placeholder="Explain evidence inspected, telemetry verified, or deficiency identified..."
                className="w-full border border-slate-200 rounded-lg p-2.5"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Qualitative Advisor Observation (Optional)
              </label>
              <input
                type="text"
                value={adjustObservation}
                onChange={(e) => setAdjustObservation(e.target.value)}
                placeholder="Executive context for assessment report..."
                className="w-full border border-slate-200 rounded-lg px-2.5 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedIndicator(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white font-semibold"
              >
                Save Justified Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
