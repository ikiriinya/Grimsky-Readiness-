// ==============================================================================
// GRIMSKY READINESS — Multidimensional GRAM Word (.doc) Report Exporter
// File: src/utils/generateWordReport.ts
// Founder & Lead Architect: Caroline Ikiriinya
// Exports the full 16-section Grimsky Readiness Report in Microsoft Word format
// clearly labeling provisional, self-reported, and advisor-verified findings.
// ==============================================================================

import { GramAssessmentRecord, GramEvaluationResult } from '../types/gram';
import { getEffectiveIndicatorScore } from '../engine/gramScoringEngine';

function esc(str: string | number | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function generateGramWordReport(
  assessment: GramAssessmentRecord,
  evaluation: GramEvaluationResult
): void {
  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const griDisplay =
    evaluation.griScore !== null
      ? `${evaluation.griScore.toFixed(1)}% (${evaluation.maturityTier})`
      : 'Insufficient assessment data';

  const dimensionRows = evaluation.dimensionList
    .map(
      (d) => `
      <tr>
        <td><strong>${esc(d.name)}</strong></td>
        <td style="text-align:right">${d.weight}%</td>
        <td style="text-align:right"><strong>${d.score !== null ? `${d.score.toFixed(1)}%` : 'Insufficient'}</strong></td>
        <td style="text-align:right">${d.previousScore !== null ? `${d.previousScore}%` : '—'}</td>
        <td style="text-align:right">${d.completenessPercent}%</td>
        <td style="text-align:right">${d.assurancePercent}%</td>
        <td>${esc(d.highestPriorityAction)}</td>
      </tr>`
    )
    .join('');

  const frameworkRows = evaluation.frameworkProfiles
    .map(
      (fp) => `
      <tr>
        <td><strong>${esc(fp.frameworkCode)}</strong> — ${esc(fp.frameworkName)}</td>
        <td>${esc(fp.jurisdiction)}</td>
        <td style="text-align:right">${fp.griScore !== null ? `${fp.griScore.toFixed(1)}%` : 'Insufficient'}</td>
        <td style="text-align:right">${fp.completenessPercent}% / ${fp.assurancePercent}%</td>
        <td style="text-align:right">${fp.failedGatesCount}F / ${fp.pendingGatesCount}P</td>
        <td>${esc(fp.recommendation)}</td>
      </tr>`
    )
    .join('');

  const blockerRows =
    evaluation.criticalBlockers.length > 0
      ? evaluation.criticalBlockers
          .map(
            (g) => `
        <tr>
          <td><strong>${esc(g.code)}</strong> (${esc(g.status)})</td>
          <td>${esc(g.name)}<br/><em>${esc(g.requirementRef)}</em></td>
          <td>${esc(g.frameworkCode)}</td>
          <td>${esc(g.failureReason || g.regulatoryImplication)}</td>
          <td>${esc(g.recommendedRemediation)}</td>
          <td>${esc(g.assignedOwner)} (${esc(g.dueDate)})</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="6">Zero unresolved mandatory readiness gates across the active scope.</td></tr>`;

  const riskRows = assessment.risks
    .map(
      (r) => `
      <tr>
        <td><strong>${esc(r.code)}</strong> ${esc(r.title)}</td>
        <td style="text-align:right">${r.inherentRiskScore}/25</td>
        <td style="text-align:right">${r.residualRiskScore}/25</td>
        <td style="text-align:right">≤${r.riskAppetiteThreshold}</td>
        <td>${esc(r.treatmentStatus)}${r.acceptanceOverridesMandatoryBlocked ? ' (BLOCKED: Mandatory Regulation)' : ''}</td>
        <td>${esc(r.ownerName)}</td>
      </tr>`
    )
    .join('');

  const remediationRows = evaluation.remediationPlan
    .slice(0, 10)
    .map(
      (rem, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(rem.horizonLabel)}</strong> (${esc(rem.dayWindow)})</td>
        <td>${esc(rem.title)}</td>
        <td>${esc(rem.whyItMatters)}</td>
        <td>${esc(rem.recommendedAction)}</td>
        <td style="text-align:right">+${rem.expectedGriLift}%</td>
      </tr>`
    )
    .join('');

  const appendixRows = assessment.indicators
    .map((ind) => {
      const eff = getEffectiveIndicatorScore(ind);
      return `
      <tr>
        <td><strong>${esc(ind.code)}</strong></td>
        <td>${esc(ind.dimensionId)}</td>
        <td>${esc(ind.title)}</td>
        <td>${esc(ind.criticality)}</td>
        <td>${esc(ind.assessmentState)}</td>
        <td style="text-align:right">${ind.clientReportedScore ?? 'N/A'}/4</td>
        <td style="text-align:right">${eff ?? 'N/A'}/4</td>
      </tr>`;
    })
    .join('');

  const htmlDoc = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>Grimsky Readiness Report — ${esc(assessment.organizationName)}</title>
  <style>
    body { font-family: 'IBM Plex Sans', Calibri, Arial, sans-serif; color: #0f172a; font-size: 10.5pt; line-height: 1.45; }
    h1 { color: #00205b; border-bottom: 2px solid #00205b; padding-bottom: 6px; font-size: 18pt; }
    h2 { color: #00205b; margin-top: 20px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; font-size: 13pt; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 14px; font-size: 9pt; }
    th { background: #00205b; color: #ffffff; text-align: left; padding: 6px; }
    td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: top; }
    .meta { color: #475569; font-size: 9.5pt; margin-bottom: 12px; }
    .callout { background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px 12px; margin: 10px 0; }
    .disclaimer { background: #fffbeb; border: 1px solid #fde68a; padding: 10px; font-size: 9pt; color: #78350f; }
  </style>
</head>
<body>
  <h1>Grimsky Readiness — Multidimensional Assessment Report</h1>
  <p class="meta">
    <strong>Organization:</strong> ${esc(assessment.organizationName)} (${esc(assessment.organizationSlug)}) &nbsp;|&nbsp;
    <strong>Date:</strong> ${esc(dateStr)} &nbsp;|&nbsp;
    <strong>Methodology:</strong> ${esc(evaluation.methodologyVersion)} &nbsp;|&nbsp;
    <strong>Lead Architect:</strong> Caroline Ikiriinya
    ${assessment.isDemonstrationData ? ' &nbsp;|&nbsp; <strong>[DEMONSTRATION DATA]</strong>' : ''}
  </p>

  <h2>1. Executive Summary</h2>
  <div class="callout">
    <p><strong>Overall Grimsky Readiness Index (GRI):</strong> ${esc(griDisplay)}</p>
    <p><strong>Audit / Compliance Preparation Recommendation:</strong> ${esc(evaluation.recommendation)}</p>
    <p><strong>Finding Verification Status:</strong> ${evaluation.isProvisional ? 'PROVISIONAL (contains self-reported or pending indicators)' : 'ADVISOR-VALIDATED'}</p>
    <p>${esc(evaluation.recommendationReasons.join(' '))}</p>
  </div>

  <h2>2. Organizational Assessment Scope</h2>
  <p><strong>Industry:</strong> ${esc(assessment.industry)} &nbsp;|&nbsp; <strong>Assessment Period:</strong> ${esc(assessment.assessmentPeriod)} &nbsp;|&nbsp; <strong>Jurisdictions:</strong> ${esc(assessment.jurisdictions.join(', '))} &nbsp;|&nbsp; <strong>Active Frameworks:</strong> ${esc(assessment.activeFrameworks.join(', '))}</p>

  <h2>3. Assessment Methodology and Version</h2>
  <p>Evaluated using <strong>${esc(evaluation.methodologyVersion)}</strong>. Six independently measurable dimensions are scored on 0–4 rubrics weighted by control criticality (Critical=4, High=3, Moderate=2, Low=1), paired with a separate non-compensatory Mandatory Readiness Gate decision engine.</p>

  <h2>4. Overall Grimsky Readiness Index &amp; 5. Completeness and Assurance</h2>
  <table>
    <tr><th>Metric</th><th>Value</th><th>Definition &amp; Traceability</th></tr>
    <tr><td><strong>Grimsky Readiness Index (GRI)</strong></td><td>${esc(griDisplay)}</td><td>Weighted performance across all 6 dimensions.</td></tr>
    <tr><td><strong>Assessment Completeness</strong></td><td>${evaluation.completenessPercent}% (${evaluation.assessedIndicators}/${evaluation.totalApplicableIndicators})</td><td>Proportion of applicable indicators assessed (${evaluation.excludedApprovedCount} approved N/A excluded).</td></tr>
    <tr><td><strong>Assessment Assurance</strong></td><td>${evaluation.assurancePercent}% (${evaluation.verifiedIndicators}/${evaluation.assessedIndicators})</td><td>Proportion of assessed results independently verified by Grimsky Advisor or External Auditor (not a statistical probability).</td></tr>
    <tr><td><strong>Mandatory Readiness Gates</strong></td><td>${evaluation.criticalBlockers.length} Unresolved / ${evaluation.passedGates.length} Passed</td><td>Non-compensatory compliance blockers.</td></tr>
  </table>

  <h2>6. Six-Dimensional Readiness Profile</h2>
  <table>
    <tr><th>Dimension</th><th>Weight</th><th>Current</th><th>Previous</th><th>Completeness</th><th>Assurance</th><th>Highest-Priority Action</th></tr>
    ${dimensionRows}
  </table>

  <h2>7. Framework-Specific Findings</h2>
  <p>Enterprise aggregation evaluates ${evaluation.deduplicatedControlCount} unique controls once across ${evaluation.totalFrameworkMappingCount} framework clause mappings to prevent double-counting while retaining independent framework assessments.</p>
  <table>
    <tr><th>Framework</th><th>Jurisdiction</th><th>GRI</th><th>Comp / Assur</th><th>Gates (F/P)</th><th>Preparation Recommendation</th></tr>
    ${frameworkRows}
  </table>

  <h2>8. Critical Compliance Blockers</h2>
  <table>
    <tr><th>Gate</th><th>Requirement</th><th>Framework</th><th>Failure / Implication</th><th>Recommended Remediation</th><th>Owner / Due</th></tr>
    ${blockerRows}
  </table>

  <h2>9. Risk Management Findings</h2>
  <p><strong>Risk Identification Adequacy (Assessed Independently):</strong> ${assessment.riskIdentificationAdequacyScore}/4 — ${esc(assessment.riskIdentificationNotes)}</p>
  <table>
    <tr><th>Risk</th><th>Inherent</th><th>Residual</th><th>Appetite</th><th>Treatment Status</th><th>Owner</th></tr>
    ${riskRows}
  </table>

  <h2>10. Institutional Maturity Assessment</h2>
  <p><strong>Score:</strong> ${evaluation.dimensions.INSTITUTIONAL_MATURITY.score ?? 'Insufficient'}% (Assurance: ${evaluation.dimensions.INSTITUTIONAL_MATURITY.assurancePercent}%). Captures leadership commitment, governance steering committees, staff competency, training cycles, and resource sustainability.</p>

  <h2>11. Evidence Assurance Findings</h2>
  <p><strong>Score:</strong> ${evaluation.dimensions.EVIDENCE_ASSURANCE.score ?? 'Insufficient'}% (Assurance: ${evaluation.dimensions.EVIDENCE_ASSURANCE.assurancePercent}%). Uploading an artifact records it as Submitted (Unverified) and never automatically certifies a control.</p>

  <h2>12. Prioritized Remediation Recommendations</h2>
  <table>
    <tr><th>#</th><th>Horizon</th><th>Action Item</th><th>Why It Matters</th><th>Recommended Action</th><th>Est. Lift</th></tr>
    ${remediationRows}
  </table>

  <h2>13. 30-, 60-, and 90-Day Action Plan</h2>
  <ul>
    <li><strong>30-Day Immediate Priorities:</strong> ${esc(evaluation.remediationPlan.filter((r) => r.dayWindow === '30-Day').map((r) => r.title).join('; ') || 'No immediate blockers.')}</li>
    <li><strong>60-Day Short/Medium Remediation:</strong> ${esc(evaluation.remediationPlan.filter((r) => r.dayWindow === '60-Day').map((r) => r.title).join('; ') || 'Maintain scheduled cadence.')}</li>
    <li><strong>90-Day Institutional Development:</strong> ${esc(evaluation.remediationPlan.filter((r) => r.dayWindow === '90-Day').map((r) => r.title).join('; ') || 'Quarterly governance review.')}</li>
  </ul>

  <h2>14. Grimsky Advisor Observations</h2>
  <p><strong>Lead Advisor:</strong> ${esc(assessment.advisorSignOff.advisorName)} (${assessment.advisorSignOff.isFinalized ? 'Advisor-Validated Sign-Off' : 'Provisional Review'})</p>
  <p>${esc(assessment.advisorSignOff.executiveObservations)}</p>

  <h2>15. Methodological Limitations and Disclaimers</h2>
  <div class="disclaimer">
    The Grimsky Readiness Assessment Methodology (GRAM) is an organizational preparation and gap-assessment instrument. Neither the Grimsky Readiness Index nor any preparation recommendation constitutes legal compliance, statutory determination, formal ISO certification, or independent external audit attestation. All initial weights and thresholds remain provisional pending ongoing multi-client pilot calibration.
  </div>

  <h2>16. Supporting Assessment Results and Appendices</h2>
  <table>
    <tr><th>Code</th><th>Dimension</th><th>Indicator</th><th>Criticality</th><th>Verification State</th><th>Client Score</th><th>Validated Score</th></tr>
    ${appendixRows}
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', htmlDoc], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Grimsky_GRAM_Readiness_Report_${assessment.organizationSlug}_${new Date().toISOString().slice(0, 10)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
