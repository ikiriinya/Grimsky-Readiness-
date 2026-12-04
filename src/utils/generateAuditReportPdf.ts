// ==============================================================================
// GRIMSKY READINESS — Multidimensional GRAM Assessment PDF Report Generator
// File: src/utils/generateAuditReportPdf.ts
// Founder & Lead Architect: Caroline Ikiriinya
// Produces the complete 16-section Grimsky Readiness Report directly from the
// live GRAM multidimensional scoring engine, clearly identifying provisional,
// self-reported, and advisor-verified findings.
// ==============================================================================

import { jsPDF } from 'jspdf';
import { Organization, Control, EvidenceItem, TelemetryCheck } from '../types/schema';
import { GramAssessmentRecord, GramEvaluationResult } from '../types/gram';
import { getEffectiveIndicatorScore } from '../engine/gramScoringEngine';

export interface AuditReportData {
  organization: Organization;
  controls: Control[];
  evidence: EvidenceItem[];
  telemetry: TelemetryCheck[];
  gramAssessment?: GramAssessmentRecord;
  gramEvaluation?: GramEvaluationResult;
  userPerspective?: string;
  userRole?: string;
}

export function generateAuditReportPdf({
  organization,
  controls,
  evidence,
  telemetry,
  gramAssessment,
  gramEvaluation,
  userPerspective = 'ADVISOR',
  userRole = 'OWNER',
}: AuditReportData): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const navy: [number, number, number] = [0, 32, 91];
  const slateDark: [number, number, number] = [15, 23, 42];
  const slateMuted: [number, number, number] = [100, 116, 139];
  const borderGray: [number, number, number] = [226, 232, 240];
  const emerald: [number, number, number] = [5, 150, 105];
  const amber: [number, number, number] = [217, 119, 6];
  const rose: [number, number, number] = [190, 18, 60];

  const orgName = gramAssessment?.organizationName || organization.name;
  const orgSlug = gramAssessment?.organizationSlug || organization.slug;
  const frameworks = gramAssessment?.activeFrameworks || organization.activeFrameworks;
  const dateFormatted = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  let y = 34;

  const drawHeader = (subtitle: string) => {
    doc.setFillColor(...navy);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('GRIMSKY READINESS — MULTIDIMENSIONAL ASSESSMENT REPORT', margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(191, 219, 254);
    doc.text(subtitle, margin, 17);
    doc.text(
      `Lead Architect: Caroline Ikiriinya  |  Date: ${dateFormatted}`,
      pageWidth - margin,
      17,
      { align: 'right' }
    );
    y = 32;
  };

  const ensureSpace = (neededMm: number, subtitle: string) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      drawHeader(subtitle);
    }
  };

  const sectionHeading = (title: string) => {
    ensureSpace(16, `${orgName} • ${gramEvaluation?.methodologyVersion || 'GRAM v2.1'}`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...navy);
    doc.text(title, margin, y);
    y += 2;
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;
  };

  const bodyText = (text: string, size = 8, color: [number, number, number] = slateDark) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, contentWidth);
    ensureSpace(lines.length * 4 + 2, `${orgName} • GRAM Report`);
    doc.text(lines, margin, y);
    y += lines.length * 3.8 + 2;
  };

  // ============================================================================
  // PAGE 1: SECTIONS 1–6
  // ============================================================================
  drawHeader(
    `Organization: ${orgName} (${orgSlug})  |  Methodology: ${gramEvaluation?.methodologyVersion || 'GRAM v2.1'}  |  ${
      gramAssessment?.isDemonstrationData ? 'DEMONSTRATION DATA' : 'LIVE ASSESSMENT'
    }`
  );

  // 1. Executive Summary
  sectionHeading('1. Executive Summary');
  const griText =
    gramEvaluation?.griScore !== null && gramEvaluation?.griScore !== undefined
      ? `${gramEvaluation.griScore.toFixed(1)}% (${gramEvaluation.maturityTier})`
      : 'Insufficient assessment data';
  bodyText(
    `This Multidimensional Readiness Report presents the independent organizational assessment of ${orgName} under the Grimsky Readiness Assessment Methodology (GRAM). Aggregate Grimsky Readiness Index (GRI): ${griText}. Audit / Compliance Preparation Recommendation: ${
      gramEvaluation?.recommendation || 'Pending Evaluation'
    }. ${gramEvaluation?.isProvisional ? 'FINDING STATUS: PROVISIONAL (pending full indicator verification).' : 'FINDING STATUS: ADVISOR-VALIDATED.'}`
  );

  // 2. Organizational Assessment Scope
  sectionHeading('2. Organizational Assessment Scope');
  bodyText(
    `Tenant: ${orgName} (${orgSlug})  |  Industry: ${gramAssessment?.industry || organization.industry}  |  Assessment Period: ${
      gramAssessment?.assessmentPeriod || 'Current Cycle'
    }  |  Jurisdictions: ${(gramAssessment?.jurisdictions || ['Global']).join(', ')}  |  Active Frameworks: ${frameworks.join(
      ', '
    )}  |  Session Perspective: ${userPerspective} (${userRole}).`
  );

  // 3. Assessment Methodology & Version
  sectionHeading('3. Assessment Methodology & Version');
  bodyText(
    `Methodology Version: ${gramEvaluation?.methodologyVersion || 'GRAM v2.1 (Provisional)'}. GRAM measures six independent dimensions using 0–4 scoring rubrics weighted by control criticality (Critical=4, High=3, Moderate=2, Low=1). Dimension Score = 100 × (Sum of Weighted Indicator Scores ÷ Max Possible Weighted Score). Non-compensatory mandatory readiness gates prevent high aggregate scores from obscuring critical audit blockers.`
  );

  // 4 & 5. Overall GRI + Completeness & Assurance KPI Cards
  sectionHeading('4 & 5. Overall Grimsky Readiness Index, Completeness & Assurance');
  const kpiWidth = (contentWidth - 9) / 4;
  const kpis = [
    {
      label: 'GRIMSKY READINESS INDEX',
      val: gramEvaluation?.griScore != null ? `${gramEvaluation.griScore.toFixed(1)}%` : 'Insufficient',
      sub: gramEvaluation?.maturityTier || 'N/A',
      col: navy,
    },
    {
      label: 'ASSESSMENT COMPLETENESS',
      val: `${gramEvaluation?.completenessPercent ?? 0}%`,
      sub: `${gramEvaluation?.assessedIndicators ?? 0}/${gramEvaluation?.totalApplicableIndicators ?? 0} applicable`,
      col: emerald,
    },
    {
      label: 'ASSESSMENT ASSURANCE',
      val: `${gramEvaluation?.assurancePercent ?? 0}%`,
      sub: `${gramEvaluation?.verifiedIndicators ?? 0}/${gramEvaluation?.assessedIndicators ?? 0} verified`,
      col: amber,
    },
    {
      label: 'CRITICAL BLOCKERS',
      val: `${gramEvaluation?.criticalBlockers.length ?? 0}`,
      sub: gramEvaluation?.recommendation?.slice(0, 26) || 'Pending',
      col: (gramEvaluation?.criticalBlockers.length ?? 0) > 0 ? rose : emerald,
    },
  ];

  ensureSpace(24, `${orgName} • GRAM Report`);
  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiWidth + 3);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, kpiWidth, 20, 1.5, 1.5, 'F');
    doc.setDrawColor(...borderGray);
    doc.roundedRect(x, y, kpiWidth, 20, 1.5, 1.5, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...slateMuted);
    doc.text(k.label, x + 2.5, y + 5.5);
    doc.setFontSize(11);
    doc.setTextColor(...k.col);
    doc.text(k.val, x + 2.5, y + 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...slateMuted);
    doc.text(k.sub, x + 2.5, y + 17.5);
  });
  y += 25;

  // 6. Six-Dimensional Readiness Profile
  sectionHeading('6. Six-Dimensional Readiness Profile');
  if (gramEvaluation) {
    gramEvaluation.dimensionList.forEach((d) => {
      ensureSpace(7, `${orgName} • GRAM Report`);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...slateDark);
      doc.text(`${d.name} (Weight ${d.weight}%)`, margin, y);
      doc.setFont('courier', 'bold');
      doc.setTextColor(...navy);
      doc.text(
        `Score: ${d.score !== null ? `${d.score.toFixed(1)}%` : 'Insufficient'}  |  Comp: ${d.completenessPercent}%  |  Assur: ${d.assurancePercent}%  |  Issues: ${d.outstandingIssuesCount}`,
        pageWidth - margin,
        y,
        { align: 'right' }
      );
      y += 4.5;
    });
    y += 2;
  }

  // 7. Framework-Specific Findings
  sectionHeading('7. Framework-Specific Findings (Enterprise Deduplicated)');
  if (gramEvaluation && gramEvaluation.frameworkProfiles.length > 0) {
    bodyText(
      `Enterprise-wide evaluation deduplicates ${gramEvaluation.deduplicatedControlCount} unique controls across ${gramEvaluation.totalFrameworkMappingCount} framework clause mappings so shared controls are never double-counted.`
    );
    gramEvaluation.frameworkProfiles.forEach((fp) => {
      ensureSpace(7, `${orgName} • Framework Findings`);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...navy);
      doc.text(`${fp.frameworkCode} — ${fp.frameworkName}`, margin, y);
      doc.setFont('courier', 'normal');
      doc.setTextColor(...slateDark);
      doc.text(
        `GRI: ${fp.griScore !== null ? `${fp.griScore.toFixed(1)}%` : 'Insuff.'} | Gates Failed: ${fp.failedGatesCount} | ${fp.recommendation}`,
        pageWidth - margin,
        y,
        { align: 'right' }
      );
      y += 4.5;
    });
    y += 2;
  } else {
    bodyText(`Active framework scope: ${frameworks.join(', ')}.`);
  }

  // 8. Critical Compliance Blockers
  sectionHeading('8. Critical Compliance Blockers (Mandatory Readiness Gates)');
  if (gramEvaluation && gramEvaluation.criticalBlockers.length > 0) {
    gramEvaluation.criticalBlockers.forEach((g) => {
      bodyText(
        `[${g.status}] ${g.name} (${g.frameworkCode} — ${g.requirementRef}) | Owner: ${g.assignedOwner} | Due: ${g.dueDate}. Reason: ${
          g.failureReason || g.regulatoryImplication
        } Remediation: ${g.recommendedRemediation}`,
        7.5
      );
    });
  } else {
    bodyText('Zero unresolved mandatory readiness gates detected across the active assessment scope.');
  }

  // 9. Risk Management Findings
  sectionHeading('9. Risk Management Findings (Inherent vs. Residual vs. Appetite)');
  if (gramAssessment) {
    bodyText(
      `Risk Identification Adequacy (assessed independently): ${gramAssessment.riskIdentificationAdequacyScore}/4. ${gramAssessment.riskIdentificationNotes}`
    );
    gramAssessment.risks.forEach((r) => {
      bodyText(
        `${r.code}: ${r.title} — Inherent ${r.inherentRiskScore}/25 → Residual ${r.residualRiskScore}/25 (Appetite ≤${r.riskAppetiteThreshold}, Target ≤${r.targetRiskScore}) | Status: ${r.treatmentStatus}${
          r.acceptanceOverridesMandatoryBlocked ? ' [ACCEPTANCE BLOCKED: MANDATORY REGULATION]' : ''
        }`,
        7.5
      );
    });
  }

  // 10. Institutional Maturity Assessment
  sectionHeading('10. Institutional & Governance Maturity Assessment');
  const matDim = gramEvaluation?.dimensions.INSTITUTIONAL_MATURITY;
  bodyText(
    `Institutional Maturity Score: ${matDim?.score !== null && matDim?.score !== undefined ? `${matDim.score.toFixed(1)}%` : 'Insufficient'} (Assurance: ${
      matDim?.assurancePercent ?? 0
    }%). Evaluates executive sponsorship, steering governance, competency training, dedicated compliance budgets, and policy review cycles.`
  );

  // 11. Evidence Assurance Findings
  sectionHeading('11. Evidence Assurance Findings & Verification Authority');
  const evDim = gramEvaluation?.dimensions.EVIDENCE_ASSURANCE;
  bodyText(
    `Evidence Assurance Score: ${evDim?.score !== null && evDim?.score !== undefined ? `${evDim.score.toFixed(1)}%` : 'Insufficient'}. S3 Locker Vault: grimsky-compliance-evidence (${
      evidence.length
    } synced artifacts). Uploaded files remain Submitted/Unverified until reviewed by an authorized Grimsky Advisor or Independent Auditor.`
  );

  // 12. Prioritized Remediation Recommendations
  sectionHeading('12. Prioritized Remediation Recommendations');
  if (gramEvaluation) {
    gramEvaluation.remediationPlan.slice(0, 6).forEach((rem, idx) => {
      bodyText(
        `${idx + 1}. [${rem.horizonLabel} · ${rem.dayWindow}] ${rem.title} (Criticality: ${rem.criticality}, Residual Risk: ${rem.residualRiskScore}/25, Est. GRI Lift: +${rem.expectedGriLift}%). Why: ${rem.whyItMatters} Action: ${rem.recommendedAction}`,
        7.5
      );
    });
  }

  // 13. 30-, 60- and 90-Day Action Plan
  sectionHeading('13. 30-, 60-, and 90-Day Action Plan');
  if (gramEvaluation) {
    (['30-Day', '60-Day', '90-Day'] as const).forEach((win) => {
      const items = gramEvaluation.remediationPlan.filter((r) => r.dayWindow === win);
      bodyText(
        `${win} Window (${items.length} actions): ${
          items.length > 0
            ? items.map((i) => `${i.title} [${i.ownerName}]`).join('; ')
            : 'Maintain scheduled monitoring cadence and periodic verification.'
        }`,
        7.5
      );
    });
  }

  // 14. Grimsky Advisor Observations
  sectionHeading('14. Grimsky Advisor Observations');
  bodyText(
    `Lead Advisor: ${gramAssessment?.advisorSignOff.advisorName || 'Caroline Ikiriinya'} | Sign-Off Status: ${
      gramAssessment?.advisorSignOff.isFinalized ? 'FINALIZED ADVISOR VALIDATION' : 'PROVISIONAL / PENDING FINAL SIGN-OFF'
    }. Observations: ${
      gramAssessment?.advisorSignOff.executiveObservations ||
      'Continue evidence verification and gate remediation prior to external audit fieldwork.'
    }`
  );

  // 15. Methodological Limitations & Disclaimers
  sectionHeading('15. Methodological Limitations & Disclaimers');
  bodyText(
    'IMPORTANT DISCLAIMER: The Grimsky Readiness Assessment Methodology (GRAM) is a proprietary organizational assessment and audit-preparation instrument. A Grimsky Readiness Index score, maturity tier, or preparation recommendation does NOT constitute legal advice, statutory compliance determination, regulatory approval, ISO certification, or an independent AICPA SOC 2 examination/attestation. Assessment Assurance represents the proportion of assessed indicators supported by authorized verification and is not a statistical probability or confidence interval. Initial dimension weights and thresholds are provisional pending ongoing multi-client pilot calibration.',
    7.5,
    slateMuted
  );

  // 16. Supporting Assessment Results & Appendices
  sectionHeading('16. Appendix — Supporting Indicator Traceability & Telemetry Summary');
  if (gramAssessment) {
    gramAssessment.indicators.forEach((ind) => {
      const eff = getEffectiveIndicatorScore(ind);
      bodyText(
        `${ind.code} [${ind.dimensionId}] ${ind.title} | Criticality: ${ind.criticality} | State: ${ind.assessmentState} | Client Reported: ${
          ind.clientReportedScore ?? 'N/A'
        }/4 | Validated: ${eff ?? 'N/A'}/4`,
        7
      );
    });
  }
  const passTel = telemetry.filter((t) => t.lastStatus === 'PASS').length;
  bodyText(
    `Live Telemetry Snapshot: ${passTel}/${telemetry.length} automated connector checks passing across AWS, GitHub, Google Workspace, and MDM.`,
    7.5
  );

  // Page Footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...slateMuted);
    doc.text(
      `Grimsky Readiness (${gramEvaluation?.methodologyVersion || 'GRAM v2.1'}) • Founder & Lead Architect: Caroline Ikiriinya • Confidential`,
      margin,
      pageHeight - 7
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  const filename = `Grimsky_GRAM_Readiness_Report_${orgSlug}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}
