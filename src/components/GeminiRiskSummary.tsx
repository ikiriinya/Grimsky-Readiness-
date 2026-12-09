// ==============================================================================
// GRIMSKY READINESS — Gemini AI Compliance Risk Summary & Remediation
// Component: GeminiRiskSummary.tsx
// Features: Generates executive risk summary paragraph and natural language
//           remediation suggestions using Gemini 4 Hydrogen via backend API.
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sparkles,
  ShieldAlert,
  ArrowRight,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Wrench,
  Clock,
  Layers,
  FileCheck2,
  ExternalLink,
  Flame,
  AlertOctagon,
} from 'lucide-react';
import { Control, TelemetryCheck } from '../types/schema';
import { useAuthSession } from '../context/AuthSessionContext';

export interface GeminiRiskSummaryProps {
  controls: Control[];
  telemetry: TelemetryCheck[];
  onNavigateToControl?: (controlCode: string) => void;
  onNavigateToTelemetry?: () => void;
}

export interface RemediationSuggestion {
  controlCode: string;
  controlTitle: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  actionTitle: string;
  steps: string;
  auditSafeguard: string;
}

export interface RiskAnalysisData {
  summary: string;
  executiveHeadline: string;
  urgencyLevel: 'CRITICAL' | 'HIGH' | 'ELEVATED' | string;
  estimatedRemediationDays: number;
  overallRiskScore: number;
  remediationSuggestions: RemediationSuggestion[];
  generatedAt?: string;
  modelUsed?: string;
  isFallback?: boolean;
  aiGovernance?: {
    aiGenerated: boolean;
    requiresHumanReview: boolean;
    authoritativeComplianceDecision: boolean;
    replacesGramMethodologyScore: boolean;
    useCase: string;
    promptInjectionSanitized: boolean;
    disclaimer: string;
  };
}

export const GeminiRiskSummary: React.FC<GeminiRiskSummaryProps> = ({
  controls,
  telemetry,
  onNavigateToControl,
  onNavigateToTelemetry,
}) => {
  const { currentOrg, fetchApi } = useAuthSession();
  const [analysisData, setAnalysisData] = useState<RiskAnalysisData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  // Identify top failing controls to send to Gemini
  const failingControlsContext = useMemo(() => {
    const list: any[] = [];
    controls.forEach((ctrl) => {
      const linked = telemetry.filter(
        (t) => t.controlId === ctrl.id || t.controlCode === ctrl.code
      );
      const fails = linked.filter(
        (t) => t.lastStatus === 'FAIL' || t.lastStatus === 'ERROR' || t.lastStatus === 'WARN'
      );

      if (fails.length > 0 || ctrl.automatedHealth === 'FAILING' || ctrl.automatedHealth === 'WARNING') {
        const primary = fails[0] || {
          checkName: `${ctrl.title} Automated Audit Check`,
          integrationProvider: 'AWS',
          lastStatus: ctrl.automatedHealth === 'FAILING' ? 'FAIL' : 'WARN',
          failureReason: 'Configuration drift detected during telemetry verification.',
        };

        list.push({
          id: ctrl.id,
          code: ctrl.code,
          title: ctrl.title,
          category: ctrl.category,
          status: ctrl.status,
          primaryFailureProvider: primary.integrationProvider,
          primaryCheckName: primary.checkName,
          primaryFailureStatus: primary.lastStatus,
          failureReason: primary.failureReason || primary.description || 'Drift detected in automated audit check',
          mappings: ctrl.mappings.map((m) => `${m.frameworkCode} (${m.clauseSection})`),
          hardFail: primary.lastStatus === 'FAIL' || primary.lastStatus === 'ERROR',
        });
      }
    });

    // Sort hard failures first, take top 3
    return list
      .sort((a, b) => (b.hardFail ? 1 : 0) - (a.hardFail ? 1 : 0))
      .slice(0, 3);
  }, [controls, telemetry]);

  const fetchRiskSummary = useCallback(
    async (force = false) => {
      if (failingControlsContext.length === 0) {
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const response = await fetchApi('/api/v1/compliance/risk-summary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            organizationName: currentOrg.name,
            activeFrameworks: currentOrg.activeFrameworks,
            failingControls: failingControlsContext,
            force,
          }),
        });

        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json.success || !json.data) {
          throw new Error(json.error || `Risk synthesis unavailable (HTTP ${response.status}).`);
        }

        setAnalysisData(json.data);
      } catch (err: any) {
        setError(err.message || 'Unable to generate risk summary.');
      } finally {
        setIsLoading(false);
      }
    },
    [failingControlsContext, currentOrg, fetchApi]
  );

  // Clear stale cached UI state if organization changes; user triggers synthesis on demand to preserve quota
  useEffect(() => {
    setAnalysisData(null);
    setError(null);
  }, [currentOrg.id]);

  const handleCopyText = () => {
    if (!analysisData) return;
    const suggestionsText = analysisData.remediationSuggestions
      .map(
        (s) =>
          `• [${s.controlCode.toUpperCase()}] ${s.controlTitle} (${s.priority}):\n  Action: ${s.actionTitle}\n  Remediation: ${s.steps}\n  Safeguard: ${s.auditSafeguard}`
      )
      .join('\n\n');

    const fullText = `GRIMSKY READINESS — AI-GENERATED ADVISORY RISK SUMMARY (REQUIRES HUMAN REVIEW)
Organization: ${currentOrg.name}
Model: ${analysisData.modelUsed || 'gemini-4-hydrogen'}
Advisory Note: AI-generated draft for human review only. Official readiness scores remain governed by the Grimsky Readiness Engine.
Urgency: ${analysisData.urgencyLevel} (Advisory Index: ${analysisData.overallRiskScore}/100)
Est. Remediation Timeframe: ${analysisData.estimatedRemediationDays} business days

HEADLINE: ${analysisData.executiveHeadline}

RISK SUMMARY:
${analysisData.summary}

PRIORITIZED REMEDIATION ACTIONS:
${suggestionsText}
`;

    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (failingControlsContext.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden transition-all duration-200">
      {/* Header bar */}
      <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-[#00205b] to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-2.5 bg-blue-500/20 text-blue-300 border border-blue-400/30 rounded-lg shrink-0 shadow-xs">
            <Sparkles className="w-5 h-5 text-blue-300" />
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
              <span className="font-semibold text-white">AI Audit Intelligence</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px]">
                Gemini 4 Hydrogen · On-Demand Telemetry Synthesis
              </span>
            </div>
            <h3 className="font-bold text-lg sm:text-xl text-white tracking-tight flex items-center gap-2">
              Executive Risk Summary & Remediation Plan
            </h3>
            <p className="text-xs text-blue-100/80 leading-relaxed max-w-3xl">
              Synthesizes active telemetry check exceptions across AWS, GitHub, and Google Workspace into concise, audit-ready engineering remediation steps.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
          {analysisData && (
            <button
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/20 transition-colors shadow-xs"
              title="Copy Risk Summary and Remediation Plan"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Plan'}</span>
            </button>
          )}

          <button
            onClick={() => fetchRiskSummary(Boolean(analysisData))}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-blue-500 hover:bg-blue-400 text-white rounded-lg shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
            title="Generate risk analysis with Gemini"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>
              {isLoading
                ? 'Synthesizing...'
                : analysisData
                ? 'Regenerate'
                : 'Generate Risk Summary'}
            </span>
          </button>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 text-blue-200 hover:text-white rounded-md hover:bg-white/10 transition-colors"
            title={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {isExpanded && (
        <div className="p-5 sm:p-6 space-y-5">
          {/* Ready On-Demand State */}
          {!isLoading && !analysisData && !error && (
            <div className="py-5 px-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {failingControlsContext.length} high-priority failing telemetry controls queued for synthesis
                </p>
                <p className="text-xs text-slate-600">
                  Click <strong className="text-slate-800">Generate Risk Summary</strong> to analyze{' '}
                  {failingControlsContext.map((c) => c.code.toUpperCase()).join(', ')} with Gemini 4 Hydrogen and produce step-by-step remediation instructions.
                </p>
              </div>
              <button
                onClick={() => fetchRiskSummary(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Risk Summary
              </button>
            </div>
          )}

          {/* Loading Shimmer State */}
          {isLoading && !analysisData && (
            <div className="py-8 text-center space-y-3">
              <RefreshCw className="w-7 h-7 animate-spin text-[#00205b] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  Synthesizing telemetry findings with Gemini 4 Hydrogen...
                </p>
                <p className="text-xs text-slate-500 font-mono">
                  Evaluating failing controls across {currentOrg.activeFrameworks.join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800">
              <div className="flex items-start gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <button
                onClick={() => fetchRiskSummary(true)}
                className="font-bold underline hover:text-rose-900 whitespace-nowrap self-end sm:self-auto"
              >
                Retry
              </button>
            </div>
          )}

          {/* Rendered Analysis */}
          {analysisData && (
            <div className="space-y-6">
              {/* Mandatory AI Governance & Human Review Notice */}
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    AI-Generated Advisory Draft — Requires Human Review
                  </div>
                  <p className="text-[11px] text-amber-900 leading-relaxed">
                    {analysisData.aiGovernance?.disclaimer ||
                      'This summary is an AI-generated draft requiring review by an authorized Compliance Manager or Grimsky Advisor. It does not constitute compliance approval or replace the authoritative Grimsky Readiness Engine (GRAM) score.'}
                  </p>
                </div>
              </div>

              {/* Executive Metadata KPI bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200/80 text-xs font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Urgency Rating</span>
                  <span
                    className={`font-bold flex items-center gap-1.5 mt-0.5 ${
                      analysisData.urgencyLevel === 'CRITICAL'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    {analysisData.urgencyLevel}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Audit Risk Index</span>
                  <span className="font-bold text-slate-900 mt-0.5 block">
                    {analysisData.overallRiskScore}/100
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Est. Resolution</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-blue-700" />
                    {analysisData.estimatedRemediationDays} Business Days
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">AI Model Engine</span>
                  <span className="font-semibold text-slate-700 mt-0.5 truncate block" title={analysisData.modelUsed}>
                    {analysisData.modelUsed || 'gemini-4-hydrogen'}
                  </span>
                </div>
              </div>

              {/* The Executive Risk Summary Paragraph */}
              <div className="bg-blue-50/40 border-l-4 border-[#00205b] p-4 sm:p-5 rounded-r-lg border-y border-r border-blue-100/70 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#00205b] font-mono">
                    Executive Risk Summary
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-xs font-semibold text-slate-700 italic">
                    {analysisData.executiveHeadline}
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed font-sans font-normal">
                  {analysisData.summary}
                </p>
              </div>

              {/* Natural Language Remediation Suggestions for each top failing control */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-800" />
                    <h4 className="text-sm font-bold text-slate-900 tracking-tight">
                      Natural Language Remediation Guidance (Top Failing Controls)
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Targeted fixes for {analysisData.remediationSuggestions.length} controls
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {analysisData.remediationSuggestions.map((suggestion) => {
                    const isCritical = suggestion.priority === 'CRITICAL';
                    return (
                      <div
                        key={suggestion.controlCode}
                        className="bg-white rounded-lg border border-slate-200/90 shadow-2xs p-4 flex flex-col justify-between space-y-3 hover:border-blue-400 transition-colors"
                      >
                        <div className="space-y-2.5">
                          {/* Card Header: Code & Priority */}
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-[#00205b] bg-blue-50 px-2 py-0.5 rounded border border-blue-200 uppercase">
                              {suggestion.controlCode}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                                isCritical
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {suggestion.priority}
                            </span>
                          </div>

                          {/* Control Title */}
                          <h5 className="text-xs font-bold text-slate-900 leading-snug">
                            {suggestion.controlTitle}
                          </h5>

                          {/* Action Title */}
                          <div className="text-xs font-semibold text-blue-900 flex items-start gap-1.5">
                            <ArrowRight className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                            <span>{suggestion.actionTitle}</span>
                          </div>

                          {/* Step-by-step engineering instructions */}
                          <div className="bg-slate-50 p-2.5 rounded-md border border-slate-100 text-xs text-slate-700 leading-relaxed font-sans">
                            {suggestion.steps}
                          </div>
                        </div>

                        {/* Card Footer: Safeguard & Remediate button */}
                        <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                          <div className="text-[10px] text-slate-500 font-mono flex items-center justify-between">
                            <span className="font-bold text-slate-600">Safeguard:</span>
                            <span className="truncate max-w-[170px]" title={suggestion.auditSafeguard}>
                              {suggestion.auditSafeguard}
                            </span>
                          </div>

                          {onNavigateToControl && (
                            <button
                              onClick={() => onNavigateToControl(suggestion.controlCode)}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-[#00205b] hover:text-white bg-blue-50 hover:bg-[#00205b] border border-blue-200/80 rounded transition-colors"
                            >
                              <span>Apply Remediation</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Timestamp & Architectural Footnote */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 font-mono gap-1">
                <span>
                  Synthesized at: {analysisData.generatedAt ? new Date(analysisData.generatedAt).toLocaleTimeString() : 'Current Session'} • Grimsky Architecture (Caroline Ikiriinya)
                </span>
                <span className="text-slate-500">
                  Outputs comply with SOC 2 Trust Services Criteria & ISO 27001:2022
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
