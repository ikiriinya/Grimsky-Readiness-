// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Validation & Calibration
// Component: CalibrationWorkbenchView.tsx
// Covers Spec Section 3 (Weight Configuration & Versioning) & Section 16:
// - Admin-only weight configuration (sums to 100%, locked for clients)
// - Inter-rater reliability analysis across independent reviewers
// - Weight sensitivity analysis
// - Comparison with independent external audit outcomes
// - Indicator redundancy & discrimination diagnostics
// - Documented methodology change log
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Sliders,
  Users,
  BarChart3,
  FileCheck2,
  History,
  Lock,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import {
  GRAM_DIMENSION_DEFINITIONS,
  computeInterRaterReliability,
  evaluateGramAssessment,
} from '../../engine/gramScoringEngine';
import {
  CALIBRATION_REVIEWER_SAMPLES,
  EXTERNAL_AUDIT_BENCHMARKS,
} from '../../data/gramSeedData';
import { GramDimensionId } from '../../types/gram';

export const CalibrationWorkbenchView: React.FC = () => {
  const { perspective, switchPerspective } = useAuthSession();
  const {
    activeAssessment,
    methodologyConfig,
    methodologyChangeLog,
    updateMethodologyWeights,
  } = useGramAssessment();

  const isAdmin = perspective === 'ADVISOR';

  const [draftWeights, setDraftWeights] = useState<Record<GramDimensionId, number>>({
    ...methodologyConfig.weights,
  });
  const [minComp, setMinComp] = useState(methodologyConfig.minCompletenessThreshold);
  const [auditComp, setAuditComp] = useState(methodologyConfig.auditReadyCompletenessThreshold);
  const [auditAssur, setAuditAssur] = useState(methodologyConfig.auditReadyAssuranceThreshold);
  const [changeSummary, setChangeSummary] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Inter-rater reviewer selection
  const [reviewerAId, setReviewerAId] = useState(CALIBRATION_REVIEWER_SAMPLES[0].reviewerId);
  const [reviewerBId, setReviewerBId] = useState(CALIBRATION_REVIEWER_SAMPLES[1].reviewerId);

  const weightSum = Object.values(draftWeights).reduce((s, v) => s + v, 0);

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      setFeedback({
        type: 'err',
        msg: 'Clients and non-admin roles are prohibited from modifying scoring weights on an active assessment.',
      });
      return;
    }
    const res = updateMethodologyWeights(
      draftWeights,
      {
        minCompletenessThreshold: minComp,
        auditReadyCompletenessThreshold: auditComp,
        auditReadyAssuranceThreshold: auditAssur,
        auditReadyMinGri: methodologyConfig.auditReadyMinGri,
        auditReadyMinDimension: methodologyConfig.auditReadyMinDimension,
      },
      changeSummary || 'Calibrated dimension weights based on pilot reliability analysis.',
      'Caroline Ikiriinya'
    );
    if (!res.ok) {
      setFeedback({ type: 'err', msg: res.error || 'Invalid weights' });
    } else {
      setFeedback({
        type: 'ok',
        msg: 'New versioned methodology configuration saved and documented in change log. Historical results preserve their original methodology.',
      });
      setChangeSummary('');
    }
  };

  // Inter-rater reliability calculation
  const irr = useMemo(() => {
    const revA =
      CALIBRATION_REVIEWER_SAMPLES.find((r) => r.reviewerId === reviewerAId) ||
      CALIBRATION_REVIEWER_SAMPLES[0];
    const revB =
      CALIBRATION_REVIEWER_SAMPLES.find((r) => r.reviewerId === reviewerBId) ||
      CALIBRATION_REVIEWER_SAMPLES[1];
    return {
      revA,
      revB,
      metrics: computeInterRaterReliability(revA, revB),
    };
  }, [reviewerAId, reviewerBId]);

  // Sensitivity Analysis comparing 4 weighting profiles on the active assessment
  const sensitivityProfiles = useMemo(() => {
    const profiles: {
      name: string;
      weights: Record<GramDimensionId, number>;
    }[] = [
      { name: 'Active Config (Current)', weights: methodologyConfig.weights },
      {
        name: 'Implementation-Heavy (35/15/15/15/10/10)',
        weights: {
          CONTROL_IMPLEMENTATION: 35,
          EVIDENCE_ASSURANCE: 15,
          OPERATIONAL_EFFECTIVENESS: 15,
          RISK_MANAGEMENT: 15,
          INSTITUTIONAL_MATURITY: 10,
          REGULATORY_COVERAGE: 10,
        },
      },
      {
        name: 'Assurance & Ops-Heavy (15/25/30/15/5/10)',
        weights: {
          CONTROL_IMPLEMENTATION: 15,
          EVIDENCE_ASSURANCE: 25,
          OPERATIONAL_EFFECTIVENESS: 30,
          RISK_MANAGEMENT: 15,
          INSTITUTIONAL_MATURITY: 5,
          REGULATORY_COVERAGE: 10,
        },
      },
      {
        name: 'Equal-Weighted Baseline (16.7% each)',
        weights: {
          CONTROL_IMPLEMENTATION: 17,
          EVIDENCE_ASSURANCE: 17,
          OPERATIONAL_EFFECTIVENESS: 17,
          RISK_MANAGEMENT: 17,
          INSTITUTIONAL_MATURITY: 16,
          REGULATORY_COVERAGE: 16,
        },
      },
    ];

    return profiles.map((p) => {
      const res = evaluateGramAssessment(
        activeAssessment,
        { ...methodologyConfig, weights: p.weights },
        'ENTERPRISE'
      );
      return {
        name: p.name,
        gri: res.griScore,
        maturity: res.maturityTier,
        recommendation: res.recommendation,
      };
    });
  }, [activeAssessment, methodologyConfig]);

  // Indicator discrimination diagnostics across reviewers
  const indicatorDiagnostics = useMemo(() => {
    const codes = Object.keys(CALIBRATION_REVIEWER_SAMPLES[0].indicatorScores);
    return codes.map((code) => {
      const vals = CALIBRATION_REVIEWER_SAMPLES.map((r) => r.indicatorScores[code]);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const mean = Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) / 100;
      const spread = max - min;
      const flag =
        mean === 4 && spread === 0
          ? 'Ceiling / Low Discrimination'
          : spread >= 1
          ? 'Calibration Variance'
          : 'Well-Calibrated';
      return { code, mean, spread, flag };
    });
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#00205b]">Methodology Governance & Calibration</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{methodologyConfig.version}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium">Provisional Pending Pilot Validation</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              GRAM Weighting, Inter-Rater Reliability & External Audit Calibration
            </h1>
          </div>
          {!isAdmin && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <div>
                <span className="font-semibold text-amber-900">Clients cannot edit weights.</span>{' '}
                <button
                  onClick={() => switchPerspective('ADVISOR')}
                  className="text-[#00205b] font-semibold underline"
                >
                  Switch to Advisor Admin
                </button>
              </div>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
          All initial weights, thresholds, and classifications are treated as provisional until validated through multi-client pilot assessments, inter-rater reliability testing, and independent audit correlation.
        </p>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.msg}</span>
          <button onClick={() => setFeedback(null)} className="font-bold ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================
          1. WEIGHTING & THRESHOLD CONFIGURATOR + SENSITIVITY ANALYSIS
      ======================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveWeights}
          className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#00205b]" />
              Dimension Weights Configuration (Must Sum to 100%)
            </h2>
            <span
              className={`font-mono font-bold ${
                weightSum === 100 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              Total: {weightSum}%
            </span>
          </div>

          <div className="space-y-3">
            {GRAM_DIMENSION_DEFINITIONS.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3">
                <label className="text-slate-700 font-medium flex-1">{d.name}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!isAdmin}
                  value={draftWeights[d.id]}
                  onChange={(e) =>
                    setDraftWeights((prev) => ({
                      ...prev,
                      [d.id]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-20 text-right font-mono font-bold border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                />
                <span className="font-mono text-slate-400 w-4">%</span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Min Completeness %</label>
              <input
                type="number"
                disabled={!isAdmin}
                value={minComp}
                onChange={(e) => setMinComp(Number(e.target.value) || 0)}
                className="w-full font-mono border border-slate-200 rounded px-2 py-1"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Audit Completeness %</label>
              <input
                type="number"
                disabled={!isAdmin}
                value={auditComp}
                onChange={(e) => setAuditComp(Number(e.target.value) || 0)}
                className="w-full font-mono border border-slate-200 rounded px-2 py-1"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Audit Assurance %</label>
              <input
                type="number"
                disabled={!isAdmin}
                value={auditAssur}
                onChange={(e) => setAuditAssur(Number(e.target.value) || 0)}
                className="w-full font-mono border border-slate-200 rounded px-2 py-1"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Methodology Version Change Rationale
            </label>
            <input
              type="text"
              disabled={!isAdmin}
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder="Document calibration rationale for version log..."
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!isAdmin || weightSum !== 100}
              className="px-4 py-2 bg-[#00205b] hover:bg-[#001740] disabled:opacity-50 text-white rounded-lg font-semibold"
            >
              Publish Versioned Methodology Update
            </button>
          </div>
        </form>

        {/* Weight Sensitivity Analysis */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#00205b]" />
              Sensitivity Analysis of Weighting Assumptions
            </h2>
            <p className="text-slate-500 mt-0.5">
              Tests how altering dimension weights shifts GRI on <strong>{activeAssessment.organizationName}</strong> while verifying non-compensatory readiness gates remain invariant.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2 pr-2">Weight Profile</th>
                  <th className="py-2 px-2 text-right">GRI</th>
                  <th className="py-2 px-2">Maturity</th>
                  <th className="py-2 pl-2">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sensitivityProfiles.map((sp) => (
                  <tr key={sp.name}>
                    <td className="py-2.5 pr-2 font-medium text-slate-900">{sp.name}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-[#00205b] tabular-nums">
                      {sp.gri !== null ? `${sp.gri.toFixed(1)}%` : 'Insufficient'}
                    </td>
                    <td className="py-2.5 px-2 text-slate-700">{sp.maturity}</td>
                    <td className="py-2.5 pl-2 font-medium text-slate-800">{sp.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========================================================================
          2. INTER-RATER RELIABILITY & INDICATOR DISCRIMINATION DIAGNOSTICS
      ======================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#00205b]" />
                Independent Reviewer Comparison & Inter-Rater Reliability
              </h2>
              <p className="text-slate-500 mt-0.5">
                Measures scoring consistency across independent qualified assessors evaluating the same control dataset.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Reviewer A</label>
              <select
                value={reviewerAId}
                onChange={(e) => setReviewerAId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              >
                {CALIBRATION_REVIEWER_SAMPLES.map((r) => (
                  <option key={r.reviewerId} value={r.reviewerId}>
                    {r.reviewerName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Reviewer B</label>
              <select
                value={reviewerBId}
                onChange={(e) => setReviewerBId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              >
                {CALIBRATION_REVIEWER_SAMPLES.map((r) => (
                  <option key={r.reviewerId} value={r.reviewerId}>
                    {r.reviewerName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200 font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-slate-500 font-sans">Weighted Kappa</div>
              <div className="text-xl font-bold text-[#00205b] mt-0.5">
                {irr.metrics.weightedKappa.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 font-sans">Exact Agreement</div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {irr.metrics.exactAgreementPercent}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 font-sans">Within ±1 Point</div>
              <div className="text-xl font-bold text-emerald-700 mt-0.5">
                {irr.metrics.withinOneAgreementPercent}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 font-sans">Mean Abs. Diff</div>
              <div className="text-xl font-bold text-slate-800 mt-0.5">
                {irr.metrics.meanAbsoluteDifference}
              </div>
            </div>
          </div>

          {irr.metrics.discrepancies.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-800">Scoring Discrepancies Flagged for Rubric Refinement</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {irr.metrics.discrepancies.map((d) => (
                  <div key={d.indicatorId} className="px-3 py-2 flex items-center justify-between font-mono">
                    <span className="font-bold text-[#00205b]">{d.indicatorId}</span>
                    <span className="text-slate-600">
                      Reviewer A: {d.scoreA}/4 · Reviewer B: {d.scoreB}/4 (Δ {d.diff})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Indicator Diagnostics */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">
            Indicator Redundancy & Discrimination Diagnostics
          </h2>
          <p className="text-slate-500">
            Flags ceiling indicators that fail to discriminate between readiness levels and indicators showing inter-rater variance.
          </p>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100">
            {indicatorDiagnostics.map((item) => (
              <div key={item.code} className="py-2 flex items-center justify-between">
                <span className="font-mono font-bold text-slate-800">{item.code}</span>
                <span className="font-mono text-slate-600">Mean {item.mean} · Spread {item.spread}</span>
                <span
                  className={`font-medium ${
                    item.flag === 'Well-Calibrated'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {item.flag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================
          3. EXTERNAL AUDIT OUTCOME BENCHMARKS & METHODOLOGY CHANGE LOG
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <FileCheck2 className="w-4 h-4 text-[#00205b]" />
            Pilot Validation vs. Independent External Audit Findings (Demonstration Cohort)
          </h2>
          <p className="text-slate-500 mt-0.5">
            Tracks empirical correlation between GRAM recommendations and actual external CPA/ISO registrar outcomes.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                <th className="py-2 pr-3">Pilot Cohort</th>
                <th className="py-2 px-2">Framework</th>
                <th className="py-2 px-2 text-right">GRAM GRI</th>
                <th className="py-2 px-2">GRAM Recommendation</th>
                <th className="py-2 px-2">External Audit Outcome</th>
                <th className="py-2 pl-2">Calibration Observation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {EXTERNAL_AUDIT_BENCHMARKS.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">{b.clientAlias}</td>
                  <td className="py-2.5 px-2 font-mono text-[#00205b]">{b.frameworkCode}</td>
                  <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums">
                    {b.gramGriScore}%
                  </td>
                  <td className="py-2.5 px-2 text-slate-700">{b.gramRecommendation}</td>
                  <td className="py-2.5 px-2 font-mono font-semibold text-slate-800">
                    {b.externalAuditOutcome.replace(/_/g, ' ')} ({b.majorFindingsCount}M / {b.minorFindingsCount}m)
                  </td>
                  <td className="py-2.5 pl-2 text-slate-600">{b.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Methodology Change Log */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <History className="w-4 h-4 text-[#00205b]" />
          Documented Methodology Change Log
        </h2>
        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {methodologyChangeLog.map((entry) => (
            <div key={entry.id} className="py-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span className="font-bold text-[#00205b]">{entry.version}</span>
                <span className="text-slate-500">
                  {entry.author} · {entry.timestamp.slice(0, 10)}
                </span>
              </div>
              <p className="text-slate-800 font-medium">{entry.summary}</p>
              <p className="text-slate-500">{entry.impactNote}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
