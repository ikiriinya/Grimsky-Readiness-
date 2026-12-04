// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Detailed Dimension Workspace
// Component: DimensionWorkspaceView.tsx
// Covers Spec Sections 2 & 9: Dedicated workspace per dimension with rubrics,
// indicator traceability, evidence classifications, testing records, expanded
// risk register, N/A exclusion workflow, and advisor adjustment history.
// ==============================================================================

import React, { useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Upload,
  History,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Scale,
  Ban,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import {
  GramDimensionId,
  GramIndicator,
  CRITICALITY_WEIGHTS,
  TestingClassification,
} from '../../types/gram';
import {
  GRAM_DIMENSION_DEFINITIONS,
  getEffectiveIndicatorScore,
  isApprovedExclusion,
} from '../../engine/gramScoringEngine';

interface DimensionWorkspaceViewProps {
  selectedDimensionId: GramDimensionId;
  onSelectDimension: (id: GramDimensionId) => void;
  onBackToDashboard: () => void;
  onOpenAdvisorWorkspace: () => void;
}

export const DimensionWorkspaceView: React.FC<DimensionWorkspaceViewProps> = ({
  selectedDimensionId,
  onSelectDimension,
  onBackToDashboard,
  onOpenAdvisorWorkspace,
}) => {
  const { perspective, session } = useAuthSession();
  const {
    activeAssessment,
    evaluation,
    updateClientSelfAssessment,
    uploadEvidenceToIndicator,
    requestApplicabilityExclusion,
    updateTestingRecord,
    updateRiskEntry,
    updateRiskIdentificationAdequacy,
  } = useGramAssessment();

  const [expandedIndicatorId, setExpandedIndicatorId] = useState<string | null>(null);
  const [uploadFilename, setUploadFilename] = useState('');
  const [exclusionText, setExclusionText] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  const dimDef =
    GRAM_DIMENSION_DEFINITIONS.find((d) => d.id === selectedDimensionId) ||
    GRAM_DIMENSION_DEFINITIONS[0];
  const dimTrace = evaluation.dimensions[selectedDimensionId];
  const dimIndicators = activeAssessment.indicators.filter(
    (i) => i.dimensionId === selectedDimensionId
  );

  const canClientEdit = perspective === 'CLIENT' || perspective === 'ADVISOR';

  const notify = (msg: string) => {
    setStatusFeedback(msg);
    setTimeout(() => setStatusFeedback(null), 4500);
  };

  const handleUploadEvidence = (ind: GramIndicator) => {
    const cleanName =
      uploadFilename.trim() || `${ind.code.toLowerCase()}_supporting_evidence_${Date.now().toString().slice(-4)}.pdf`;
    uploadEvidenceToIndicator({
      indicatorId: ind.id,
      filename: cleanName,
      uploadedBy: session.user.fullName,
    });
    setUploadFilename('');
    notify(
      `Uploaded "${cleanName}" as Submitted (Unverified). Per GRAM methodology, uploading a file never automatically verifies a control.`
    );
  };

  const handleRequestExclusion = (ind: GramIndicator) => {
    if (!exclusionText.trim()) {
      notify('Documented justification is mandatory before requesting a Not Applicable exclusion.');
      return;
    }
    requestApplicabilityExclusion(ind.id, exclusionText.trim(), session.user.fullName);
    setExclusionText('');
    notify(
      `Exclusion request submitted for ${ind.code}. Indicator remains in denominator until Grimsky Advisor approves.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Dimension Switcher */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#00205b] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Executive Readiness
            </button>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-mono font-semibold text-[#00205b]">
              {dimDef.code} · {dimDef.name}
            </span>
          </div>

          <button
            onClick={onOpenAdvisorWorkspace}
            className="text-xs font-semibold text-[#00205b] hover:underline whitespace-nowrap self-start sm:self-auto"
          >
            Open Advisor Validation Queue
          </button>
        </div>

        {/* 6 Dimension Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          {GRAM_DIMENSION_DEFINITIONS.map((d) => {
            const tr = evaluation.dimensions[d.id];
            const active = d.id === selectedDimensionId;
            return (
              <button
                key={d.id}
                onClick={() => {
                  onSelectDimension(d.id);
                  setExpandedIndicatorId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#00205b] text-white border-[#00205b]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {d.code}. {d.shortName}{' '}
                <span className={`font-mono ml-1 ${active ? 'text-blue-200' : 'text-slate-500'}`}>
                  {tr.score !== null ? `${tr.score}%` : 'N/A'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {statusFeedback && (
        <div className="bg-blue-50 border border-blue-200 text-[#00205b] px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{statusFeedback}</span>
          <button onClick={() => setStatusFeedback(null)} className="font-bold ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Dimension Summary, Traceable Math Formula & 0–4 Rubric */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 font-mono">
                {dimDef.code} · Default Weight {dimTrace.weight}% · {activeAssessment.organizationName}
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">{dimDef.name}</h1>
            </div>
            <div className="text-right shrink-0">
              <div className="text-3xl font-bold text-[#00205b] font-mono tabular-nums">
                {dimTrace.score !== null ? `${dimTrace.score.toFixed(1)}%` : 'Insufficient'}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Completeness {dimTrace.completenessPercent}% · Assurance {dimTrace.assurancePercent}%
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{dimDef.description}</p>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <span className="font-semibold text-[#00205b]">Methodological Rule: </span>
            {dimDef.keyPrinciple}
          </div>

          {/* Transparent Traceable Score Formula */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Calculator className="w-4 h-4 text-[#00205b]" />
              Score Calculation Traceability
            </div>
            <div className="bg-slate-900 text-slate-100 rounded-lg p-3.5 font-mono text-xs space-y-1">
              <div className="text-slate-400">
                Dimension Score = 100 × (Sum of Weighted Indicator Scores ÷ Max Possible Weighted Score)
              </div>
              <div>
                = 100 × ({dimTrace.weightedScoreSum} ÷ {dimTrace.maxPossibleWeightedScore || 0}) ={' '}
                <span className="text-teal-300 font-bold">
                  {dimTrace.score !== null ? `${dimTrace.score.toFixed(1)}%` : 'Insufficient Data'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 pt-1">
                Assessed: {dimTrace.assessedIndicators}/{dimTrace.totalApplicableIndicators} applicable ·
                Unassessed: {dimTrace.unassessedIndicators} · Approved N/A Excluded: {dimTrace.notApplicableIndicators} ·
                Verified: {dimTrace.verifiedIndicators}
              </div>
            </div>
          </div>
        </div>

        {/* 0-4 Scoring Rubric Reference */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            {dimDef.name} — 0 to 4 Scoring Rubric
          </h2>
          <div className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
            {dimDef.rubric.map((r) => (
              <div key={r.score} className="py-2.5 flex items-start gap-3">
                <span className="font-mono font-bold text-[#00205b] w-5 shrink-0 pt-0.5">
                  {r.score}
                </span>
                <div>
                  <div className="font-semibold text-slate-900">{r.label}</div>
                  <div className="text-slate-600 leading-snug mt-0.5">{r.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================
          DIMENSION-SPECIFIC SPECIAL MODULES
      ======================================================================== */}

      {/* Special Module for Dimension 4 (Risk Management): Expanded Risk Register + Risk Identification Adequacy */}
      {selectedDimensionId === 'RISK_MANAGEMENT' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Integrated Risk Register — Inherent, Residual, Target & Appetite Governance
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Risk acceptance decisions cannot override mandatory regulatory obligations. Risk identification adequacy is scored independently so a low count of logged risks cannot inflate readiness.
              </p>
            </div>

            {/* Separately Assessed Risk Identification Adequacy */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center gap-3 shrink-0">
              <div>
                <div className="font-semibold text-slate-800">Risk Identification Adequacy</div>
                <div className="text-[11px] text-slate-500">Assessed separately (Weight 4)</div>
              </div>
              <select
                value={activeAssessment.riskIdentificationAdequacyScore}
                disabled={!canClientEdit}
                onChange={(e) =>
                  updateRiskIdentificationAdequacy(
                    Number(e.target.value),
                    activeAssessment.riskIdentificationNotes
                  )
                }
                className="font-mono font-bold text-[#00205b] bg-white border border-slate-300 rounded px-2 py-1"
              >
                <option value={0}>0 / 4 — Absent</option>
                <option value={1}>1 / 4 — Incomplete</option>
                <option value={2}>2 / 4 — Partial</option>
                <option value={3}>3 / 4 — Structured</option>
                <option value={4}>4 / 4 — Comprehensive</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2 pr-3">Risk & Controls</th>
                  <th className="py-2 px-2 text-right">Inherent (L×I)</th>
                  <th className="py-2 px-2 text-right">Residual (L×I)</th>
                  <th className="py-2 px-2 text-right">Target / Appetite</th>
                  <th className="py-2 px-3">Treatment Status</th>
                  <th className="py-2 pl-2">Regulatory Guardrail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAssessment.risks.map((risk) => (
                  <tr key={risk.id} className="align-top">
                    <td className="py-3 pr-3 max-w-xs">
                      <div className="font-mono text-[11px] font-bold text-[#00205b]">
                        {risk.code} · {risk.category}
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">{risk.title}</div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        Mitigations: {risk.existingMitigations}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">{risk.inherentRiskScore}/25</div>
                      <div className="text-[11px] text-slate-500">
                        {risk.inherentLikelihood}×{risk.inherentImpact}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums">
                      <div
                        className={`font-bold ${
                          risk.withinTolerance ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {risk.residualRiskScore}/25
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {risk.residualLikelihood}×{risk.residualImpact}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700">
                      <div>Target ≤{risk.targetRiskScore}</div>
                      <div className="text-[11px] text-slate-500">
                        Appetite ≤{risk.riskAppetiteThreshold}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={risk.treatmentStatus}
                        disabled={!canClientEdit}
                        onChange={(e) =>
                          updateRiskEntry(risk.id, {
                            treatmentStatus: e.target.value as any,
                          })
                        }
                        className="text-xs border border-slate-200 rounded px-2 py-1 bg-white text-slate-800"
                      >
                        <option value="IDENTIFIED">Identified</option>
                        <option value="MITIGATING">Mitigating</option>
                        <option value="TRANSFERRED">Transferred</option>
                        <option value="ACCEPTED_WITH_APPROVAL">Accepted (Mgmt Approval)</option>
                        <option value="RESOLVED">Resolved</option>
                      </select>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Owner: {risk.ownerName}
                      </div>
                    </td>
                    <td className="py-3 pl-2 max-w-[200px]">
                      {risk.acceptanceOverridesMandatoryBlocked ? (
                        <div className="text-rose-700 font-semibold flex items-start gap-1">
                          <Ban className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Blocked: Risk acceptance cannot override mandatory regulatory obligation ({risk.applicableFrameworks.join(', ')}).
                          </span>
                        </div>
                      ) : risk.mandatoryRegulatoryObligation ? (
                        <span className="text-slate-600">
                          Mandatory regulatory scope ({risk.applicableFrameworks.join(', ')})
                        </span>
                      ) : (
                        <span className="text-slate-500">Discretionary risk tolerance</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================
          CONSTITUENT INDICATORS LIST (Full Traceability & Interactive Scoring)
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Constituent Assessment Indicators ({dimIndicators.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Expand any indicator to inspect rubric score, evidence artifacts, testing records, framework mappings, exclusion status, and adjustment history.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Criticality Weights: Critical=4 · High=3 · Moderate=2 · Low=1
          </span>
        </div>

        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {dimIndicators.map((ind) => {
            const effScore = getEffectiveIndicatorScore(ind);
            const approvedNA = isApprovedExclusion(ind);
            const isExpanded = expandedIndicatorId === ind.id;
            const rubricEntry =
              effScore !== null ? dimDef.rubric.find((r) => r.score === Math.round(effScore)) : null;

            return (
              <div key={ind.id} className="py-4 space-y-3">
                {/* Summary Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#00205b]">{ind.code}</span>
                      {ind.controlCode && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-600">
                            Control {ind.controlCode.toUpperCase()}
                          </span>
                        </>
                      )}
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-semibold ${
                          ind.criticality === 'CRITICAL'
                            ? 'text-rose-700'
                            : ind.criticality === 'HIGH'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {ind.criticality} (Weight {ind.indicatorWeight || CRITICALITY_WEIGHTS[ind.criticality]})
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">
                        State: {ind.assessmentState.replace(/_/g, ' ')}
                      </span>
                      {ind.testingRecord?.classification === 'NOT_TESTED' && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-amber-700">NOT TESTED</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{ind.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{ind.description}</p>
                  </div>

                  {/* Right Score & Expand Controls */}
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      {approvedNA ? (
                        <div className="text-xs font-mono font-semibold text-slate-500">
                          Excluded (Approved N/A)
                        </div>
                      ) : effScore === null ? (
                        <div className="text-xs font-mono font-bold text-amber-700">
                          Unassessed / Not Tested
                        </div>
                      ) : (
                        <>
                          <div className="text-lg font-bold text-[#00205b] font-mono tabular-nums">
                            {effScore} / 4
                          </div>
                          <div className="text-[11px] text-slate-500">{rubricEntry?.label}</div>
                        </>
                      )}
                      {ind.clientReportedScore !== null &&
                        ind.rawScore !== ind.clientReportedScore && (
                          <div className="text-[10px] font-mono text-amber-700 mt-0.5">
                            Client self-reported: {ind.clientReportedScore}/4
                          </div>
                        )}
                    </div>

                    <button
                      onClick={() => setExpandedIndicatorId(isExpanded ? null : ind.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    >
                      <span>{isExpanded ? 'Close' : 'Inspect'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Indicator Details */}
                {isExpanded && (
                  <div className="pt-4 mt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
                    {/* Left Column: Scoring, Testing & Deficiencies */}
                    <div className="lg:col-span-7 space-y-4">
                      {/* Client Self-Assessment Input */}
                      {!approvedNA && (
                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">
                              Self-Assessment Score (0–4 Rubric)
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              Owner: {ind.ownerName}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              disabled={!canClientEdit}
                              onClick={() => {
                                updateClientSelfAssessment(ind.id, null);
                                notify(`${ind.code} marked as Not Assessed.`);
                              }}
                              className={`px-2.5 py-1.5 rounded border text-xs font-medium ${
                                ind.assessmentState === 'NOT_ASSESSED'
                                  ? 'bg-slate-800 text-white border-slate-800'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              Not Assessed
                            </button>
                            {dimDef.rubric.map((r) => (
                              <button
                                key={r.score}
                                disabled={!canClientEdit}
                                onClick={() => {
                                  updateClientSelfAssessment(ind.id, r.score);
                                  notify(
                                    `${ind.code} self-assessed at ${r.score}/4 (${r.label}). Pending advisor verification for full assurance.`
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded border text-xs font-medium ${
                                  ind.rawScore === r.score && ind.assessmentState !== 'NOT_ASSESSED'
                                    ? 'bg-[#00205b] text-white border-[#00205b]'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {r.score} · {r.label.split(' ')[0]}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Operational Effectiveness Testing Record (Dimension 3) */}
                      {selectedDimensionId === 'OPERATIONAL_EFFECTIVENESS' && (
                        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <ClipboardCheck className="w-4 h-4 text-[#00205b]" />
                              Control Effectiveness Testing Record
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              Last Tested: {ind.testingRecord?.lastTestedDate || 'Not tested'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                            <div>
                              <span className="text-slate-500">Classification: </span>
                              <span className="font-semibold">
                                {(ind.testingRecord?.classification || 'NOT_TESTED').replace(/_/g, ' ')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Method: </span>
                              <span>{ind.testingRecord?.testingMethod || 'Pending'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Reviewer: </span>
                              <span>{ind.testingRecord?.reviewerName || 'Unassigned'}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Exceptions Found: </span>
                              <span className="font-mono font-bold">
                                {ind.testingRecord?.exceptionsFound ?? 0}
                              </span>
                            </div>
                          </div>
                          {ind.testingRecord?.summary && (
                            <p className="text-slate-700 pt-1">{ind.testingRecord.summary}</p>
                          )}
                          {perspective === 'ADVISOR' && (
                            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                              <span className="text-slate-500">Advisor Test Result:</span>
                              {(
                                [
                                  ['NOT_TESTED', 'Mark Not Tested'],
                                  ['MATERIAL_DEFICIENCIES', 'Material Deficiencies (2)'],
                                  ['OPERATES_AS_INTENDED', 'Operates as Intended (3)'],
                                  ['DEMONSTRATED_OVER_PERIOD', 'Demonstrated Over Period (4)'],
                                ] as [TestingClassification, string][]
                              ).map(([cls, lbl]) => (
                                <button
                                  key={cls}
                                  onClick={() => {
                                    updateTestingRecord({
                                      indicatorId: ind.id,
                                      classification: cls,
                                      testingMethod: 'Observation Period Audit',
                                      reviewerName: 'Caroline Ikiriinya',
                                      exceptionsFound: cls === 'MATERIAL_DEFICIENCIES' ? 2 : 0,
                                      summary: `Advisor updated testing classification to ${cls.replace(/_/g, ' ')}.`,
                                    });
                                    notify(`Testing record updated for ${ind.code}.`);
                                  }}
                                  className="px-2 py-1 bg-white hover:bg-blue-50 border border-slate-200 rounded text-[11px] font-medium text-[#00205b]"
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Deficiencies, Comments & Advisor Qualitative Observations */}
                      <div className="space-y-2">
                        {ind.deficiencies.length > 0 && (
                          <div>
                            <div className="font-semibold text-rose-800">Outstanding Deficiencies</div>
                            <ul className="list-disc list-inside text-slate-700 mt-1 space-y-0.5">
                              {ind.deficiencies.map((def, i) => (
                                <li key={i}>{def}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {ind.clientComments && (
                          <div>
                            <span className="font-semibold text-slate-800">Client Assessment Note: </span>
                            <span className="text-slate-600">{ind.clientComments}</span>
                          </div>
                        )}
                        {ind.advisorObservations && (
                          <div>
                            <span className="font-semibold text-[#00205b]">Advisor Observation: </span>
                            <span className="text-slate-700">{ind.advisorObservations}</span>
                          </div>
                        )}
                      </div>

                      {/* Framework Obligation Mappings (Alignment Full / Partial / None) */}
                      {ind.frameworkMappings.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-semibold text-slate-800">
                            Framework Obligations & Alignment Traceability
                          </div>
                          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                            {ind.frameworkMappings.map((m, idx) => (
                              <div
                                key={idx}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div>
                                  <span className="font-mono font-bold text-[#00205b]">
                                    {m.frameworkCode} {m.clauseSection}
                                  </span>
                                  <span className="text-slate-600 ml-2">{m.requirementTitle}</span>
                                </div>
                                <div className="font-mono text-[11px] text-slate-600">
                                  Alignment: <strong>{m.alignment}</strong> · Status:{' '}
                                  <strong>{m.obligationStatus}</strong>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Supporting Evidence, Exclusion Request & Adjustment Log */}
                    <div className="lg:col-span-5 space-y-4">
                      {/* Evidence Artifacts */}
                      <div className="p-4 rounded-lg border border-slate-200 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#00205b]" />
                            Supporting Evidence ({ind.evidenceRefs.length})
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Upload ≠ Auto-Verified
                          </span>
                        </div>

                        {ind.evidenceRefs.length === 0 ? (
                          <div className="text-slate-500 italic">
                            Classification: MISSING — No supporting evidence uploaded yet.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {ind.evidenceRefs.map((ev) => (
                              <div
                                key={ev.id}
                                className="p-2.5 rounded bg-slate-50 border border-slate-200/80 space-y-1"
                              >
                                <div className="font-mono font-semibold text-slate-900 truncate">
                                  {ev.filename}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span
                                    className={`font-bold ${
                                      ev.classification === 'VERIFIED'
                                        ? 'text-emerald-700'
                                        : ev.classification === 'EXPIRED' ||
                                          ev.classification === 'REJECTED'
                                        ? 'text-rose-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {ev.classification.replace(/_/g, ' ')}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-600">
                                    Authority: {ev.verificationAuthority.replace(/_/g, ' ')}
                                  </span>
                                </div>
                                {ev.reviewNotes && (
                                  <div className="text-[11px] text-slate-600">{ev.reviewNotes}</div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {canClientEdit && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={uploadFilename}
                              onChange={(e) => setUploadFilename(e.target.value)}
                              placeholder="evidence_artifact_2026.pdf"
                              className="flex-1 text-xs border border-slate-200 rounded px-2.5 py-1.5"
                            />
                            <button
                              onClick={() => handleUploadEvidence(ind)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#00205b] hover:bg-[#001740] text-white rounded text-xs font-semibold whitespace-nowrap"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Applicability Exclusion Governance */}
                      <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Scale className="w-4 h-4 text-[#00205b]" />
                          Applicability Exclusion Governance
                        </div>
                        {ind.exclusion ? (
                          <div className="space-y-1 text-slate-700">
                            <div className="font-mono text-[11px]">
                              Status:{' '}
                              <strong
                                className={
                                  ind.exclusion.approvalStatus === 'APPROVED'
                                    ? 'text-emerald-700'
                                    : ind.exclusion.approvalStatus === 'REJECTED'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                                }
                              >
                                {ind.exclusion.approvalStatus}
                              </strong>{' '}
                              · Requested by {ind.exclusion.requestedBy}
                            </div>
                            <p className="text-slate-600">Justification: {ind.exclusion.justification}</p>
                            {ind.exclusion.reviewNote && (
                              <p className="text-[#00205b]">
                                Advisor Note ({ind.exclusion.reviewedBy}): {ind.exclusion.reviewNote}
                              </p>
                            )}
                          </div>
                        ) : canClientEdit ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={exclusionText}
                              onChange={(e) => setExclusionText(e.target.value)}
                              placeholder="Document justification for Not Applicable exclusion..."
                              className="w-full text-xs border border-slate-200 rounded px-2.5 py-1.5"
                            />
                            <button
                              onClick={() => handleRequestExclusion(ind)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-xs font-semibold"
                            >
                              Request N/A Exclusion (Requires Advisor Approval)
                            </button>
                          </div>
                        ) : (
                          <div className="text-slate-500">Applicable indicator (no exclusion requested).</div>
                        )}
                      </div>

                      {/* Immutable Adjustment Audit Trail */}
                      <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <History className="w-4 h-4 text-[#00205b]" />
                          Score Adjustment History ({ind.adjustmentHistory.length})
                        </div>
                        {ind.adjustmentHistory.length === 0 ? (
                          <div className="text-slate-500">No advisor score overrides recorded.</div>
                        ) : (
                          <div className="space-y-2">
                            {ind.adjustmentHistory.map((adj) => (
                              <div key={adj.id} className="p-2.5 bg-slate-50 rounded border border-slate-200/70 space-y-1">
                                <div className="flex justify-between font-mono text-[11px]">
                                  <span className="font-bold text-slate-800">{adj.reviewerName}</span>
                                  <span className="text-slate-500">
                                    {adj.previousScore ?? 'N/A'} → {adj.newScore ?? 'N/A'}
                                  </span>
                                </div>
                                <p className="text-slate-600">{adj.justification}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
