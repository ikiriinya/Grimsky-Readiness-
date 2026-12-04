// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Methodological Transparency
// Component: MethodologyTransparencyView.tsx
// Covers Spec Section 15 + Attached Interactive Scoring Demonstration & Architecture:
// - Hierarchical Assessment Architecture diagram
// - Interactive Scoring Simulator (6 sliders + completeness/assurance + 4 gates + radar)
// - Live Score Calculation Inspector for the active organization
// - Complete rubrics, weighting rules, missing-data treatment & legal disclaimer
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';
import {
  ArrowUp,
  ShieldCheck,
  Calculator,
  RotateCcw,
  CheckCircle2,
  Circle,
  Info,
  BookOpen,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import {
  GRAM_DIMENSION_DEFINITIONS,
  classifyReadinessMaturity,
} from '../../engine/gramScoringEngine';
import { GramDimensionId } from '../../types/gram';

interface SimState {
  scores: Record<GramDimensionId, number>;
  completeness: number;
  assurance: number;
  gates: {
    regulatory: boolean;
    criticalControls: boolean;
    effectivenessTesting: boolean;
    residualRisks: boolean;
  };
}

const DEFAULT_SIM: SimState = {
  scores: {
    CONTROL_IMPLEMENTATION: 92,
    EVIDENCE_ASSURANCE: 65,
    OPERATIONAL_EFFECTIVENESS: 78,
    RISK_MANAGEMENT: 55,
    INSTITUTIONAL_MATURITY: 72,
    REGULATORY_COVERAGE: 85,
  },
  completeness: 96,
  assurance: 85,
  gates: {
    regulatory: true,
    criticalControls: false,
    effectivenessTesting: false,
    residualRisks: true,
  },
};

export const MethodologyTransparencyView: React.FC = () => {
  const { activeAssessment, evaluation, methodologyConfig } = useGramAssessment();
  const [sim, setSim] = useState<SimState>(DEFAULT_SIM);

  // Live simulation calculations using exact GRAM default weights
  const simResult = useMemo(() => {
    const w = methodologyConfig.weights;
    const rawGri =
      (w.CONTROL_IMPLEMENTATION / 100) * sim.scores.CONTROL_IMPLEMENTATION +
      (w.EVIDENCE_ASSURANCE / 100) * sim.scores.EVIDENCE_ASSURANCE +
      (w.OPERATIONAL_EFFECTIVENESS / 100) * sim.scores.OPERATIONAL_EFFECTIVENESS +
      (w.RISK_MANAGEMENT / 100) * sim.scores.RISK_MANAGEMENT +
      (w.INSTITUTIONAL_MATURITY / 100) * sim.scores.INSTITUTIONAL_MATURITY +
      (w.REGULATORY_COVERAGE / 100) * sim.scores.REGULATORY_COVERAGE;

    const gri = Math.round(rawGri * 10) / 10;
    const insufficient = sim.completeness < methodologyConfig.minCompletenessThreshold;
    const maturity = classifyReadinessMaturity(insufficient ? null : gri, insufficient);

    const unresolvedGates = Object.values(sim.gates).filter((v) => !v).length;
    const minDim = Math.min(...Object.values(sim.scores));

    let recommendation = 'Recommended for independent audit or external review';
    let recTone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate' = 'emerald';
    let detail = 'All illustrative eligibility criteria and mandatory gates satisfied.';

    if (insufficient) {
      recommendation = 'Assessment incomplete';
      recTone = 'slate';
      detail = `Completeness (${sim.completeness}%) is below the ${methodologyConfig.minCompletenessThreshold}% floor.`;
    } else if (unresolvedGates > 0) {
      recommendation = 'Significant remediation required';
      recTone = 'rose';
      detail = `${unresolvedGates} unresolved mandatory readiness gate${unresolvedGates > 1 ? 's' : ''}`;
    } else if (gri < 60 || minDim < 50) {
      recommendation = 'Significant remediation required';
      recTone = 'rose';
      detail = `Lowest dimension (${minDim}%) or GRI (${gri}%) below critical baseline.`;
    } else if (gri < 85 || minDim < 70 || sim.completeness < 100) {
      recommendation = 'Preparing for review';
      recTone = 'amber';
      detail = 'Requires aggregate ≥85%, each dimension ≥70%, and 100% completeness.';
    } else if (sim.assurance < 90) {
      recommendation = 'Ready for advisor validation';
      recTone = 'blue';
      detail = `Assurance (${sim.assurance}%) below 90% independent verification target.`;
    }

    const radarData = GRAM_DIMENSION_DEFINITIONS.map((d) => ({
      subject: d.shortName,
      score: sim.scores[d.id],
    }));

    return { gri, insufficient, maturity, unresolvedGates, recommendation, recTone, detail, radarData };
  }, [sim, methodologyConfig]);

  const applyPresetHighWithFail = () => {
    setSim({
      scores: {
        CONTROL_IMPLEMENTATION: 96,
        EVIDENCE_ASSURANCE: 91,
        OPERATIONAL_EFFECTIVENESS: 89,
        RISK_MANAGEMENT: 88,
        INSTITUTIONAL_MATURITY: 90,
        REGULATORY_COVERAGE: 94,
      },
      completeness: 100,
      assurance: 95,
      gates: {
        regulatory: true,
        criticalControls: false, // 1 critical failure blocks even a 91.8% High Readiness score!
        effectivenessTesting: true,
        residualRisks: true,
      },
    });
  };

  const applyPresetValidated = () => {
    setSim({
      scores: {
        CONTROL_IMPLEMENTATION: 94,
        EVIDENCE_ASSURANCE: 92,
        OPERATIONAL_EFFECTIVENESS: 88,
        RISK_MANAGEMENT: 86,
        INSTITUTIONAL_MATURITY: 85,
        REGULATORY_COVERAGE: 92,
      },
      completeness: 100,
      assurance: 94,
      gates: {
        regulatory: true,
        criticalControls: true,
        effectivenessTesting: true,
        residualRisks: true,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-[#00205b]">Methodological Transparency</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{methodologyConfig.version}</span>
          <span aria-hidden="true">·</span>
          <span>Authored by Caroline Ikiriinya</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          How Grimsky Readiness Is Calculated
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Grimsky separates its <strong className="text-slate-900">five operational product modules</strong> (where teams manage assessments, risks, governance, assurance, and external trust) from its <strong className="text-slate-900">six analytical readiness dimensions</strong> calculated centrally by the Grimsky Readiness Engine (GRE).
        </p>
      </div>

      {/* Central Readiness Engine & Integrated Modular Product Architecture Diagram */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Central Readiness Engine & Integrated Product Architecture
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            One assessment methodology, one authoritative scoring engine, and one shared organizational data infrastructure across all five modules.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
          {/* Central Intelligence Layer */}
          <div className="rounded-xl bg-[#00205b] text-white p-5 space-y-4">
            <div className="text-center space-y-1">
              <div className="text-[11px] font-mono tracking-wider text-blue-300 uppercase">
                Central Intelligence Layer
              </div>
              <div className="text-lg font-bold tracking-tight">Grimsky Readiness Engine</div>
              <div className="text-xs text-blue-200">
                One assessment methodology. One scoring engine. One organizational readiness profile.
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
              {GRAM_DIMENSION_DEFINITIONS.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg bg-white/10 border border-white/15 px-3 py-2.5 text-center"
                >
                  <div className="text-xs font-semibold text-white">{d.name}</div>
                  <div className="text-[11px] font-mono text-blue-200 mt-0.5">
                    Weight {methodologyConfig.weights[d.id]}%
                  </div>
                </div>
              ))}
            </div>
            <div className="text-center text-[11px] text-blue-200 pt-2 border-t border-white/10 font-mono">
              Scoring · Criticality · Mandatory Readiness Gates · Explainable Recommendations
            </div>
          </div>

          {/* 5 Product Modules */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { name: 'Assess', sub: 'D1 & D6 · Obligations & Controls' },
              { name: 'Risk', sub: 'D4 · Enterprise & Vendor Risk' },
              { name: 'Govern', sub: 'D5 · Policies & 8 Domains' },
              { name: 'Assurance', sub: 'D2 & D3 · Evidence & Testing' },
              { name: 'Trust', sub: 'Approved External Disclosures' },
            ].map((mod) => (
              <div
                key={mod.name}
                className="rounded-lg bg-white border border-slate-200 p-3 text-center space-y-1"
              >
                <div className="text-[11px] text-slate-500">Grimsky</div>
                <div className="text-sm font-bold text-[#00205b]">{mod.name}</div>
                <div className="text-[11px] text-slate-500 leading-snug">{mod.sub}</div>
              </div>
            ))}
          </div>

          {/* Shared Organizational Data Infrastructure */}
          <div className="rounded-lg bg-white border border-slate-200 p-3.5 text-center space-y-1">
            <div className="text-xs font-bold text-slate-900">
              Shared Organizational Data Infrastructure
            </div>
            <div className="text-[11px] text-slate-500">
              Controls · Obligations · Evidence · Risks · Policies · Employees · Assessment Observations · History
            </div>
          </div>

          {/* 3 Experience Surfaces */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center text-xs font-semibold text-slate-800">
            <div className="rounded-lg bg-white border border-slate-200 py-2.5 px-3">
              Client Workspace
            </div>
            <div className="rounded-lg bg-white border border-slate-200 py-2.5 px-3">
              Advisor Console
            </div>
            <div className="rounded-lg bg-white border border-slate-200 py-2.5 px-3">
              Auditor Portal
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          INTERACTIVE SCORING DEMONSTRATION (MATCHING REFERENCE ARCHITECTURE)
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Interactive Scoring Demonstration
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Explore the relationship between the six dimensions, aggregate GRI, completeness, assurance, and why mandatory readiness gates remain non-compensatory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={applyPresetHighWithFail}
              className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Test high score with critical failure
            </button>
            <button
              onClick={applyPresetValidated}
              className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Test validated profile
            </button>
            <button
              onClick={() => setSim(DEFAULT_SIM)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Radar & Headline Output */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-xs text-slate-500">Grimsky Readiness Index</div>
                <div className="text-3xl font-bold text-[#00205b] font-mono tabular-nums mt-1">
                  {simResult.insufficient ? 'Insufficient' : `${simResult.gri.toFixed(1)}%`}
                </div>
                <div className="text-xs font-semibold text-slate-700 mt-0.5">
                  {simResult.maturity}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Preparation recommendation</div>
                <div
                  className={`text-sm font-bold mt-1.5 leading-snug ${
                    simResult.recTone === 'emerald'
                      ? 'text-emerald-700'
                      : simResult.recTone === 'rose'
                      ? 'text-rose-700'
                      : simResult.recTone === 'amber'
                      ? 'text-amber-700'
                      : simResult.recTone === 'blue'
                      ? 'text-[#00205b]'
                      : 'text-slate-700'
                  }`}
                >
                  {simResult.recommendation}
                </div>
                <div className="text-xs text-slate-600 mt-1">{simResult.detail}</div>
              </div>
            </div>

            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={simResult.radarData}>
                  <PolarGrid stroke="#cbd5e1" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: '#1e293b', fontSize: 12, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, 100]}
                    tick={{ fill: '#94a3b8', fontSize: 10 }}
                    tickCount={5}
                  />
                  <Radar
                    name="Simulated Profile"
                    dataKey="score"
                    stroke="#00205b"
                    strokeWidth={2.5}
                    fill="#00205b"
                    fillOpacity={0.22}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Mandatory Readiness Gates Checkboxes */}
            <div className="p-4 rounded-xl border border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Mandatory readiness gates</h3>
                <p className="text-xs text-slate-500">Check each condition to mark it as passed.</p>
              </div>
              <div className="space-y-2">
                {(
                  [
                    ['regulatory', 'Mandatory regulatory requirements addressed'],
                    ['criticalControls', 'Critical controls verified'],
                    ['effectivenessTesting', 'Mandatory effectiveness testing completed'],
                    ['residualRisks', 'Unacceptable residual risks resolved'],
                  ] as [keyof SimState['gates'], string][]
                ).map(([key, label]) => {
                  const passed = sim.gates[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setSim((prev) => ({
                          ...prev,
                          gates: { ...prev.gates, [key]: !prev.gates[key] },
                        }))
                      }
                      className="w-full text-left flex items-center gap-2.5 py-1.5 text-xs font-medium text-slate-800 hover:text-[#00205b] transition-colors"
                    >
                      {passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#00205b] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
                Demonstration only. Illustrative eligibility thresholds: aggregate ≥85%, each dimension ≥70%, completeness 100%, assurance ≥90%, and all mandatory gates passed. These thresholds require framework-specific validation.
              </p>
            </div>
          </div>

          {/* Right: Sliders */}
          <div className="lg:col-span-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Adjust dimension scores</h3>
            <div className="space-y-3.5">
              {GRAM_DIMENSION_DEFINITIONS.map((d) => (
                <div key={d.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`sim-${d.id}`} className="font-medium text-slate-800">
                      {d.name} ({methodologyConfig.weights[d.id]}% weight)
                    </label>
                    <span className="font-mono font-bold text-[#00205b] tabular-nums">
                      {sim.scores[d.id]}%
                    </span>
                  </div>
                  <input
                    id={`sim-${d.id}`}
                    type="range"
                    min={0}
                    max={100}
                    value={sim.scores[d.id]}
                    onChange={(e) =>
                      setSim((prev) => ({
                        ...prev,
                        scores: { ...prev.scores, [d.id]: Number(e.target.value) },
                      }))
                    }
                    className="w-full accent-[#00205b] cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-completeness" className="font-medium text-slate-800">
                    Assessment completeness
                  </label>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {sim.completeness}%
                  </span>
                </div>
                <input
                  id="sim-completeness"
                  type="range"
                  min={0}
                  max={100}
                  value={sim.completeness}
                  onChange={(e) =>
                    setSim((prev) => ({ ...prev, completeness: Number(e.target.value) }))
                  }
                  className="w-full accent-[#00205b] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-assurance" className="font-medium text-slate-800">
                    Assessment assurance
                  </label>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {sim.assurance}%
                  </span>
                </div>
                <input
                  id="sim-assurance"
                  type="range"
                  min={0}
                  max={100}
                  value={sim.assurance}
                  onChange={(e) =>
                    setSim((prev) => ({ ...prev, assurance: Number(e.target.value) }))
                  }
                  className="w-full accent-teal-700 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          HIERARCHICAL UNDERLYING ASSESSMENT ARCHITECTURE DIAGRAM
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Hierarchical Underlying Assessment Architecture
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every aggregate score is deterministically traceable down to underlying indicators, framework controls, and verified evidence records.
          </p>
        </div>

        <div className="max-w-3xl mx-auto space-y-2 text-center">
          <div className="bg-[#00205b] text-white rounded-lg p-4">
            <div className="text-sm font-bold">Grimsky Readiness Index (GRI)</div>
            <div className="text-xs text-blue-200 mt-0.5">
              Aggregate organizational assessment · Weighted sum of 6 independent dimensions
            </div>
          </div>

          <div className="flex justify-center text-slate-400">
            <ArrowUp className="w-4 h-4" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {GRAM_DIMENSION_DEFINITIONS.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                <div className="font-semibold text-slate-900">{d.shortName}</div>
                <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                  Weight {methodologyConfig.weights[d.id]}%
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-center text-slate-400">
            <ArrowUp className="w-4 h-4" />
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-900">Assessment domains and indicators</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Measurable criteria, 0–4 scoring rubrics, and criticality weights (Critical 4, High 3, Moderate 2, Low 1)
            </div>
          </div>

          <div className="flex justify-center text-slate-400">
            <ArrowUp className="w-4 h-4" />
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-900">Controls and regulatory obligations</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Framework-specific and shared requirements (deduplicated at enterprise level)
            </div>
          </div>

          <div className="flex justify-center text-slate-400">
            <ArrowUp className="w-4 h-4" />
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-900">Evidence and assessment observations</div>
            <div className="text-xs text-slate-500 mt-0.5">
              S3 documents, live telemetry checks, operational tests, risk register records, and advisor verification
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 mt-3 text-left flex items-start gap-3 p-4 rounded-lg bg-slate-900 text-white">
            <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold">Independent Readiness Decision Engine</div>
              <div className="text-xs text-slate-300 mt-0.5">
                Mandatory readiness gates, unacceptable residual risks, completeness floor, and advisor validation determine the final preparation recommendation independently of aggregate GRI.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          LIVE CALCULATION INSPECTOR FOR ACTIVE ORGANIZATION
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#00205b]" />
          <h2 className="text-base font-bold text-slate-900">
            Live Calculation Trace — {activeAssessment.organizationName}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                <th className="py-2 pr-3">Dimension</th>
                <th className="py-2 px-2 text-right">Numerator (Σ W×S)</th>
                <th className="py-2 px-2 text-right">Denominator (Σ W×4)</th>
                <th className="py-2 px-2 text-right">Dim Score</th>
                <th className="py-2 px-2 text-right">Weight</th>
                <th className="py-2 pl-2 text-right">GRI Contribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {evaluation.dimensionList.map((d) => {
                const contrib =
                  d.score !== null ? Math.round(((d.weight / 100) * d.score) * 100) / 100 : null;
                return (
                  <tr key={d.dimensionId}>
                    <td className="py-2.5 pr-3 font-sans font-medium text-slate-900">{d.name}</td>
                    <td className="py-2.5 px-2 text-right text-slate-700">{d.weightedScoreSum}</td>
                    <td className="py-2.5 px-2 text-right text-slate-700">
                      {d.maxPossibleWeightedScore}
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-[#00205b]">
                      {d.score !== null ? `${d.score.toFixed(1)}%` : 'Insufficient'}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-600">{d.weight}%</td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-slate-900">
                      {contrib !== null ? `+${contrib.toFixed(2)}` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================
          METHODOLOGY RULES, MATURITY TIERS & LIMITATIONS DISCLAIMER
      ======================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-900">
            Two-Part Readiness Classification System
          </h3>
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {[
              ['0–39%', 'Foundational', 'Initial controls; significant structural and evidence gaps.'],
              ['40–59%', 'Developing', 'Core policies emerging; inconsistent operational evidence.'],
              ['60–79%', 'Established', 'Structured compliance program; targeted remediation needed.'],
              ['80–89%', 'Advanced', 'Strong multidimensional maturity; nearing audit validation.'],
              ['90–100%', 'High readiness', 'Comprehensive implementation, assurance, and operational rigor.'],
            ].map(([range, tier, desc]) => (
              <div key={tier} className="py-2 flex items-start gap-3">
                <span className="font-mono font-bold text-[#00205b] w-14 shrink-0">{range}</span>
                <div>
                  <span className="font-semibold text-slate-900">{tier}: </span>
                  <span className="text-slate-600">{desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 text-xs leading-relaxed text-slate-700">
          <h3 className="text-sm font-bold text-slate-900">
            Key Rules & Methodological Limitations
          </h3>
          <ul className="list-disc list-inside space-y-1.5">
            <li>
              <strong>Treatment of Missing Data:</strong> Unassessed indicators are never counted as implemented or silently excluded; completeness below {methodologyConfig.minCompletenessThreshold}% triggers "Insufficient assessment data".
            </li>
            <li>
              <strong>Applicability Exclusions:</strong> Not-applicable controls leave the denominator only after documented justification and formal Grimsky Advisor approval.
            </li>
            <li>
              <strong>Assessment Assurance:</strong> Measures the proportion of assessed indicators verified by authorized reviewers—it is NOT a statistical probability or confidence interval.
            </li>
            <li>
              <strong>Framework Independence:</strong> Satisfying one framework never automatically establishes compliance with another; shared controls are deduplicated at enterprise level.
            </li>
            <li>
              <strong>Legal & Audit Disclaimer:</strong> The Grimsky Readiness Assessment Methodology is an organizational assessment instrument and does not constitute legal advice, regulatory determination, certification, or independent external attestation.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
