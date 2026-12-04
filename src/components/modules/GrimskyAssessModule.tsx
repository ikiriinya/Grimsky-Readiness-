// ==============================================================================
// MODULE ONE: GRIMSKY ASSESS — Compliance Assessment & Regulatory Intelligence
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 9: Reuses ControlsView, DimensionWorkspaceView, live obligations,
// regulatory change workflow, framework profiles, gap analysis & reports.
// ==============================================================================

import React, { useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Download,
  FileText,
  History,
  Globe,
} from 'lucide-react';
import { ControlsView } from '../ControlsView';
import { DimensionWorkspaceView } from '../gram/DimensionWorkspaceView';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { FRAMEWORKS } from '../../data/complianceData';
import { GramDimensionId } from '../../types/gram';
import { PrimaryNavSection } from '../../types/gre';
import { generateAuditReportPdf } from '../../utils/generateAuditReportPdf';
import { generateGramWordReport } from '../../utils/generateWordReport';
import { Control, EvidenceItem, TelemetryCheck } from '../../types/schema';

interface GrimskyAssessModuleProps {
  subView: string;
  onChangeSubView: (sub: string) => void;
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
  selectedDimensionId: GramDimensionId;
  onSelectDimension: (dim: GramDimensionId) => void;
  onAttemptRestrictedAction: (action: string, requiredRole: 'OWNER' | 'EDITOR', policy: string) => void;
  onNavigateToEvidence: (controlCode: string) => void;
  controls: Control[];
  evidence: EvidenceItem[];
  telemetry: TelemetryCheck[];
}

export const GrimskyAssessModule: React.FC<GrimskyAssessModuleProps> = ({
  subView,
  onChangeSubView,
  onNavigateModule,
  selectedDimensionId,
  onSelectDimension,
  onAttemptRestrictedAction,
  onNavigateToEvidence,
  controls,
  evidence,
  telemetry,
}) => {
  const {
    activeAssessment,
    evaluation,
    enterpriseEvaluation,
    obligations,
    introduceRegulatoryChangeWorkflow,
    setActiveScope,
  } = useGramAssessment();
  const { currentOrg, perspective, backendRole, session } = useAuthSession();

  // Regulatory Change Modal State (Workflow 5)
  const [showRegChangeForm, setShowRegChangeForm] = useState(false);
  const [regFw, setRegFw] = useState('KDPA');
  const [regClause, setRegClause] = useState('Section 51A (2026 Amendment)');
  const [regJurisdiction, setRegJurisdiction] = useState('Kenya (ODPC)');
  const [regTitle, setRegTitle] = useState('Automated Decision-Making & AI Profiling Transparency');
  const [regDesc, setRegDesc] = useState('Requires documented algorithmic impact assessment and opt-out controls for automated credit or risk profiling.');
  const [regControl, setRegControl] = useState('PRIV-04');
  const [notice, setNotice] = useState<string | null>(null);

  const openGaps = activeAssessment.indicators.filter(
    (ind) => ind.rawScore === null || ind.rawScore <= 2 || ind.deficiencies.length > 0
  );

  const handleLogRegulatoryChange = (e: React.FormEvent) => {
    e.preventDefault();
    introduceRegulatoryChangeWorkflow({
      frameworkCode: regFw,
      clauseRef: regClause,
      jurisdiction: regJurisdiction,
      title: regTitle,
      description: regDesc,
      linkedControlCode: regControl,
      actorName: session.user.fullName,
    });
    setShowRegChangeForm(false);
    setNotice(
      `Regulatory change "${regFw} ${regClause}" logged. Coverage assessment requirement and unified remediation action generated.`
    );
    setTimeout(() => setNotice(null), 6000);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#00205b]">Module 1 · Grimsky Assess</span>
            <span aria-hidden="true">·</span>
            <span>Primary Engine Contributions: Control Implementation (25%) & Regulatory Coverage (10%)</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Compliance Assessment & Regulatory Intelligence
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onChangeSubView('obligations')}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
          >
            Regulatory Obligations ({obligations.length})
          </button>
          <button
            onClick={() => onChangeSubView('workspace')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#00205b] hover:bg-[#001740] rounded-lg whitespace-nowrap"
          >
            Open 6-Dimension Workspace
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

      {/* VIEW: ASSESSMENT OVERVIEW */}
      {subView === 'overview' && (
        <div className="space-y-6">
          {/* Operational Indicators (no artificial standalone module score) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Applicable Frameworks</div>
              <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums mt-2">
                {activeAssessment.activeFrameworks.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Across {activeAssessment.jurisdictions.length} active jurisdictions
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Deduplicated Controls</div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {enterpriseEvaluation.deduplicatedControlCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Mapped across {enterpriseEvaluation.totalFrameworkMappingCount} framework clauses
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">Open Compliance Gaps</div>
              <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-2">
                {openGaps.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Indicators scored ≤2/4 or unassessed
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="text-xs text-slate-500 font-medium">D1 & D6 Live Scores</div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                {evaluation.dimensions.CONTROL_IMPLEMENTATION.score ?? 'N/A'}% /{' '}
                {evaluation.dimensions.REGULATORY_COVERAGE.score ?? 'N/A'}%
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Control Implementation / Regulatory Coverage
              </div>
            </div>
          </div>

          {/* Organizational Profile & Applicability Summary */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Organizational Profile & Regulatory Applicability Scope
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scoping determines mandatory obligations before the central Readiness Engine calculates completeness.
                </p>
              </div>
              <button
                onClick={() => onChangeSubView('frameworks')}
                className="text-xs font-semibold text-[#00205b] hover:underline inline-flex items-center gap-1"
              >
                Manage Frameworks <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Organization & Industry</div>
                <div className="font-bold text-slate-900 text-sm">{activeAssessment.organizationName}</div>
                <div className="text-slate-600">{activeAssessment.industry}</div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Active Jurisdictions</div>
                <div className="font-semibold text-slate-900">{activeAssessment.jurisdictions.join(' · ')}</div>
                <div className="text-slate-600">Period: {activeAssessment.assessmentPeriod}</div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <div className="text-slate-500">Active Methodology & Scope</div>
                <div className="font-mono font-semibold text-[#00205b]">{evaluation.methodologyVersion}</div>
                <div className="text-slate-600">
                  {evaluation.assessedIndicators}/{evaluation.totalApplicableIndicators} indicators assessed ({evaluation.completenessPercent}%)
                </div>
              </div>
            </div>
          </div>

          {/* Quick Jump Cards to Assess Sub-Views */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: 'Regulatory Obligation Mapping',
                desc: `${obligations.length} versioned clauses mapped to common controls with regulatory change tracking.`,
                action: 'Inspect Obligations',
                view: 'obligations',
              },
              {
                title: 'Common Control Library',
                desc: 'Authoritative single control record mapped once across SOC 2, ISO 27001, GDPR, KDPA, and PCI DSS.',
                action: 'Open Control Library',
                view: 'controls',
              },
              {
                title: 'Gap Analysis & Remediation',
                desc: `${openGaps.length} active gaps prioritized by criticality, residual risk, and mandatory gates.`,
                action: 'View Gap Analysis',
                view: 'gap-analysis',
              },
            ].map((card) => (
              <div
                key={card.view}
                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4"
              >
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

      {/* VIEW: MY FRAMEWORKS */}
      {subView === 'frameworks' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Regulatory Framework Library & Profiles</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Each framework retains independent readiness gates, regulatory coverage, and preparation recommendations.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {enterpriseEvaluation.frameworkProfiles.map((fp) => {
              const fwMeta = FRAMEWORKS.find((f) => f.code === fp.frameworkCode);
              return (
                <div key={fp.frameworkCode} className="p-5 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-[#00205b]">{fp.frameworkCode}</span>
                        <span>·</span>
                        <span>{fp.jurisdiction}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-0.5">{fp.frameworkName}</h3>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-lg font-bold text-[#00205b]">
                        {fp.griScore !== null ? `${fp.griScore.toFixed(1)}%` : 'Insufficient'}
                      </div>
                      <div className="text-[11px] text-slate-500">{fp.maturityTier}</div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {fwMeta?.description || 'Multi-jurisdiction regulatory standard mapped into the central Readiness Engine.'}
                  </p>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Completeness</span>
                      <span className="font-semibold text-slate-900">{fp.completenessPercent}%</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Assurance</span>
                      <span className="font-semibold text-slate-900">{fp.assurancePercent}%</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Blocked Gates</span>
                      <span className={fp.failedGatesCount > 0 ? 'font-bold text-rose-700' : 'font-semibold text-emerald-700'}>
                        {fp.failedGatesCount}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-700 font-medium">{fp.recommendation}</span>
                    <button
                      onClick={() => {
                        setActiveScope(fp.frameworkCode);
                        onNavigateModule('OVERVIEW', 'overview');
                      }}
                      className="font-semibold text-[#00205b] hover:underline whitespace-nowrap"
                    >
                      Scope Dashboard →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW: REGULATORY OBLIGATIONS (WITH LIVE WORKFLOW 5: REGULATORY CHANGE) */}
      {subView === 'obligations' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Versioned Regulatory Obligations & Change Tracking
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mapping an obligation to a common control establishes coverage only—satisfaction still requires implementation, evidence, and testing.
              </p>
            </div>
            <button
              onClick={() => setShowRegChangeForm(!showRegChangeForm)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Regulatory Change
            </button>
          </div>

          {showRegChangeForm && (
            <form onSubmit={handleLogRegulatoryChange} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                Cross-Module Workflow: Introduce New Versioned Regulatory Obligation
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1">Framework</label>
                  <select
                    value={regFw}
                    onChange={(e) => setRegFw(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="KDPA">KDPA</option>
                    <option value="GDPR">GDPR</option>
                    <option value="SOC2">SOC2</option>
                    <option value="ISO27001">ISO27001</option>
                    <option value="PCI_DSS">PCI_DSS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Clause / Section Ref</label>
                  <input
                    value={regClause}
                    onChange={(e) => setRegClause(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Linked Control Code</label>
                  <input
                    value={regControl}
                    onChange={(e) => setRegControl(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 mb-1">Obligation Title</label>
                  <input
                    value={regTitle}
                    onChange={(e) => setRegTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Jurisdiction</label>
                  <input
                    value={regJurisdiction}
                    onChange={(e) => setRegJurisdiction(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                    required
                  />
                </div>
              </div>
              <div className="text-xs">
                <label className="block text-slate-600 mb-1">Obligation Description</label>
                <textarea
                  value={regDesc}
                  onChange={(e) => setRegDesc(e.target.value)}
                  rows={2}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegChangeForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#00205b] text-white rounded-lg text-xs font-semibold"
                >
                  Publish Obligation & Trigger Assessment
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 pr-4">Framework & Clause</th>
                  <th className="py-2.5 px-3">Obligation</th>
                  <th className="py-2.5 px-3">Jurisdiction</th>
                  <th className="py-2.5 px-3">Linked Controls</th>
                  <th className="py-2.5 px-3">Coverage</th>
                  <th className="py-2.5 pl-3">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {obligations.map((obl) => (
                  <tr key={obl.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <div className="font-mono font-bold text-[#00205b]">
                        {obl.frameworkCode} {obl.clauseRef}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{obl.version}</div>
                    </td>
                    <td className="py-3 px-3 align-top max-w-md">
                      <div className="font-semibold text-slate-900">
                        {obl.title}
                        {obl.isRecentRegulatoryChange && (
                          <span className="ml-2 text-[11px] font-semibold text-amber-700">
                            · New Regulatory Change
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-0.5 leading-snug">{obl.description}</p>
                    </td>
                    <td className="py-3 px-3 align-top text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="w-3 h-3 text-slate-400" />
                        {obl.jurisdiction}
                      </span>
                    </td>
                    <td className="py-3 px-3 align-top font-mono text-slate-800">
                      {obl.linkedControlCodes.length > 0 ? obl.linkedControlCodes.join(', ') : 'Unmapped'}
                    </td>
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          obl.coverageStatus === 'FULLY_MAPPED'
                            ? 'text-emerald-700'
                            : obl.coverageStatus === 'PARTIALLY_MAPPED'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {obl.coverageStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 pl-3 align-top text-slate-600 whitespace-nowrap">
                      {obl.ownerName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW: CONTROL LIBRARY (REUSES EXISTING ControlsView) */}
      {subView === 'controls' && (
        <ControlsView
          onAttemptRestrictedAction={onAttemptRestrictedAction}
          onNavigateToEvidence={onNavigateToEvidence}
        />
      )}

      {/* VIEW: ASSESSMENT WORKSPACE (REUSES EXISTING DimensionWorkspaceView) */}
      {subView === 'workspace' && (
        <DimensionWorkspaceView
          selectedDimensionId={selectedDimensionId}
          onSelectDimension={onSelectDimension}
          onBackToDashboard={() => onNavigateModule('OVERVIEW', 'overview')}
          onOpenAdvisorWorkspace={() => onNavigateModule('ADVISOR_CONSOLE', 'review-queue')}
        />
      )}

      {/* VIEW: GAP ANALYSIS */}
      {subView === 'gap-analysis' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Multidimensional Compliance Gap Analysis
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every indicator scored ≤2/4, unassessed, or carrying documented deficiencies across the active scope.
              </p>
            </div>
            <span className="text-xs font-mono text-amber-700 font-semibold">
              {openGaps.length} Identified Gaps
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {openGaps.map((ind) => (
              <div key={ind.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#00205b]">{ind.controlCode || ind.code}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-900">{ind.title}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-rose-700 font-semibold">{ind.criticality}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {ind.deficiencies[0] || ind.recommendedAction || 'Requires assessment completion and supporting evidence.'}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0 text-xs">
                  <span className="font-mono font-bold text-slate-800">
                    Score: {ind.rawScore !== null ? `${ind.rawScore}/4` : 'Unassessed'}
                  </span>
                  <button
                    onClick={() => {
                      onSelectDimension(ind.dimensionId);
                      onChangeSubView('workspace');
                    }}
                    className="font-semibold text-[#00205b] hover:underline whitespace-nowrap"
                  >
                    Assess →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW: READINESS PROFILE & IMPROVEMENT PLAN */}
      {(subView === 'readiness-profile' || subView === 'improvement-plan') && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {subView === 'readiness-profile'
                  ? 'Six-Dimension Readiness Profile Summary'
                  : 'Prioritized Assessment Improvement Plan'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live outputs directly from the central Grimsky Readiness Engine.
              </p>
            </div>
            <button
              onClick={() => onNavigateModule('ACTION_CENTER', 'overview')}
              className="text-xs font-semibold text-[#00205b] hover:underline"
            >
              Open Unified Action Center →
            </button>
          </div>

          {subView === 'readiness-profile' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {evaluation.dimensionList.map((d) => (
                <button
                  key={d.dimensionId}
                  onClick={() => {
                    onSelectDimension(d.dimensionId);
                    onChangeSubView('workspace');
                  }}
                  className="text-left p-4 rounded-xl border border-slate-200 hover:border-[#00205b] transition-colors space-y-2"
                >
                  <div className="text-xs font-mono text-slate-500">Weight {d.weight}%</div>
                  <div className="text-sm font-bold text-slate-900">{d.name}</div>
                  <div className="text-2xl font-bold text-[#00205b] font-mono tabular-nums">
                    {d.score !== null ? `${d.score.toFixed(1)}%` : 'Insufficient'}
                  </div>
                  <div className="text-xs text-slate-600">
                    Completeness {d.completenessPercent}% · Assurance {d.assurancePercent}%
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {evaluation.remediationPlan.slice(0, 8).map((item) => (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900">
                      {item.isMandatoryGateBlocker && (
                        <span className="text-rose-700 font-bold mr-1.5">[GATE BLOCKER]</span>
                      )}
                      {item.title}
                    </div>
                    <div className="text-slate-600">{item.recommendedAction}</div>
                  </div>
                  <div className="font-mono text-slate-500 shrink-0">
                    {item.dayWindow} · +{item.expectedGriLift}% est. GRI
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW: ASSESSMENT HISTORY */}
      {subView === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#00205b]" />
            <h2 className="text-base font-bold text-slate-900">
              Historical Assessment Snapshots & Methodology Preservation
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Completed historical assessments are preserved under their original methodology version and are never silently recalculated.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 pr-4">Period & Date</th>
                  <th className="py-2.5 px-3">Methodology Version</th>
                  <th className="py-2.5 px-3 text-right">Readiness Score</th>
                  <th className="py-2.5 px-3 text-right">Completeness</th>
                  <th className="py-2.5 px-3 text-right">Assurance</th>
                  <th className="py-2.5 pl-3">Comparability Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAssessment.historicalSnapshots.map((snap) => (
                  <tr key={snap.periodId} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      {snap.periodLabel} <span className="text-slate-400 font-mono font-normal">({snap.date})</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[#00205b] whitespace-nowrap">
                      {snap.methodologyVersion}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                      {snap.isLegacyScore
                        ? `${snap.legacyPercentScore}% (Legacy)`
                        : snap.griScore !== null
                        ? `${snap.griScore}% GRI`
                        : 'Insufficient'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{snap.completenessPercent}%</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{snap.assurancePercent}%</td>
                    <td className="py-3 pl-3 text-slate-600">
                      {snap.comparabilityBreakNote || 'Comparable GRAM multidimensional record.'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW: REPORTS */}
      {subView === 'reports' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Grimsky Assess — Readiness Reports</h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Export the complete 16-section Grimsky Readiness Report driven directly by the live central scoring engine in PDF or editable Microsoft Word format.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() =>
                generateAuditReportPdf({
                  organization: currentOrg,
                  controls,
                  evidence,
                  telemetry,
                  gramAssessment: activeAssessment,
                  gramEvaluation: evaluation,
                  userPerspective: perspective,
                  userRole: backendRole,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Download 16-Section PDF Report
            </button>
            <button
              onClick={() => generateGramWordReport(activeAssessment, evaluation)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold"
            >
              <FileText className="w-4 h-4 text-[#00205b]" />
              Download Word Report (.doc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
