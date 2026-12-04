// ==============================================================================
// GRIMSKY READINESS — Consolidated Reports & Analytics Hub
// Founder & Lead Architect: Caroline Ikiriinya
// Preserves & consolidates 16-section GRAM PDF/Word reports, Compliance Heatmap,
// Predicted Compliance Score, and Gemini AI Risk Summary.
// ==============================================================================

import React, { useState } from 'react';
import { Download, FileText, CheckCircle2, RefreshCw } from 'lucide-react';
import { Control, EvidenceItem, TelemetryCheck } from '../../types/schema';
import { PrimaryNavSection } from '../../types/gre';
import { useAuthSession } from '../../context/AuthSessionContext';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { ComplianceHeatmap } from '../ComplianceHeatmap';
import { PredictedComplianceScore } from '../PredictedComplianceScore';
import { GeminiRiskSummary } from '../GeminiRiskSummary';
import { generateAuditReportPdf } from '../../utils/generateAuditReportPdf';
import { generateGramWordReport } from '../../utils/generateWordReport';

interface ReportsAnalyticsViewProps {
  controls: Control[];
  evidence: EvidenceItem[];
  telemetry: TelemetryCheck[];
  onNavigateModule: (section: PrimaryNavSection, sub?: string) => void;
}

export const ReportsAnalyticsView: React.FC<ReportsAnalyticsViewProps> = ({
  controls,
  evidence,
  telemetry,
  onNavigateModule,
}) => {
  const { currentOrg, perspective, backendRole } = useAuthSession();
  const { activeAssessment, evaluation } = useGramAssessment();
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleExportPdf = () => {
    setExporting(true);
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
      setNotice(`16-section GRAM Readiness PDF Report exported for ${activeAssessment.organizationName}.`);
      setTimeout(() => setNotice(null), 5000);
    } finally {
      setExporting(false);
    }
  };

  const handleExportWord = () => {
    generateGramWordReport(activeAssessment, evaluation);
    setNotice(`16-section GRAM Readiness Word Report (.doc) exported for ${activeAssessment.organizationName}.`);
    setTimeout(() => setNotice(null), 5000);
  };

  return (
    <div className="space-y-6">
      {/* Executive Export Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#00205b]">
            Grimsky Readiness Engine · Executive & Audit Reporting
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Reports & Compliance Analytics
          </h1>
          <p className="text-xs text-slate-600 max-w-2xl">
            Every exported report is generated directly from live Grimsky Readiness Engine calculations, preserving methodology version ({evaluation.methodologyVersion}), completeness, assurance, and mandatory gate explanations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={handleExportPdf}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold whitespace-nowrap"
          >
            {exporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Export 16-Section PDF
          </button>
          <button
            onClick={handleExportWord}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#00205b]" />
            Export Word (.doc)
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {notice}
          </span>
          <button onClick={() => setNotice(null)} className="font-semibold text-emerald-700">
            Dismiss
          </button>
        </div>
      )}

      {/* Preserved AI Risk Summary */}
      <GeminiRiskSummary
        controls={controls}
        telemetry={telemetry}
        onNavigateToControl={() => onNavigateModule('ASSESS', 'controls')}
        onNavigateToTelemetry={() => onNavigateModule('ASSURANCE', 'monitoring')}
      />

      {/* Preserved Predicted Compliance Score */}
      <PredictedComplianceScore
        controls={controls}
        telemetry={telemetry}
        evidence={evidence}
        onNavigateToControls={() => onNavigateModule('ASSESS', 'controls')}
        onNavigateToTelemetry={() => onNavigateModule('ASSURANCE', 'monitoring')}
      />

      {/* Preserved Compliance Heatmap */}
      <ComplianceHeatmap
        controls={controls}
        onNavigateToControls={() => onNavigateModule('ASSESS', 'controls')}
        onExportPdf={handleExportPdf}
      />
    </div>
  );
};
