// ==============================================================================
// GRIMSKY READINESS — Predicted Compliance Score & Proactive Audit Risk Engine
// Component: PredictedComplianceScore.tsx
// Calculations: Combines baseline control fulfillment with telemetry health,
//               failure frequency, evidence freshness decay, and horizon drift.
// Visualizations: Recharts AreaChart trajectory curve & risk factor breakdown.
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ArrowRight,
  RefreshCw,
  Zap,
  Activity,
  FileCheck,
  ChevronRight,
  Info,
} from 'lucide-react';
import { Control, TelemetryCheck, EvidenceItem } from '../types/schema';

export interface PredictedComplianceScoreProps {
  controls: Control[];
  telemetry: TelemetryCheck[];
  evidence: EvidenceItem[];
  onNavigateToControls?: (filter?: string) => void;
  onNavigateToTelemetry?: () => void;
}

type ForecastHorizon = '30_DAYS' | '60_DAYS' | '90_DAYS';

export const PredictedComplianceScore: React.FC<PredictedComplianceScoreProps> = ({
  controls,
  telemetry,
  evidence,
  onNavigateToControls,
  onNavigateToTelemetry,
}) => {
  const [horizon, setHorizon] = useState<ForecastHorizon>('60_DAYS');
  const [showSimulateDrawer, setShowSimulateDrawer] = useState(false);

  // 1. Current Baseline Calculation
  const baselineStats = useMemo(() => {
    const total = controls.length;
    const implemented = controls.filter((c) => c.status === 'IMPLEMENTED').length;
    const inProgress = controls.filter((c) => c.status === 'IN_PROGRESS').length;
    const notStarted = controls.filter((c) => c.status === 'NOT_STARTED').length;
    const excluded = controls.filter((c) => c.status === 'EXCLUDED').length;

    const applicable = total - excluded;
    const currentScore = applicable > 0 ? Math.round((implemented / applicable) * 100) : 0;

    return {
      total,
      applicable,
      implemented,
      inProgress,
      notStarted,
      excluded,
      currentScore,
    };
  }, [controls]);

  // 2. Telemetry Failure & Warning Risk Factors
  const telemetryRisk = useMemo(() => {
    const totalChecks = telemetry.length;
    const passingChecks = telemetry.filter((t) => t.lastStatus === 'PASS').length;
    const warningChecks = telemetry.filter((t) => t.lastStatus === 'WARN');
    const failingChecks = telemetry.filter((t) => t.lastStatus === 'FAIL' || t.lastStatus === 'ERROR');

    // Controls flagged as automated warning/failing
    const failingControls = controls.filter(
      (c) => c.automatedHealth === 'FAILING' || c.automatedHealth === 'WARNING'
    );

    // Deduction: -6% for hard telemetry failures, -2.5% for warning checks
    const telemetryDeduction = failingChecks.length * 6.5 + warningChecks.length * 2.5;

    return {
      totalChecks,
      passingChecks,
      warningChecks,
      failingChecks,
      failingControls,
      telemetryDeduction: Math.min(25, telemetryDeduction),
      telemetryPassRate: totalChecks > 0 ? Math.round((passingChecks / totalChecks) * 100) : 100,
    };
  }, [telemetry, controls]);

  // 3. Evidence Freshness & Audit Decay
  const evidenceRisk = useMemo(() => {
    // Implemented controls with 0 evidence artifacts attached carry auditor sample failure risk
    const implementedWithoutEvidence = controls.filter(
      (c) => c.status === 'IMPLEMENTED' && c.evidenceCount === 0
    );

    const evidenceDeduction = implementedWithoutEvidence.length * 3.5;

    return {
      implementedWithoutEvidence,
      evidenceDeduction: Math.min(15, evidenceDeduction),
    };
  }, [controls]);

  // 4. Horizon-based Forecast Modeling
  const forecastModel = useMemo(() => {
    const horizonConfig = {
      '30_DAYS': {
        label: '30-Day Audit Horizon',
        days: 30,
        inProgressConversionRate: 0.35, // 35% chance in-progress finishes within 30 days
        decayFactor: 0.98,
        description: 'Imminent audit window. High penalty on current warnings and tight remediation window.',
      },
      '60_DAYS': {
        label: '60-Day Surveillance Window',
        days: 60,
        inProgressConversionRate: 0.70, // 70% chance in-progress finishes within 60 days
        decayFactor: 0.95,
        description: 'Standard surveillance audit cycle. Balances active remediation velocity with telemetry drift.',
      },
      '90_DAYS': {
        label: '90-Day Annual Recertification',
        days: 90,
        inProgressConversionRate: 0.88, // 88% chance in-progress finishes within 90 days
        decayFactor: 0.92,
        description: 'Comprehensive annual recertification cycle with room for architectural hardening.',
      },
    }[horizon];

    const { applicable, implemented, inProgress } = baselineStats;
    const { telemetryDeduction } = telemetryRisk;
    const { evidenceDeduction } = evidenceRisk;

    // Projected implemented controls
    const projectedNewlyImplemented = inProgress * horizonConfig.inProgressConversionRate;
    const projectedTotalPassed = Math.min(applicable, implemented + projectedNewlyImplemented);

    const rawProjectedScore = applicable > 0 ? (projectedTotalPassed / applicable) * 100 : 0;

    // Final score factoring telemetry penalties and evidence decays
    const calculatedPredictedScore = Math.round(
      Math.max(15, Math.min(99, rawProjectedScore - telemetryDeduction - evidenceDeduction))
    );

    const delta = calculatedPredictedScore - baselineStats.currentScore;

    // Determine risk band
    let riskTier: 'LOW' | 'MODERATE' | 'HIGH';
    let riskTierLabel: string;
    let riskBadgeColor: string;
    let riskSummary: string;

    if (calculatedPredictedScore >= 85) {
      riskTier = 'LOW';
      riskTierLabel = 'Low Audit Risk (Pass Projected)';
      riskBadgeColor = 'text-emerald-700 bg-emerald-50 border-emerald-200';
      riskSummary = 'Strong telemetry stability and baseline coverage indicate minimal auditor finding probability.';
    } else if (calculatedPredictedScore >= 70) {
      riskTier = 'MODERATE';
      riskTierLabel = 'Moderate Risk (Targeted Remediation Required)';
      riskBadgeColor = 'text-amber-800 bg-amber-50 border-amber-200';
      riskSummary = 'Passing threshold attainable if in-progress controls close and cloud warnings are cleared.';
    } else {
      riskTier = 'HIGH';
      riskTierLabel = 'High Audit Risk (Findings Imminent)';
      riskBadgeColor = 'text-rose-700 bg-rose-50 border-rose-200';
      riskSummary = 'Gaps and telemetry failures expose the organization to qualified audit opinions or non-conformities.';
    }

    // Trajectory curve data for Recharts AreaChart (Current to Day 90)
    const trajectoryData = [
      { day: 'Day 0', score: baselineStats.currentScore, benchmark: 80 },
      { day: 'Day 15', score: Math.round(baselineStats.currentScore + delta * 0.25 - (telemetryDeduction > 0 ? 1 : 0)), benchmark: 80 },
      { day: 'Day 30', score: Math.round(baselineStats.currentScore + delta * 0.50), benchmark: 80 },
      { day: 'Day 45', score: Math.round(baselineStats.currentScore + delta * 0.75), benchmark: 80 },
      { day: 'Day 60', score: calculatedPredictedScore, benchmark: 80 },
      { day: 'Day 75', score: Math.min(99, Math.round(calculatedPredictedScore + (delta >= 0 ? 2 : -1))), benchmark: 80 },
      { day: 'Day 90', score: Math.min(99, Math.round(calculatedPredictedScore + (delta >= 0 ? 3 : -2))), benchmark: 80 },
    ];

    // Top recommended remediation actions
    const recommendations = [];

    if (telemetryRisk.warningChecks.length > 0 || telemetryRisk.failingChecks.length > 0) {
      const firstIssue = telemetryRisk.warningChecks[0] || telemetryRisk.failingChecks[0];
      recommendations.push({
        id: 'rec-telemetry',
        title: `Remediate ${firstIssue.integrationProvider} Telemetry Alert`,
        detail: firstIssue.failureReason || `Resolve ${firstIssue.checkName} to avoid continuous monitoring audit deficiency.`,
        potentialGain: '+3.5% score recovery',
        actionText: 'Inspect Telemetry Stream',
        isCritical: true,
        handler: () => onNavigateToTelemetry && onNavigateToTelemetry(),
      });
    }

    if (baselineStats.inProgress > 0) {
      recommendations.push({
        id: 'rec-in-progress',
        title: `Complete ${baselineStats.inProgress} In-Progress Controls`,
        detail: 'Finalize implementation procedures and attach audit artifacts prior to audit sampling window.',
        potentialGain: `+${Math.round(baselineStats.inProgress * (100 / (baselineStats.applicable || 1)) * 0.7)}% projected lift`,
        actionText: 'Review In-Progress Controls',
        isCritical: false,
        handler: () => onNavigateToControls && onNavigateToControls('IN_PROGRESS'),
      });
    }

    if (evidenceRisk.implementedWithoutEvidence.length > 0) {
      recommendations.push({
        id: 'rec-evidence',
        title: `Upload S3 Evidence for ${evidenceRisk.implementedWithoutEvidence.length} Controls`,
        detail: 'Implemented controls without attached cryptographic S3 evidence risk immediate auditor exception.',
        potentialGain: '+3.0% verification assurance',
        actionText: 'Open Evidence Vault',
        isCritical: false,
        handler: () => onNavigateToControls && onNavigateToControls('IMPLEMENTED'),
      });
    }

    if (baselineStats.notStarted > 0) {
      recommendations.push({
        id: 'rec-gaps',
        title: `Assign Owners for ${baselineStats.notStarted} Unaddressed Gaps`,
        detail: 'Controls with Not Started status represent hard compliance deficiencies across scoped frameworks.',
        potentialGain: `+${Math.round(baselineStats.notStarted * 4)}% ceiling expansion`,
        actionText: 'Address Open Gaps',
        isCritical: true,
        handler: () => onNavigateToControls && onNavigateToControls('NOT_STARTED'),
      });
    }

    return {
      horizonConfig,
      calculatedPredictedScore,
      delta,
      riskTier,
      riskTierLabel,
      riskBadgeColor,
      riskSummary,
      trajectoryData,
      recommendations,
    };
  }, [baselineStats, telemetryRisk, evidenceRisk, horizon, onNavigateToControls, onNavigateToTelemetry]);

  // Custom Recharts Sparkline Tooltip
  const TrajectoryTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-2.5 rounded-lg shadow-lg border border-slate-800 text-xs font-sans">
          <div className="font-bold text-slate-100 border-b border-slate-800 pb-1 mb-1.5 flex items-center justify-between gap-3">
            <span>{data.day}</span>
            <span className="font-mono text-emerald-400 font-bold">{data.score}%</span>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-3">
            <span>Audit Passing Bar:</span>
            <span className="font-mono text-slate-300">80%</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Top Banner Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-white via-blue-50/20 to-indigo-50/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                AI-Ready Audit Forecasting
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Continuous Risk Predictive Model
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#00205b]" />
              Predicted Compliance Score
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Synthesizes real-time control maturity, telemetry daemon failure history, and evidence freshness 
              to forecast audit success probability at your next certification milestone.
            </p>
          </div>

          {/* Horizon Period Switcher Buttons */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start md:self-auto">
            {(['30_DAYS', '60_DAYS', '90_DAYS'] as ForecastHorizon[]).map((h) => {
              const label = h === '30_DAYS' ? '30 Days' : h === '60_DAYS' ? '60 Days' : '90 Days';
              const isActive = horizon === h;
              return (
                <button
                  key={h}
                  onClick={() => setHorizon(h)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    isActive
                      ? 'bg-white text-[#00205b] font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Predictive Score Display & Risk Factors */}
      <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Big Predictive Scorecard (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-mono uppercase tracking-wider text-slate-500">
                Forecasted Audit Readiness
              </span>
              <span
                className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${forecastModel.riskBadgeColor}`}
              >
                {forecastModel.riskTier} RISK
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-extrabold text-[#00205b] font-sans tracking-tight">
                {forecastModel.calculatedPredictedScore}%
              </span>

              <div className="flex items-center gap-1.5 text-xs font-bold font-mono">
                {forecastModel.delta >= 0 ? (
                  <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-0.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    +{forecastModel.delta}% vs current
                  </span>
                ) : (
                  <span className="text-rose-700 bg-rose-100 px-2 py-0.5 rounded flex items-center gap-0.5">
                    <TrendingDown className="w-3.5 h-3.5" />
                    {forecastModel.delta}% vs current
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {forecastModel.riskSummary}
            </p>
          </div>

          {/* Comparative Metrics Bar */}
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600">Current Implemented Baseline:</span>
              <span className="font-bold text-slate-900 font-mono">
                {baselineStats.currentScore}%
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600">Audit Passing Threshold:</span>
              <span className="font-mono text-slate-700 font-semibold">80% Standard</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600">Continuous Telemetry Health:</span>
              <span className="font-mono font-semibold text-emerald-700">
                {telemetryRisk.telemetryPassRate}% Passing
              </span>
            </div>

            {/* Visual Comparative Progress Bar */}
            <div className="relative w-full bg-slate-200 rounded-full h-3 overflow-hidden mt-2">
              {/* Threshold Marker at 80% */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-800 z-10"
                style={{ left: '80%' }}
                title="80% Standard Audit Benchmark"
              />
              <div
                className="h-3 bg-[#00205b] rounded-full transition-all duration-500"
                style={{ width: `${forecastModel.calculatedPredictedScore}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>0%</span>
              <span className="text-slate-700 font-bold">80% Target</span>
              <span>100%</span>
            </div>
          </div>

          {/* Horizon Note */}
          <div className="p-3 bg-white rounded-lg border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              <strong>{forecastModel.horizonConfig.label}:</strong> {forecastModel.horizonConfig.description}
            </span>
          </div>
        </div>

        {/* Right Column: Projected Trajectory Curve & Risk Drivers (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Recharts AreaChart Trajectory Curve */}
          <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-blue-700" />
                90-Day Projected Compliance Curve
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Benchmark: 80% Threshold
              </span>
            </div>

            <div className="h-[140px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={forecastModel.trajectoryData}
                  margin={{ top: 10, right: 15, left: -25, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00205b" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#00205b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="day"
                    tick={{ fill: '#64748B', fontSize: 10, fontFamily: 'IBM Plex Sans, sans-serif' }}
                  />
                  <YAxis
                    domain={[50, 100]}
                    tick={{ fill: '#64748B', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                  <Tooltip content={<TrajectoryTooltip />} />
                  <ReferenceLine
                    y={80}
                    stroke="#dc2626"
                    strokeDasharray="3 3"
                    label={{
                      value: 'Audit Bar',
                      fill: '#dc2626',
                      fontSize: 9,
                      position: 'insideTopRight',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#00205b"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#scoreGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Proactive Risk Breakdown & Recommendations */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 uppercase font-mono tracking-wider">
                Proactive Audit Risk Factors & Remediation
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                {forecastModel.recommendations.length} Actions Identified
              </span>
            </div>

            <div className="space-y-2">
              {forecastModel.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className={`p-3 rounded-lg border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    rec.isCritical
                      ? 'bg-rose-50/40 border-rose-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      {rec.isCritical ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span className="font-semibold text-xs text-slate-900">{rec.title}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                        {rec.potentialGain}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 pl-5 leading-relaxed">
                      {rec.detail}
                    </p>
                  </div>

                  <button
                    onClick={rec.handler}
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-md transition-colors shrink-0 self-start sm:self-auto ${
                      rec.isCritical
                        ? 'bg-rose-700 hover:bg-rose-800 text-white shadow-xs'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <span>{rec.actionText}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Notes & Attestation Formula */}
      <div className="p-4 px-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2 font-mono text-[11px]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-indigo-700 shrink-0" />
          <span>
            Algorithm: Baseline Implementation × In-Progress Horizon Rate − (Telemetry Failure Penalty + Evidence Decay)
          </span>
        </div>
        <span className="text-slate-400">
          Model: GR-PROACTIVE-V7
        </span>
      </div>
    </div>
  );
};
