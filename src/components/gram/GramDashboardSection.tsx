// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Multidimensional Dashboard
// Component: GramDashboardSection.tsx
// Covers Spec Sections 6, 7, 8 (A–E), 11, and 12 with live scoring integration.
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ChevronRight,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Table2,
  Radar as RadarIcon,
  Layers,
  Globe,
  Info,
  Sliders,
  Filter,
} from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { GramDimensionId, RemediationHorizon } from '../../types/gram';
import { GRAM_DIMENSION_DEFINITIONS } from '../../engine/gramScoringEngine';

interface GramDashboardSectionProps {
  onOpenDimension: (dimensionId: GramDimensionId) => void;
  onOpenMethodology: () => void;
  onOpenAdvisorWorkspace: () => void;
  onOpenCalibration: () => void;
}

export const GramDashboardSection: React.FC<GramDashboardSectionProps> = ({
  onOpenDimension,
  onOpenMethodology,
  onOpenAdvisorWorkspace,
  onOpenCalibration,
}) => {
  const {
    scenarios,
    activeScenarioKey,
    switchScenario,
    activeAssessment,
    activeScope,
    setActiveScope,
    methodologyConfig,
    evaluation,
    enterpriseEvaluation,
  } = useGramAssessment();

  // Radar controls
  const [radarViewMode, setRadarViewMode] = useState<'CHART' | 'TABLE'>('CHART');
  const [showPreviousOverlay, setShowPreviousOverlay] = useState(true);
  const [showTargetOverlay, setShowTargetOverlay] = useState(true);

  // Longitudinal progression controls
  const [progressionMetric, setProgressionMetric] = useState<'GRI' | GramDimensionId>('GRI');

  // Remediation horizon filter
  const [remediationFilter, setRemediationFilter] = useState<'ALL' | RemediationHorizon>('ALL');

  // Radar dataset derived directly from live scoring engine
  const radarData = useMemo(() => {
    return evaluation.dimensionList.map((dim) => ({
      dimensionId: dim.dimensionId,
      subject: dim.shortName,
      fullName: dim.name,
      current: dim.score ?? 0,
      previous: dim.previousScore ?? 0,
      target: activeAssessment.targetProfile[dim.dimensionId] ?? 85,
      weight: dim.weight,
      completeness: dim.completenessPercent,
    }));
  }, [evaluation.dimensionList, activeAssessment.targetProfile]);

  // Longitudinal progression dataset combining historical snapshots + live current assessment
  const progressionData = useMemo(() => {
    const historyPoints = activeAssessment.historicalSnapshots.map((snap) => {
      const value =
        progressionMetric === 'GRI'
          ? snap.isLegacyScore
            ? null
            : snap.griScore
          : snap.dimensionScores[progressionMetric] ?? null;
      return {
        period: snap.periodLabel,
        date: snap.date,
        methodology: snap.methodologyVersion,
        isLegacy: snap.isLegacyScore,
        legacyScore: snap.legacyPercentScore ?? null,
        score: value,
        completeness: snap.completenessPercent,
        assurance: snap.assurancePercent,
        note: snap.comparabilityBreakNote,
      };
    });

    const currentVal =
      progressionMetric === 'GRI'
        ? evaluation.griScore
        : evaluation.dimensions[progressionMetric].score;

    historyPoints.push({
      period: 'Current (Live)',
      date: activeAssessment.lastAssessmentDate,
      methodology: methodologyConfig.version,
      isLegacy: false,
      legacyScore: null,
      score: currentVal,
      completeness: evaluation.completenessPercent,
      assurance: evaluation.assurancePercent,
      note: 'Active live GRAM multidimensional calculation.',
    });

    return historyPoints;
  }, [activeAssessment, evaluation, methodologyConfig.version, progressionMetric]);

  const filteredRemediation = useMemo(() => {
    if (remediationFilter === 'ALL') return evaluation.remediationPlan;
    return evaluation.remediationPlan.filter((item) => item.horizon === remediationFilter);
  }, [evaluation.remediationPlan, remediationFilter]);

  const recommendationTone = (rec: string) => {
    switch (rec) {
      case 'Recommended for independent audit or external review':
        return { text: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', dot: 'text-emerald-600' };
      case 'Ready for advisor validation':
        return { text: 'text-blue-800', bg: 'bg-blue-50 border-blue-200', dot: 'text-blue-700' };
      case 'Preparing for review':
        return { text: 'text-amber-800', bg: 'bg-amber-50 border-amber-200', dot: 'text-amber-600' };
      case 'Assessment incomplete':
        return { text: 'text-slate-700', bg: 'bg-slate-100 border-slate-300', dot: 'text-slate-600' };
      default:
        return { text: 'text-rose-800', bg: 'bg-rose-50 border-rose-200', dot: 'text-rose-600' };
    }
  };

  const recStyle = recommendationTone(evaluation.recommendation);

  return (
    <div className="space-y-6">
      {/* Demonstration Scenario & Scope Selector Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#00205b]">Grimsky Readiness Assessment Methodology (GRAM)</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700">{methodologyConfig.version}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium">Demonstration Data Active</span>
            </div>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              {activeAssessment.scenarioDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onOpenMethodology}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#00205b] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              How readiness is calculated
            </button>
            <button
              onClick={onOpenAdvisorWorkspace}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg transition-colors whitespace-nowrap"
            >
              Advisor Review Queue
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scenario Switcher & Scope Filter Row */}
        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Demonstration Scenarios */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1.5">Demo Scenario:</span>
            {Object.values(scenarios).map((sc) => {
              const active = sc.scenarioKey === activeScenarioKey;
              return (
                <button
                  key={sc.scenarioKey}
                  onClick={() => switchScenario(sc.scenarioKey)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#00205b] text-white border-[#00205b]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {sc.scenarioLabel.split(' (')[0]}
                </button>
              );
            })}
          </div>

          {/* Enterprise vs Framework vs Jurisdiction Scope Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <label htmlFor="gram-scope-select" className="text-xs font-medium text-slate-500">
              Profile Scope:
            </label>
            <select
              id="gram-scope-select"
              value={activeScope}
              onChange={(e) => setActiveScope(e.target.value)}
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#00205b]/20"
            >
              <option value="ENTERPRISE">Enterprise-Wide Profile (Deduplicated)</option>
              <optgroup label="Framework-Specific Profiles">
                {activeAssessment.activeFrameworks.map((fw) => (
                  <option key={fw} value={fw}>
                    Framework: {fw}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Jurisdiction-Specific Profiles">
                {activeAssessment.jurisdictions.map((jur) => (
                  <option key={jur} value={`JURISDICTION:${jur}`}>
                    Jurisdiction: {jur}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>
      </div>

      {/* ========================================================================
          SECTION A: EXECUTIVE READINESS OVERVIEW (3 Independent Headline Indicators + Recommendation)
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{activeAssessment.organizationName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeScope === 'ENTERPRISE' ? 'Enterprise-Wide Profile' : activeScope}</span>
              <span aria-hidden="true">·</span>
              <span>Last assessed {activeAssessment.lastAssessmentDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{evaluation.methodologyVersion}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Multidimensional Executive Readiness Overview
            </h2>
          </div>

          {/* Non-Compensatory Preparation Recommendation Box */}
          <div className={`px-4 py-3 rounded-lg border ${recStyle.bg} max-w-md`}>
            <div className="text-[11px] font-medium text-slate-600">
              Audit / Compliance Preparation Recommendation
            </div>
            <div className={`text-sm font-bold mt-0.5 ${recStyle.text}`}>
              {evaluation.recommendation}
            </div>
            <div className="text-xs text-slate-600 mt-1 leading-snug">
              {evaluation.recommendationReasons[0]}
            </div>
          </div>
        </div>

        {/* 4 Independent Headline KPIs (Strict separation of Readiness, Completeness, Assurance, Blockers) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* 1. Grimsky Readiness Index */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500">Grimsky Readiness Index (GRI)</div>
            {evaluation.isInsufficientData || evaluation.griScore === null ? (
              <div>
                <div className="text-xl font-bold text-slate-800 tracking-tight">
                  Insufficient assessment data
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Completeness ({evaluation.completenessPercent}%) is below the {methodologyConfig.minCompletenessThreshold}% floor.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl font-bold text-[#00205b] font-mono tabular-nums">
                    {evaluation.griScore.toFixed(1)}%
                  </span>
                  <span className="text-sm font-semibold text-slate-800">
                    {evaluation.maturityTier}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
                  <div
                    className="bg-[#00205b] h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, evaluation.griScore)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  {evaluation.isProvisional
                    ? 'Provisional score · Pending full verification'
                    : 'Weighted 6-dimension aggregate score'}
                </p>
              </div>
            )}
          </div>

          {/* 2. Assessment Completeness */}
          <div className="space-y-2 border-t sm:border-t-0 sm:border-l border-slate-100 pt-4 sm:pt-0 sm:pl-6">
            <div className="text-xs font-medium text-slate-500">Assessment Completeness</div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {evaluation.completenessPercent}%
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {evaluation.assessedIndicators}/{evaluation.totalApplicableIndicators} indicators
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  evaluation.completenessPercent >= methodologyConfig.auditReadyCompletenessThreshold
                    ? 'bg-emerald-600'
                    : evaluation.completenessPercent >= methodologyConfig.minCompletenessThreshold
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
                }`}
                style={{ width: `${evaluation.completenessPercent}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              {evaluation.unassessedIndicators} unassessed · {evaluation.excludedApprovedCount} approved N/A
            </p>
          </div>

          {/* 3. Assessment Assurance */}
          <div className="space-y-2 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6">
            <div className="text-xs font-medium text-slate-500">Assessment Assurance</div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {evaluation.assurancePercent}%
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {evaluation.verifiedIndicators}/{evaluation.assessedIndicators} verified
              </span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  evaluation.assurancePercent >= methodologyConfig.auditReadyAssuranceThreshold
                    ? 'bg-teal-600'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${evaluation.assurancePercent}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              Proportion of assessed indicators advisor-verified
            </p>
          </div>

          {/* 4. Critical Readiness Blockers */}
          <div className="space-y-2 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6">
            <div className="text-xs font-medium text-slate-500">Mandatory Readiness Gates</div>
            <div className="flex items-baseline gap-2">
              <span
                className={`text-3xl font-bold font-mono tabular-nums ${
                  evaluation.criticalBlockers.length > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {evaluation.criticalBlockers.length}
              </span>
              <span className="text-xs font-medium text-slate-600">
                {evaluation.criticalBlockers.length === 1 ? 'Active Blocker' : 'Active Blockers'}
              </span>
            </div>
            <p className="text-xs text-slate-600 pt-1">
              {evaluation.passedGates.length} passed · {evaluation.criticalBlockers.filter((g) => g.status === 'FAILED').length} failed · {evaluation.pendingGates.length} pending
            </p>
            <p className="text-xs text-slate-500">
              Non-compensatory: failed gates always block audit readiness
            </p>
          </div>
        </div>

        {/* Legal & Methodological Disclaimer Strip */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              A Grimsky readiness recommendation is an organizational preparation indicator and does not constitute legal compliance, certification, or independent attestation.
            </span>
          </div>
          <button
            onClick={onOpenCalibration}
            className="text-xs font-semibold text-[#00205b] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Sliders className="w-3.5 h-3.5" />
            Calibration & Weights
          </button>
        </div>
      </div>

      {/* ========================================================================
          SECTION B & D: SIX-AXIS RADAR CHART + CRITICAL BLOCKERS PANEL
      ======================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* B. Six-Axis Readiness Radar Chart */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Six-Dimension Readiness Profile</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare live dimension performance against prior period and target readiness profile.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
              <button
                onClick={() => setRadarViewMode('CHART')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  radarViewMode === 'CHART'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RadarIcon className="w-3.5 h-3.5" />
                Radar
              </button>
              <button
                onClick={() => setRadarViewMode('TABLE')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  radarViewMode === 'TABLE'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Accessible Table
              </button>
            </div>
          </div>

          {radarViewMode === 'CHART' ? (
            <>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mb-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                  <span className="w-3 h-0.5 bg-[#00205b] inline-block" />
                  Current Assessment
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showPreviousOverlay}
                    onChange={(e) => setShowPreviousOverlay(e.target.checked)}
                    className="rounded border-slate-300 text-[#00205b]"
                  />
                  Previous Period
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showTargetOverlay}
                    onChange={(e) => setShowTargetOverlay(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  Target Profile
                </label>
              </div>

              <div className="h-[310px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                    <PolarGrid stroke="#e2e8f0" />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    />
                    <PolarRadiusAxis
                      angle={30}
                      domain={[0, 100]}
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      tickCount={5}
                    />
                    {showTargetOverlay && (
                      <Radar
                        name="Target Profile"
                        dataKey="target"
                        stroke="#0d9488"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        fill="#0d9488"
                        fillOpacity={0.05}
                      />
                    )}
                    {showPreviousOverlay && (
                      <Radar
                        name="Previous Period"
                        dataKey="previous"
                        stroke="#64748b"
                        strokeWidth={1.5}
                        strokeDasharray="3 3"
                        fill="#94a3b8"
                        fillOpacity={0.08}
                      />
                    )}
                    <Radar
                      name="Current Assessment"
                      dataKey="current"
                      stroke="#00205b"
                      strokeWidth={2.5}
                      fill="#00205b"
                      fillOpacity={0.18}
                    />
                    <RechartsTooltip
                      formatter={(value: any, name: any) => [`${value}%`, name]}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Accessible Numerical Summary Strip under Radar */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-3 border-t border-slate-100 text-center">
                {evaluation.dimensionList.map((d) => (
                  <button
                    key={d.dimensionId}
                    onClick={() => onOpenDimension(d.dimensionId)}
                    className="p-1.5 rounded hover:bg-slate-50 transition-colors"
                    title={`Open ${d.name} workspace`}
                  >
                    <div className="text-[11px] text-slate-500 truncate">{d.shortName}</div>
                    <div className="text-sm font-bold text-[#00205b] font-mono tabular-nums">
                      {d.score !== null ? `${d.score}%` : 'N/A'}
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2 pr-3">Dimension</th>
                    <th className="py-2 px-2 text-right">Weight</th>
                    <th className="py-2 px-2 text-right">Current</th>
                    <th className="py-2 px-2 text-right">Previous</th>
                    <th className="py-2 px-2 text-right">Target</th>
                    <th className="py-2 pl-2 text-right">Gap to Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {evaluation.dimensionList.map((d) => {
                    const target = activeAssessment.targetProfile[d.dimensionId] ?? 85;
                    const gap = d.score !== null ? Math.round((d.score - target) * 10) / 10 : null;
                    return (
                      <tr
                        key={d.dimensionId}
                        onClick={() => onOpenDimension(d.dimensionId)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 pr-3 font-sans font-medium text-slate-900">{d.name}</td>
                        <td className="py-2.5 px-2 text-right text-slate-600">{d.weight}%</td>
                        <td className="py-2.5 px-2 text-right font-bold text-[#00205b]">
                          {d.score !== null ? `${d.score}%` : 'Insufficient'}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-500">
                          {d.previousScore !== null ? `${d.previousScore}%` : '—'}
                        </td>
                        <td className="py-2.5 px-2 text-right text-teal-700">{target}%</td>
                        <td
                          className={`py-2.5 pl-2 text-right font-semibold ${
                            gap === null
                              ? 'text-slate-400'
                              : gap >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {gap === null ? '—' : `${gap >= 0 ? '+' : ''}${gap}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* D. Critical Blockers Panel (Unresolved Mandatory Readiness Gates) */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Critical Readiness Blockers (Mandatory Gates)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unresolved mandatory gates prevent an audit-prepared recommendation regardless of aggregate GRI.
                </p>
              </div>
              <button
                onClick={onOpenAdvisorWorkspace}
                className="text-xs font-semibold text-[#00205b] hover:underline whitespace-nowrap"
              >
                Manage Gates
              </button>
            </div>

            {evaluation.criticalBlockers.length === 0 ? (
              <div className="p-6 rounded-lg bg-emerald-50/60 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <div className="text-sm font-bold text-emerald-900">
                  All Mandatory Readiness Gates Passed
                </div>
                <p className="text-xs text-emerald-800 max-w-md mx-auto">
                  No critical compliance blockers are currently unresolved across the active scope ({evaluation.passedGates.length} gates verified).
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {evaluation.criticalBlockers.map((gate) => {
                  const isFailed = gate.status === 'FAILED';
                  return (
                    <div key={gate.id} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className={`font-bold ${
                                isFailed ? 'text-rose-700' : 'text-amber-700'
                              }`}
                            >
                              {isFailed ? 'FAILED GATE' : 'PENDING VERIFICATION'}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-mono font-semibold text-[#00205b]">
                              {gate.frameworkCode}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-mono text-slate-500">{gate.requirementRef}</span>
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 mt-1">
                            {gate.name}
                          </h4>
                        </div>
                        <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
                          Due {gate.dueDate}
                        </span>
                      </div>

                      {gate.failureReason && (
                        <p className="text-xs text-slate-700 leading-relaxed">
                          <span className="font-semibold text-slate-900">Reason: </span>
                          {gate.failureReason}
                        </p>
                      )}
                      <p className="text-xs text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-800">Implication: </span>
                        {gate.regulatoryImplication}
                      </p>
                      <p className="text-xs text-[#00205b] leading-relaxed">
                        <span className="font-semibold">Remediation: </span>
                        {gate.recommendedRemediation}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                        <span>Owner: {gate.assignedOwner}</span>
                        <span className="font-mono">
                          Verification: {gate.verificationStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 flex items-center justify-between text-xs text-slate-500">
            <span>
              {evaluation.passedGates.length} passed mandatory gate{evaluation.passedGates.length === 1 ? '' : 's'}
            </span>
            <span>Framework-specific enforcement enabled</span>
          </div>
        </div>
      </div>

      {/* ========================================================================
          SECTION C: SIX INTERACTIVE DIMENSION PERFORMANCE CARDS
      ======================================================================== */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Six Readiness Dimensions — Independent Performance
            </h3>
            <p className="text-xs text-slate-500">
              Click any dimension to inspect constituent indicators, 0–4 scoring rubrics, evidence provenance, and advisor history.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Total Weight: 100%
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {evaluation.dimensionList.map((dim) => {
            const delta = dim.delta;
            const isPositive = delta !== null && delta > 0;
            const isNegative = delta !== null && delta < 0;

            return (
              <button
                key={dim.dimensionId}
                onClick={() => onOpenDimension(dim.dimensionId)}
                className="text-left bg-white rounded-xl border border-slate-200 hover:border-[#00205b] p-5 flex flex-col justify-between space-y-4 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00205b]"
              >
                <div className="space-y-3 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 font-mono">
                        Weight {dim.weight}% · Completeness {dim.completenessPercent}%
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 group-hover:text-[#00205b] transition-colors mt-0.5">
                        {dim.name}
                      </h4>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#00205b] shrink-0 mt-1 transition-transform group-hover:translate-x-0.5" />
                  </div>

                  {/* Score & Previous Period Delta */}
                  <div className="flex items-baseline justify-between">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold text-[#00205b] font-mono tabular-nums">
                        {dim.score !== null ? `${dim.score.toFixed(1)}%` : 'Insufficient'}
                      </span>
                      {dim.previousScore !== null && (
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          Prev {dim.previousScore}%
                        </span>
                      )}
                    </div>

                    {delta !== null && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-xs font-mono font-semibold tabular-nums ${
                          isPositive
                            ? 'text-emerald-700'
                            : isNegative
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : isNegative ? (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        {delta > 0 ? `+${delta}` : delta}%
                      </span>
                    )}
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${
                        dim.score === null
                          ? 'bg-slate-300'
                          : dim.score >= 80
                          ? 'bg-emerald-600'
                          : dim.score >= 60
                          ? 'bg-[#00205b]'
                          : 'bg-rose-600'
                      }`}
                      style={{ width: `${dim.score ?? 0}%` }}
                    />
                  </div>
                </div>

                {/* Issues & Top Priority Action */}
                <div className="pt-3 border-t border-slate-100 space-y-1.5 w-full">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Assurance {dim.assurancePercent}%
                    </span>
                    <span
                      className={`font-medium ${
                        dim.outstandingIssuesCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {dim.outstandingIssuesCount} outstanding {dim.outstandingIssuesCount === 1 ? 'issue' : 'issues'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                    <span className="font-semibold text-slate-800">Next action: </span>
                    {dim.highestPriorityAction}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================
          SECTION E: LONGITUDINAL READINESS PROGRESSION
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Longitudinal Readiness Progression & Methodology Continuity
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks assessment performance across periods. Legacy v1.0 single-dimension percentages are explicitly labeled and never converted into fabricated historical dimension scores.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="progression-metric" className="text-xs font-medium text-slate-500">
              Metric:
            </label>
            <select
              id="progression-metric"
              value={progressionMetric}
              onChange={(e) => setProgressionMetric(e.target.value as any)}
              className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
            >
              <option value="GRI">Overall Grimsky Readiness Index (GRI)</option>
              {GRAM_DIMENSION_DEFINITIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  Dimension: {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={progressionData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="period" tick={{ fill: '#475569', fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} unit="%" />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#cbd5e1',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine
                y={methodologyConfig.auditReadyMinGri}
                stroke="#0d9488"
                strokeDasharray="4 4"
                label={{ value: `Target ${methodologyConfig.auditReadyMinGri}%`, position: 'insideTopRight', fill: '#0f766e', fontSize: 11 }}
              />
              <Line
                type="monotone"
                dataKey="score"
                name={progressionMetric === 'GRI' ? 'GRAM Readiness Index (%)' : `${progressionMetric} (%)`}
                stroke="#00205b"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#00205b' }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="assurance"
                name="Assessment Assurance (%)"
                stroke="#0d9488"
                strokeWidth={1.75}
                strokeDasharray="4 4"
                dot={{ r: 3, fill: '#0d9488' }}
              />
              {progressionMetric === 'GRI' && (
                <Line
                  type="monotone"
                  dataKey="legacyScore"
                  name="Legacy v1.0 Simple % (Non-Comparable)"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  dot={{ r: 5, fill: '#94a3b8' }}
                  connectNulls={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Methodology Change Comparability Callout */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
          {activeAssessment.historicalSnapshots.slice(0, 3).map((snap) => (
            <div key={snap.periodId} className="p-3 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-bold text-slate-800">{snap.periodLabel}</span>
                <span className={snap.isLegacyScore ? 'text-amber-700 font-semibold' : 'text-[#00205b]'}>
                  {snap.methodologyVersion}
                </span>
              </div>
              <p className="text-slate-600 leading-snug">
                {snap.comparabilityBreakNote || 'Comparable GRAM multidimensional snapshot.'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================================
          SECTION 12: FRAMEWORK-SPECIFIC READINESS PROFILES (DEDUPLICATED)
      ======================================================================== */}
      {activeScope === 'ENTERPRISE' && enterpriseEvaluation.frameworkProfiles.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Framework-Specific Readiness Profiles
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enterprise aggregation evaluates {enterpriseEvaluation.deduplicatedControlCount} unique controls once (avoiding double-counting across {enterpriseEvaluation.totalFrameworkMappingCount} framework clause mappings) while preserving independent framework obligations and gates.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
              {enterpriseEvaluation.frameworkProfiles.length} Active Frameworks
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 pr-4">Framework & Jurisdiction</th>
                  <th className="py-2.5 px-3 text-right">GRI Score</th>
                  <th className="py-2.5 px-3 text-right">Completeness</th>
                  <th className="py-2.5 px-3 text-right">Assurance</th>
                  <th className="py-2.5 px-3 text-right">Alignment (Full/Partial)</th>
                  <th className="py-2.5 px-3 text-right">Blocked Gates</th>
                  <th className="py-2.5 pl-3">Preparation Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enterpriseEvaluation.frameworkProfiles.map((fp) => (
                  <tr
                    key={fp.frameworkCode}
                    onClick={() => setActiveScope(fp.frameworkCode)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                    title={`Filter dashboard to ${fp.frameworkCode}`}
                  >
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900 flex items-center gap-2">
                        <span className="font-mono text-[#00205b]">{fp.frameworkCode}</span>
                        <span className="font-normal text-slate-600 truncate max-w-[200px]">
                          {fp.frameworkName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">{fp.jurisdiction}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[#00205b] tabular-nums">
                      {fp.griScore !== null ? `${fp.griScore.toFixed(1)}%` : 'Insufficient'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {fp.completenessPercent}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {fp.assurancePercent}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {fp.fullAlignmentCount}F / {fp.partialAlignmentCount}P
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          fp.failedGatesCount + fp.pendingGatesCount > 0
                            ? 'text-rose-700 font-bold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        {fp.failedGatesCount}F · {fp.pendingGatesCount}P
                      </span>
                    </td>
                    <td className="py-3 pl-3 font-medium text-slate-800">
                      {fp.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================
          SECTION 11: RISK-BASED PRIORITIZED REMEDIATION ENGINE
      ======================================================================== */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Risk-Based Prioritized Remediation Engine
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ordered by mandatory readiness gate status, control criticality, residual risk exposure, and regulatory deadlines—not simple checklist order.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { key: 'ALL', label: 'All Actions' },
                { key: 'IMMEDIATE_ACTION', label: 'Immediate' },
                { key: 'SHORT_TERM_REMEDIATION', label: 'Short-Term' },
                { key: 'MEDIUM_TERM_IMPROVEMENT', label: 'Medium-Term' },
                { key: 'LONG_TERM_INSTITUTIONAL', label: 'Long-Term' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setRemediationFilter(tab.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  remediationFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {filteredRemediation.slice(0, 6).map((item, idx) => (
            <div key={item.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-500">#{idx + 1}</span>
                  <span
                    className={`font-semibold ${
                      item.isMandatoryGateBlocker
                        ? 'text-rose-700'
                        : item.horizon === 'IMMEDIATE_ACTION'
                        ? 'text-rose-700'
                        : item.horizon === 'SHORT_TERM_REMEDIATION'
                        ? 'text-amber-700'
                        : 'text-[#00205b]'
                    }`}
                  >
                    {item.horizonLabel}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono text-slate-600">{item.dayWindow} Plan</span>
                  {item.isMandatoryGateBlocker && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-semibold text-rose-700">Mandatory Gate Blocker</span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-500">
                    Criticality: {item.criticality} · Residual Risk: {item.residualRiskScore}/25
                  </span>
                </div>

                <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{item.whyItMatters}</p>
                <p className="text-xs text-slate-800 leading-relaxed">
                  <span className="font-semibold text-[#00205b]">Action: </span>
                  {item.recommendedAction}
                </p>
              </div>

              <div className="lg:w-64 shrink-0 flex flex-col justify-between gap-2 text-xs border-t lg:border-t-0 lg:border-l border-slate-100 pt-2 lg:pt-0 lg:pl-4">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dimensions Affected:</span>
                    <span className="font-medium text-slate-800 text-right">
                      {item.dimensionIds
                        .map((id) => GRAM_DIMENSION_DEFINITIONS.find((d) => d.id === id)?.shortName)
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span className="text-slate-500 font-sans">Est. GRI Impact:</span>
                    <span className="font-semibold text-emerald-700">+{item.expectedGriLift}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Owner / Due:</span>
                    <span className="text-slate-800 font-mono">{item.dueDate}</span>
                  </div>
                </div>
                <button
                  onClick={() => onOpenDimension(item.dimensionIds[0])}
                  className="text-xs font-semibold text-[#00205b] hover:underline text-left inline-flex items-center gap-1"
                >
                  Open Dimension Workspace
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
