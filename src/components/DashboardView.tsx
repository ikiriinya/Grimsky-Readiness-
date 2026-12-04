// ==============================================================================
// GRIMSKY READINESS — Central Organizational Readiness Intelligence Dashboard
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 19 (Sections A–G): Executive Readiness Overview, 6-Dimension
// Profile, Five-Module Overview Cards, Critical Blockers, Unified Action Center
// Preview, Framework Profiles, Organizational Activity Timeline & Report Exports.
// ==============================================================================

import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  Landmark,
  BadgeCheck,
  Globe,
  FileText,
  ArrowUpRight,
  Download,
  RefreshCw,
  Clock,
  ListChecks,
} from 'lucide-react';
import { Control, EvidenceItem, TelemetryCheck } from '../types/schema';
import { GramDimensionId } from '../types/gram';
import { PrimaryNavSection } from '../types/gre';
import { TelemetryAlertBanner } from './TelemetryAlertBanner';
import { GeminiRiskSummary } from './GeminiRiskSummary';
import { GramDashboardSection } from './gram/GramDashboardSection';
import { generateAuditReportPdf } from '../utils/generateAuditReportPdf';
import { generateGramWordReport } from '../utils/generateWordReport';
import { useAuthSession } from '../context/AuthSessionContext';
import { useGramAssessment } from '../context/GramAssessmentContext';

interface DashboardViewProps {
  controls: Control[];
  evidence: EvidenceItem[];
  telemetry: TelemetryCheck[];
  onNavigateModule: (section: PrimaryNavSection, subView?: string) => void;
  onOpenDimension: (dimensionId: GramDimensionId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  controls,
  evidence,
  telemetry,
  onNavigateModule,
  onOpenDimension,
}) => {
  const { perspective, backendRole, currentOrg } = useAuthSession();
  const {
    activeAssessment,
    evaluation,
    enterpriseEvaluation,
    policies,
    vendors,
    trustDisclosures,
    certifications,
    infoRequests,
    trainingRequirements,
    unifiedActions,
    events,
  } = useGramAssessment();

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Operational Indicators for Five-Module Overview Cards (Spec Section 19C — NO artificial standalone module scores)
  const openComplianceGaps = activeAssessment.indicators.filter(
    (ind) => ind.rawScore === null || ind.rawScore <= 2 || ind.deficiencies.length > 0
  ).length;
  const criticalRisksCount = activeAssessment.risks.filter((r) => r.residualRiskScore >= 15).length;
  const highResidualRisksCount = activeAssessment.risks.filter((r) => !r.withinTolerance).length;
  const overdueVendorCount = vendors.filter((v) => v.assessmentStatus !== 'ASSESSED_APPROVED').length;
  const policiesRequiringReview = policies.filter((p) => p.status !== 'APPROVED').length;
  const avgWorkforceTraining = Math.round(
    trainingRequirements.reduce((sum, t) => sum + t.completionRate, 0) /
      (trainingRequirements.length || 1)
  );
  const allEvidenceArtifacts = activeAssessment.indicators.flatMap((i) => i.evidenceRefs);
  const evidencePendingVerify = allEvidenceArtifacts.filter((e) => e.classification !== 'VERIFIED').length;
  const failedTestsCount = activeAssessment.indicators.filter(
    (i) =>
      i.testingRecord?.classification === 'INEFFECTIVE' ||
      i.testingRecord?.classification === 'MATERIAL_DEFICIENCIES'
  ).length;
  const approvedDisclosuresCount = trustDisclosures.filter(
    (d) => d.approvalStatus === 'APPROVED_PUBLISHED'
  ).length;
  const pendingInfoRequestsCount = infoRequests.filter((r) => r.status === 'PENDING_REVIEW').length;
  const expiringCertsCount = certifications.filter((c) => c.status === 'EXPIRING_SOON').length;

  const handleExportPdf = () => {
    setIsExportingPdf(true);
    try {
      generateAuditReportPdf({
        organization: currentOrg,
        controls,
        evidence,
        telemetry,
        gramAssessment: activeAssessment,
        gramEvaluation: evaluation,
        userPerspective: perspective,
        userRole: backendRole,
      });
      setExportNotice(
        `16-section GRAM Readiness PDF Report generated for ${activeAssessment.organizationName}.`
      );
      setTimeout(() => setExportNotice(null), 6000);
    } catch (err: any) {
      setExportNotice(`PDF Export Error: ${err.message}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportWord = () => {
    try {
      generateGramWordReport(activeAssessment, evaluation);
      setExportNotice(
        `16-section GRAM Readiness Word Report (.doc) generated for ${activeAssessment.organizationName}.`
      );
      setTimeout(() => setExportNotice(null), 6000);
    } catch (err: any) {
      setExportNotice(`Word Export Error: ${err.message}`);
    }
  };

  const moduleCards: {
    id: PrimaryNavSection;
    name: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    metrics: { label: string; value: string | number; alert?: boolean }[];
  }[] = [
    {
      id: 'ASSESS',
      name: 'Grimsky Assess',
      subtitle: 'Obligations & Control Implementation',
      icon: ClipboardCheck,
      metrics: [
        { label: 'Applicable Frameworks', value: activeAssessment.activeFrameworks.length },
        { label: 'Deduplicated Controls', value: enterpriseEvaluation.deduplicatedControlCount },
        { label: 'Open Compliance Gaps', value: openComplianceGaps, alert: openComplianceGaps > 0 },
      ],
    },
    {
      id: 'RISK',
      name: 'Grimsky Risk',
      subtitle: 'Enterprise & Third-Party Risk',
      icon: ShieldAlert,
      metrics: [
        { label: 'Critical Risks', value: criticalRisksCount, alert: criticalRisksCount > 0 },
        { label: 'Above Risk Appetite', value: highResidualRisksCount, alert: highResidualRisksCount > 0 },
        { label: 'Vendors Needing Action', value: overdueVendorCount, alert: overdueVendorCount > 0 },
      ],
    },
    {
      id: 'GOVERN',
      name: 'Grimsky Govern',
      subtitle: 'Policies, Oversight & Maturity',
      icon: Landmark,
      metrics: [
        { label: 'Policies Requiring Review', value: policiesRequiringReview, alert: policiesRequiringReview > 0 },
        { label: 'Governance Domains', value: '8 Active' },
        { label: 'Workforce Training', value: `${avgWorkforceTraining}%` },
      ],
    },
    {
      id: 'ASSURANCE',
      name: 'Grimsky Assurance',
      subtitle: 'Evidence Verification & Testing',
      icon: BadgeCheck,
      metrics: [
        { label: 'Evidence Awaiting Review', value: evidencePendingVerify, alert: evidencePendingVerify > 0 },
        { label: 'Failed Control Tests', value: failedTestsCount, alert: failedTestsCount > 0 },
        { label: 'Blocked Readiness Gates', value: evaluation.criticalBlockers.length, alert: evaluation.criticalBlockers.length > 0 },
      ],
    },
    {
      id: 'TRUST',
      name: 'Grimsky Trust',
      subtitle: 'External Disclosures & Due Diligence',
      icon: Globe,
      metrics: [
        { label: 'Approved Disclosures', value: approvedDisclosuresCount },
        { label: 'Pending Info Requests', value: pendingInfoRequestsCount, alert: pendingInfoRequestsCount > 0 },
        { label: 'Expiring Attestations', value: expiringCertsCount, alert: expiringCertsCount > 0 },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Central Executive Header & Report Exports */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#00205b]">
                Central Grimsky Readiness Engine
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{evaluation.methodologyVersion}</span>
              <span aria-hidden="true">·</span>
              <span>Perspective: {perspective} ({backendRole})</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {activeAssessment.organizationName} — Organizational Readiness Intelligence
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              Unified live readiness profile integrating <strong className="text-slate-800">Assess</strong>, <strong className="text-slate-800">Risk</strong>, <strong className="text-slate-800">Govern</strong>, <strong className="text-slate-800">Assurance</strong>, and <strong className="text-slate-800">Trust</strong> through one authoritative scoring and decision engine.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {isExportingPdf ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Export GRAM PDF
                </>
              )}
            </button>
            <button
              onClick={handleExportWord}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-[#00205b]" />
              Export Word (.doc)
            </button>
          </div>
        </div>
      </div>

      {exportNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportNotice}</span>
          </div>
          <button onClick={() => setExportNotice(null)} className="text-emerald-700 font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* SECTIONS A, B, D, F: Executive Overview, 6-Axis Radar, Critical Blockers, 6 Dimension Cards, Progression & Framework Profiles */}
      <GramDashboardSection
        onOpenDimension={onOpenDimension}
        onOpenMethodology={() => onNavigateModule('SETTINGS', 'how-calculated')}
        onOpenAdvisorWorkspace={() => onNavigateModule('ADVISOR_CONSOLE', 'review-queue')}
        onOpenCalibration={() => onNavigateModule('ADVISOR_CONSOLE', 'methodology')}
      />

      {/* SECTION C: FIVE-MODULE OVERVIEW (Operational Indicators — No Artificial Standalone Scores) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Five Integrated Product Modules — Operational Pulse
            </h2>
            <p className="text-xs text-slate-500">
              Each module surfaces operational workload indicators and feeds standardized observations into the central Readiness Engine.
            </p>
          </div>
          <button
            onClick={() => onNavigateModule('SETTINGS', 'how-calculated')}
            className="text-xs font-semibold text-[#00205b] hover:underline whitespace-nowrap self-start sm:self-auto"
          >
            5 Modules vs. 6 Dimensions →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {moduleCards.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                onClick={() => onNavigateModule(mod.id, 'overview')}
                className="text-left bg-white rounded-xl border border-slate-200 hover:border-[#00205b] p-4 flex flex-col justify-between space-y-4 transition-colors group"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 text-[#00205b]" />
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00205b]" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 group-hover:text-[#00205b]">
                    {mod.name}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug">{mod.subtitle}</div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100 w-full">
                  {mod.metrics.map((m) => (
                    <div key={m.label} className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-600 truncate">{m.label}</span>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          m.alert ? 'text-rose-700' : 'text-slate-900'
                        }`}
                      >
                        {m.value}
                      </span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION E & G: UNIFIED ACTION CENTER PREVIEW + ORGANIZATIONAL ACTIVITY TIMELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Section E: Unified Action Center Preview */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-[#00205b]" />
                <h2 className="text-base font-bold text-slate-900">
                  Unified Cross-Module Action Center
                </h2>
              </div>
              <button
                onClick={() => onNavigateModule('ACTION_CENTER', 'overview')}
                className="text-xs font-semibold text-[#00205b] hover:underline whitespace-nowrap"
              >
                View All ({unifiedActions.length}) →
              </button>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {unifiedActions.slice(0, 4).map((act) => (
                <div key={act.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{act.title}</span>
                    <span className="font-mono text-slate-500 shrink-0">Due {act.dueDate}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className={act.isGateBlocker ? 'text-rose-700 font-bold' : 'text-[#00205b] font-semibold'}>
                      {act.isGateBlocker ? 'GATE BLOCKER' : act.priority}
                    </span>
                    <span>·</span>
                    <span className="font-mono">Modules: {act.originatingModules.join(', ')}</span>
                    <span>·</span>
                    <span>Owner: {act.ownerName}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            Single coordinated actions deduplicated across controls, risks, and regulatory obligations.
          </div>
        </div>

        {/* Section G: Organizational Activity Timeline */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#00205b]" />
                <h2 className="text-base font-bold text-slate-900">
                  Organizational Activity Timeline
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {events.length} Logged Events
              </span>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100 max-h-[300px] overflow-y-auto">
              {events.slice(0, 6).map((evt) => (
                <div key={evt.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{evt.title}</span>
                    <span className="font-mono text-[11px] text-[#00205b] shrink-0">
                      {evt.originatingModule}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-snug">{evt.description}</p>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {evt.eventType} · {evt.actor} · {evt.triggeredRecalculation ? 'Engine Recalculated' : 'Logged Only'}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            Event-driven reassessment engine prevents duplicate observations and artificial score inflation.
          </div>
        </div>
      </div>

      {/* Preserved Telemetry Alert Banner & Gemini Risk Summary */}
      <TelemetryAlertBanner
        controls={controls}
        telemetry={telemetry}
        onNavigateToControl={() => onNavigateModule('ASSESS', 'controls')}
        onNavigateToTelemetry={() => onNavigateModule('ASSURANCE', 'monitoring')}
      />

      <GeminiRiskSummary
        controls={controls}
        telemetry={telemetry}
        onNavigateToControl={() => onNavigateModule('ASSESS', 'controls')}
        onNavigateToTelemetry={() => onNavigateModule('ASSURANCE', 'monitoring')}
      />
    </div>
  );
};
