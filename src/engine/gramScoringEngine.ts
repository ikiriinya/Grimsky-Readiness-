// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Multidimensional Scoring Engine
// Founder & Lead Architect: Caroline Ikiriinya
//
// Core Guarantees:
// 1. Independently calculates all 6 dimensions from weighted indicators (0-4 scale).
// 2. Separates Readiness (GRI), Assessment Completeness, and Assessment Assurance.
// 3. Enforces Non-Compensatory Mandatory Readiness Gates (high GRI never bypasses).
// 4. Never silently excludes missing or unapproved N/A indicators.
// 5. Deduplicates shared controls at Enterprise level while keeping framework scores distinct.
// ==============================================================================

import {
  GramAssessmentRecord,
  GramDimensionDefinition,
  GramDimensionId,
  GramEvaluationResult,
  GramIndicator,
  DimensionCalculationTrace,
  MethodologyVersionConfig,
  ReadinessMaturityTier,
  PreparationRecommendation,
  PrioritizedRemediationItem,
  RemediationHorizon,
  FrameworkReadinessProfile,
  CRITICALITY_WEIGHTS,
  MandatoryReadinessGate,
  ReviewerAssessmentSample,
} from '../types/gram';
import { FRAMEWORKS } from '../data/complianceData';

export const GRAM_DIMENSION_DEFINITIONS: GramDimensionDefinition[] = [
  {
    id: 'CONTROL_IMPLEMENTATION',
    code: 'D1',
    name: 'Control Implementation',
    shortName: 'Implementation',
    defaultWeight: 25,
    description:
      'Assesses the extent to which applicable organizational, technical, and administrative controls are designed, owned, deployed across relevant units, and backed by policies and corrective actions.',
    keyPrinciple:
      'Unassessed controls are never treated as implemented or not applicable; exclusions require documented approval.',
    rubric: [
      { score: 0, label: 'Not implemented', description: 'Control does not exist; no documented procedure or technical deployment.' },
      { score: 1, label: 'Implementation planned', description: 'Control requirements acknowledged with roadmap or owner assigned, not yet deployed.' },
      { score: 2, label: 'Partially implemented', description: 'Control deployed in select teams or environments; material coverage gaps remain.' },
      { score: 3, label: 'Substantially implemented', description: 'Control deployed across primary scope with minor configuration or unit gaps.' },
      { score: 4, label: 'Fully implemented', description: 'Control fully deployed across all applicable units with defined ownership and policies.' },
    ],
  },
  {
    id: 'EVIDENCE_ASSURANCE',
    code: 'D2',
    name: 'Evidence Assurance',
    shortName: 'Evidence',
    defaultWeight: 20,
    description:
      'Assesses whether compliance claims are backed by reliable, relevant, complete, current, and independently verifiable evidence with clear provenance.',
    keyPrinciple:
      'Uploading a document never automatically verifies a control; Advisor review is distinct from Independent Auditor attestation.',
    rubric: [
      { score: 0, label: 'No supporting evidence', description: 'No artifacts, records, or logs provided to substantiate the control.' },
      { score: 1, label: 'Self-reported or unsubstantiated', description: 'Attestation relies solely on narrative assertion or unverified self-declaration.' },
      { score: 2, label: 'Submitted, incomplete or unverified', description: 'Artifacts uploaded to evidence locker but incomplete, outdated, or pending review.' },
      { score: 3, label: 'Reviewed and substantially adequate', description: 'Grimsky Advisor reviewed artifacts; substantially supports criteria with minor gaps.' },
      { score: 4, label: 'Current, sufficient & independently verified', description: 'Current, complete, tamper-evident artifacts independently verified against criteria.' },
    ],
  },
  {
    id: 'OPERATIONAL_EFFECTIVENESS',
    code: 'D3',
    name: 'Operational Effectiveness',
    shortName: 'Effectiveness',
    defaultWeight: 20,
    description:
      'Assesses whether implemented controls function consistently as intended in live organizational operations over the required observation period.',
    keyPrinciple:
      'Effectiveness is never inferred from a policy or uploaded document; controls without testing carry an explicit "Not tested" state.',
    rubric: [
      { score: 0, label: 'Demonstrably ineffective or absent', description: 'Testing or telemetry reveals control fails to prevent/detect target risk.' },
      { score: 1, label: 'Operates inconsistently', description: 'Control executes sporadically with recurring exceptions or manual workarounds.' },
      { score: 2, label: 'Operates with material deficiencies', description: 'Control active but telemetry or sampling exposes material operational gaps.' },
      { score: 3, label: 'Generally operates as intended', description: 'Control operates reliably with minor isolated exceptions remediated promptly.' },
      { score: 4, label: 'Effectiveness demonstrated over period', description: 'Consistent operating effectiveness proven via testing across observation window.' },
    ],
  },
  {
    id: 'RISK_MANAGEMENT',
    code: 'D4',
    name: 'Risk Management',
    shortName: 'Risk management',
    defaultWeight: 15,
    description:
      'Assesses organizational capacity to identify, classify, evaluate, treat, and continuously monitor compliance and security risks (inherent vs. residual vs. target risk).',
    keyPrinciple:
      'A low count of recorded risks never inflates readiness; risk acceptance cannot override mandatory regulatory obligations.',
    rubric: [
      { score: 0, label: 'No structured risk process', description: 'No risk register, assessment methodology, or defined risk ownership.' },
      { score: 1, label: 'Informal or reactive risk management', description: 'Risks addressed ad hoc after incidents; no consistent likelihood/impact scoring.' },
      { score: 2, label: 'Documented, inconsistently implemented', description: 'Risk register exists but residual risk tracking or treatment plans lag.' },
      { score: 3, label: 'Structured and actively managed', description: 'Defined inherent/residual scoring, risk appetite, owners, and active mitigation.' },
      { score: 4, label: 'Systematic & continuously improved', description: 'Integrated enterprise risk monitoring, board tolerance oversight, and reassessment.' },
    ],
  },
  {
    id: 'INSTITUTIONAL_MATURITY',
    code: 'D5',
    name: 'Institutional & Governance Maturity',
    shortName: 'Maturity',
    defaultWeight: 10,
    description:
      'Assesses leadership commitment, governance committees, accountability, staff competencies, training, resource allocation, policy review cycles, and continuous learning.',
    keyPrinciple:
      'Measures sustainable institutional capacity behind compliance rather than counting checklists.',
    rubric: [
      { score: 0, label: 'Absent', description: 'No executive sponsorship, governance charter, or compliance accountability.' },
      { score: 1, label: 'Initial and reactive', description: 'Heroic individual effort triggered by customer questionnaires or urgent audits.' },
      { score: 2, label: 'Developing and repeatable', description: 'Core roles and policies established; review cycles and training still maturing.' },
      { score: 3, label: 'Established and institutionalized', description: 'Formal steering committee, budgeted resources, recurring training and reporting.' },
      { score: 4, label: 'Managed and continuously improving', description: 'Metrics-driven governance, board oversight, and proactive institutional learning.' },
    ],
  },
  {
    id: 'REGULATORY_COVERAGE',
    code: 'D6',
    name: 'Regulatory Coverage',
    shortName: 'Coverage',
    defaultWeight: 10,
    description:
      'Assesses completeness and rigor of jurisdiction scoping, applicability determination, cross-framework obligation mapping, exclusion governance, and regulatory change monitoring.',
    keyPrinciple:
      'Evaluates mapping completeness and regulatory currency—mapping a requirement to a control does not mean it is satisfied.',
    rubric: [
      { score: 0, label: 'Applicable obligations not identified', description: 'No jurisdictional scoping or inventory of mandatory compliance obligations.' },
      { score: 1, label: 'Partial identification of obligations', description: 'Major frameworks named but specific clauses, local laws, or versions unmapped.' },
      { score: 2, label: 'Identified, incompletely mapped', description: 'Obligations listed but incomplete control linkage or undocumented exclusions.' },
      { score: 3, label: 'Substantially mapped and assigned', description: 'Mandatory obligations mapped to controls with documented framework alignment.' },
      { score: 4, label: 'Comprehensively mapped & reviewed', description: 'Full multi-jurisdiction obligation traceability, currency tracking, and reviews.' },
    ],
  },
];

export const DEFAULT_METHODOLOGY_CONFIG: MethodologyVersionConfig = {
  version: 'GRAM v2.1 (Provisional)',
  status: 'PROVISIONAL',
  effectiveDate: '2026-01-15',
  authoredBy: 'Caroline Ikiriinya',
  weights: {
    CONTROL_IMPLEMENTATION: 25,
    EVIDENCE_ASSURANCE: 20,
    OPERATIONAL_EFFECTIVENESS: 20,
    RISK_MANAGEMENT: 15,
    INSTITUTIONAL_MATURITY: 10,
    REGULATORY_COVERAGE: 10,
  },
  minCompletenessThreshold: 60,
  auditReadyCompletenessThreshold: 95,
  auditReadyAssuranceThreshold: 85,
  auditReadyMinGri: 85,
  auditReadyMinDimension: 70,
  changeNotes:
    'Initial six-dimensional GRAM methodology baseline with non-compensatory mandatory readiness gates and independent assurance tracking. Thresholds marked provisional pending multi-client pilot calibration.',
};

export function validateWeightsSum(weights: Record<GramDimensionId, number>): boolean {
  const sum = Object.values(weights).reduce((acc, val) => acc + val, 0);
  return Math.abs(sum - 100) < 0.01;
}

export function classifyReadinessMaturity(
  griScore: number | null,
  isInsufficientData: boolean
): ReadinessMaturityTier {
  if (isInsufficientData || griScore === null) {
    return 'Insufficient assessment data';
  }
  if (griScore >= 90) return 'High readiness';
  if (griScore >= 80) return 'Advanced';
  if (griScore >= 60) return 'Established';
  if (griScore >= 40) return 'Developing';
  return 'Foundational';
}

/**
 * Checks whether an indicator is legitimately excluded from the scoring denominator.
 * Only approved exclusions with documented justification are excluded!
 */
export function isApprovedExclusion(ind: GramIndicator): boolean {
  return (
    ind.assessmentState === 'NOT_APPLICABLE' &&
    ind.exclusion?.approvalStatus === 'APPROVED' &&
    Boolean(ind.exclusion?.justification?.trim())
  );
}

/**
 * Checks if an indicator counts as verified for Assessment Assurance.
 * Uploading a document alone does NOT verify an indicator.
 */
export function isIndicatorVerified(ind: GramIndicator): boolean {
  if (ind.assessmentState === 'VERIFIED') return true;
  if (ind.assessmentState === 'ADVISOR_REVIEWED') {
    // For Evidence Assurance dimension, require at least one verified evidence artifact
    if (ind.dimensionId === 'EVIDENCE_ASSURANCE') {
      return ind.evidenceRefs.some(
        (e) =>
          e.classification === 'VERIFIED' &&
          (e.verificationAuthority === 'GRIMSKY_ADVISOR' ||
            e.verificationAuthority === 'INDEPENDENT_AUDITOR')
      );
    }
    return true;
  }
  return false;
}

/**
 * Computes effective indicator score (0-4) enforcing methodological guardrails:
 * - Unassessed returns null (never treated as implemented or excluded).
 * - Operational Effectiveness with testingRecord.classification === 'NOT_TESTED' cannot claim >=3.
 * - Evidence Assurance with only unverified/missing evidence cannot score 4.
 */
export function getEffectiveIndicatorScore(ind: GramIndicator): number | null {
  if (isApprovedExclusion(ind)) return null;
  if (ind.assessmentState === 'NOT_ASSESSED' || ind.rawScore === null) return null;

  let score = Math.max(0, Math.min(4, ind.rawScore));

  // Guardrail: Operational effectiveness cannot claim high effectiveness if NOT_TESTED
  if (
    ind.dimensionId === 'OPERATIONAL_EFFECTIVENESS' &&
    ind.testingRecord?.classification === 'NOT_TESTED'
  ) {
    return null; // Unverified / not tested remains distinct from tested pass
  }

  // Guardrail: Evidence Assurance cannot reach 4 without verified evidence
  if (ind.dimensionId === 'EVIDENCE_ASSURANCE' && score >= 4) {
    const hasVerified = ind.evidenceRefs.some(
      (e) =>
        e.classification === 'VERIFIED' &&
        (e.verificationAuthority === 'GRIMSKY_ADVISOR' ||
          e.verificationAuthority === 'INDEPENDENT_AUDITOR')
    );
    if (!hasVerified) {
      score = Math.min(score, 2);
    }
  }

  return score;
}

/**
 * Evaluates a subset of indicators for a single dimension using weighted formula:
 * Dimension Score = 100 * Sum(Weight_i * Score_i) / Sum(Weight_i * 4)
 * Note: Unassessed applicable indicators stay in the denominator OR are explicitly
 * tracked in completeness; to prevent missing data from inflating scores, we compute
 * score over assessed indicators while strictly reporting completeness & provisional flags,
 * AND if completeness < 40% for a dimension, mark it provisional.
 */
function calculateDimensionTrace(
  dimDef: GramDimensionDefinition,
  dimIndicators: GramIndicator[],
  weight: number,
  riskIdentificationAdequacyScore?: number
): DimensionCalculationTrace {
  const approvedExclusions = dimIndicators.filter(isApprovedExclusion);
  const applicableIndicators = dimIndicators.filter((i) => !isApprovedExclusion(i));

  let weightedScoreSum = 0;
  let maxPossibleAssessedWeightedScore = 0;
  let prevWeightedScoreSum = 0;
  let prevMaxPossibleWeightedScore = 0;

  let assessedCount = 0;
  let verifiedCount = 0;
  let unassessedCount = 0;
  let outstandingIssuesCount = 0;

  applicableIndicators.forEach((ind) => {
    const w = ind.indicatorWeight || CRITICALITY_WEIGHTS[ind.criticality] || 2;
    const effScore = getEffectiveIndicatorScore(ind);

    if (effScore !== null) {
      assessedCount += 1;
      weightedScoreSum += w * effScore;
      maxPossibleAssessedWeightedScore += w * 4;
      if (isIndicatorVerified(ind)) {
        verifiedCount += 1;
      }
      if (effScore <= 2 || ind.deficiencies.length > 0) {
        outstandingIssuesCount += 1;
      }
    } else {
      unassessedCount += 1;
      outstandingIssuesCount += 1;
    }

    if (ind.previousScore !== null && ind.previousScore !== undefined) {
      prevWeightedScoreSum += w * ind.previousScore;
      prevMaxPossibleWeightedScore += w * 4;
    }
  });

  // For Risk Management (D4), include the separately assessed Risk Identification Adequacy
  // so that having very few logged risks cannot artificially inflate the score.
  if (
    dimDef.id === 'RISK_MANAGEMENT' &&
    riskIdentificationAdequacyScore !== undefined &&
    applicableIndicators.length > 0
  ) {
    const adequacyWeight = 4; // Critical weight for risk identification rigor
    weightedScoreSum += adequacyWeight * riskIdentificationAdequacyScore;
    maxPossibleAssessedWeightedScore += adequacyWeight * 4;
  }

  const totalApplicable = applicableIndicators.length;
  const completenessPercent =
    totalApplicable > 0 ? Math.round((assessedCount / totalApplicable) * 100) : 0;
  const assurancePercent =
    assessedCount > 0 ? Math.round((verifiedCount / assessedCount) * 100) : 0;

  const score =
    maxPossibleAssessedWeightedScore > 0
      ? Math.round((100 * weightedScoreSum) / maxPossibleAssessedWeightedScore * 10) / 10
      : null;

  const previousScore =
    prevMaxPossibleWeightedScore > 0
      ? Math.round((100 * prevWeightedScoreSum) / prevMaxPossibleWeightedScore * 10) / 10
      : null;

  const delta =
    score !== null && previousScore !== null
      ? Math.round((score - previousScore) * 10) / 10
      : null;

  // Determine highest priority recommended action for this dimension
  const sortedActionCandidates = [...applicableIndicators]
    .filter((i) => (getEffectiveIndicatorScore(i) ?? -1) < 4 || i.deficiencies.length > 0)
    .sort((a, b) => {
      const aUnassessed = getEffectiveIndicatorScore(a) === null ? 1 : 0;
      const bUnassessed = getEffectiveIndicatorScore(b) === null ? 1 : 0;
      const aCrit = CRITICALITY_WEIGHTS[a.criticality];
      const bCrit = CRITICALITY_WEIGHTS[b.criticality];
      if (bCrit !== aCrit) return bCrit - aCrit;
      if (bUnassessed !== aUnassessed) return bUnassessed - aUnassessed;
      return (getEffectiveIndicatorScore(a) ?? 0) - (getEffectiveIndicatorScore(b) ?? 0);
    });

  const topCandidate = sortedActionCandidates[0];
  const highestPriorityAction = topCandidate
    ? topCandidate.recommendedAction ||
      (getEffectiveIndicatorScore(topCandidate) === null
        ? `Complete initial assessment for ${topCandidate.title}`
        : `Remediate gaps in ${topCandidate.title}`)
    : 'Maintain continuous monitoring and scheduled review cadence.';

  return {
    dimensionId: dimDef.id,
    name: dimDef.name,
    shortName: dimDef.shortName,
    weight,
    score,
    previousScore,
    delta,
    weightedScoreSum: Math.round(weightedScoreSum * 10) / 10,
    maxPossibleWeightedScore: Math.round(maxPossibleAssessedWeightedScore * 10) / 10,
    totalApplicableIndicators: totalApplicable,
    assessedIndicators: assessedCount,
    verifiedIndicators: verifiedCount,
    notApplicableIndicators: approvedExclusions.length,
    unassessedIndicators: unassessedCount,
    completenessPercent,
    assurancePercent,
    outstandingIssuesCount,
    highestPriorityAction,
    isProvisional: completenessPercent < 100 || assurancePercent < 80,
  };
}

/**
 * Non-compensatory Readiness Decision Engine.
 * Evaluates aggregate GRI, minimum dimension floor, completeness, assurance,
 * and mandatory readiness gates to determine the preparation recommendation.
 */
export function evaluatePreparationRecommendation(params: {
  griScore: number | null;
  isInsufficientData: boolean;
  dimensionScores: (number | null)[];
  completenessPercent: number;
  assurancePercent: number;
  gates: MandatoryReadinessGate[];
  config: MethodologyVersionConfig;
  advisorValidated?: boolean;
}): { recommendation: PreparationRecommendation; reasons: string[] } {
  const {
    griScore,
    isInsufficientData,
    dimensionScores,
    completenessPercent,
    assurancePercent,
    gates,
    config,
    advisorValidated,
  } = params;

  const reasons: string[] = [];

  const applicableGates = gates.filter((g) => g.status !== 'NOT_APPLICABLE');
  const failedGates = applicableGates.filter((g) => g.status === 'FAILED');
  const pendingGates = applicableGates.filter((g) => g.status === 'PENDING_VERIFICATION');

  // 1. Insufficient assessment coverage -> Assessment incomplete
  if (isInsufficientData || griScore === null || completenessPercent < config.minCompletenessThreshold) {
    reasons.push(
      `Assessment completeness is ${completenessPercent}%, below the ${config.minCompletenessThreshold}% minimum threshold required for a definitive readiness index.`
    );
    return { recommendation: 'Assessment incomplete', reasons };
  }

  // 2. Non-compensatory gate failures -> Significant remediation required (even if GRI is 95%!)
  if (failedGates.length > 0) {
    reasons.push(
      `${failedGates.length} mandatory readiness gate${failedGates.length > 1 ? 's' : ''} failed (${failedGates.map((g) => g.name).slice(0, 2).join('; ')}). High aggregate scores cannot compensate for mandatory gate failures.`
    );
    return { recommendation: 'Significant remediation required', reasons };
  }

  // 3. Low GRI or severe dimension deficit -> Significant remediation required
  const validDimScores = dimensionScores.filter((s): s is number => s !== null);
  const minDimScore = validDimScores.length > 0 ? Math.min(...validDimScores) : 0;

  if (griScore < 60 || minDimScore < 50) {
    if (griScore < 60) {
      reasons.push(`Aggregate Grimsky Readiness Index (${griScore}%) is below the Established threshold (60%).`);
    }
    if (minDimScore < 50) {
      reasons.push(`At least one readiness dimension scored ${minDimScore}%, below the critical floor of 50%.`);
    }
    return { recommendation: 'Significant remediation required', reasons };
  }

  // 4. Pending gates or moderate gaps -> Preparing for review
  if (
    pendingGates.length > 0 ||
    griScore < config.auditReadyMinGri ||
    minDimScore < config.auditReadyMinDimension ||
    completenessPercent < config.auditReadyCompletenessThreshold
  ) {
    if (pendingGates.length > 0) {
      reasons.push(`${pendingGates.length} mandatory readiness gate${pendingGates.length > 1 ? 's remain' : ' remains'} pending verification.`);
    }
    if (griScore < config.auditReadyMinGri) {
      reasons.push(`Aggregate GRI (${griScore}%) is below the audit-preparation benchmark (${config.auditReadyMinGri}%).`);
    }
    if (minDimScore < config.auditReadyMinDimension) {
      reasons.push(`Lowest dimension score (${minDimScore}%) is below the ${config.auditReadyMinDimension}% balanced dimension floor.`);
    }
    if (completenessPercent < config.auditReadyCompletenessThreshold) {
      reasons.push(`Assessment completeness (${completenessPercent}%) must reach ${config.auditReadyCompletenessThreshold}% before advisor sign-off.`);
    }
    return { recommendation: 'Preparing for review', reasons };
  }

  // 5. High GRI & all gates passed, check Assurance & Advisor validation
  if (assurancePercent < config.auditReadyAssuranceThreshold || !advisorValidated) {
    if (assurancePercent < config.auditReadyAssuranceThreshold) {
      reasons.push(
        `Assessment assurance (${assurancePercent}%) is below the ${config.auditReadyAssuranceThreshold}% independent verification threshold.`
      );
    }
    if (!advisorValidated) {
      reasons.push('All technical criteria and gates are met; awaiting formal Grimsky Advisor sign-off.');
    }
    return { recommendation: 'Ready for advisor validation', reasons };
  }

  // 6. All non-compensatory criteria satisfied
  reasons.push(
    `All ${applicableGates.length} mandatory readiness gates passed, aggregate GRI (${griScore}%) exceeds ${config.auditReadyMinGri}%, every dimension meets ≥${config.auditReadyMinDimension}%, completeness is ${completenessPercent}%, and advisor assurance is ${assurancePercent}%.`
  );
  return {
    recommendation: 'Recommended for independent audit or external review',
    reasons,
  };
}

/**
 * Generates risk-based prioritized remediation plan combining failed/pending gates,
 * unacceptable residual risks, and deficient/unassessed indicators.
 */
function buildRemediationPlan(
  indicators: GramIndicator[],
  gates: MandatoryReadinessGate[],
  assessment: GramAssessmentRecord,
  config: MethodologyVersionConfig
): PrioritizedRemediationItem[] {
  const items: PrioritizedRemediationItem[] = [];

  // 1. Mandatory Gate Blockers ALWAYS take highest priority
  gates
    .filter((g) => g.status === 'FAILED' || g.status === 'PENDING_VERIFICATION')
    .forEach((gate) => {
      const linkedRisk = assessment.risks.find((r) =>
        gate.controlCode ? r.linkedControlCodes.includes(gate.controlCode) : false
      );
      const isFailed = gate.status === 'FAILED';
      const horizon: RemediationHorizon = isFailed
        ? 'IMMEDIATE_ACTION'
        : 'SHORT_TERM_REMEDIATION';

      const affectedDims: GramDimensionId[] = [];
      if (gate.category === 'MANDATORY_EVIDENCE' || gate.category === 'UNVERIFIED_CRITICAL') {
        affectedDims.push('EVIDENCE_ASSURANCE', 'CONTROL_IMPLEMENTATION');
      } else if (gate.category === 'OPERATIONAL_FAILURE' || gate.category === 'OBSERVATION_PERIOD') {
        affectedDims.push('OPERATIONAL_EFFECTIVENESS', 'CONTROL_IMPLEMENTATION');
      } else if (gate.category === 'UNACCEPTABLE_RISK') {
        affectedDims.push('RISK_MANAGEMENT');
      } else if (gate.category === 'MANDATORY_REGULATORY') {
        affectedDims.push('REGULATORY_COVERAGE', 'CONTROL_IMPLEMENTATION');
      } else {
        affectedDims.push('CONTROL_IMPLEMENTATION', 'INSTITUTIONAL_MATURITY');
      }

      items.push({
        id: `rem-gate-${gate.id}`,
        title: `${gate.name}${gate.controlCode ? ` (${gate.controlCode.toUpperCase()})` : ''}`,
        controlCode: gate.controlCode,
        dimensionIds: affectedDims,
        frameworkCodes: gate.frameworkCode === 'ALL' ? assessment.activeFrameworks : [gate.frameworkCode],
        horizon,
        horizonLabel: isFailed ? 'Immediate action' : 'Short-term remediation',
        dayWindow: isFailed ? '30-Day' : '60-Day',
        priorityScore: isFailed ? 200 : 155,
        isMandatoryGateBlocker: true,
        criticality: 'CRITICAL',
        residualRiskScore: linkedRisk?.residualRiskScore ?? (isFailed ? 16 : 10),
        effortLevel: isFailed ? 'MEDIUM' : 'LOW',
        expectedGriLift: isFailed ? 4.2 : 2.1,
        whyItMatters: `Mandatory readiness gate (${gate.requirementRef}) is ${gate.status.replace('_', ' ').toLowerCase()}. ${gate.regulatoryImplication}`,
        recommendedAction: gate.recommendedRemediation,
        ownerName: gate.assignedOwner,
        dueDate: gate.dueDate,
      });
    });

  // 2. Deficient or Unassessed Indicators not already duplicated by exact gate
  const gateControlCodes = new Set(gates.map((g) => g.controlCode).filter(Boolean));

  indicators
    .filter((ind) => !isApprovedExclusion(ind))
    .forEach((ind) => {
      const effScore = getEffectiveIndicatorScore(ind);
      if (effScore !== null && effScore >= 4 && ind.deficiencies.length === 0) return;

      const critW = CRITICALITY_WEIGHTS[ind.criticality];
      const gap = effScore === null ? 3.5 : 4 - effScore;
      const linkedRisk = assessment.risks.find(
        (r) => ind.controlCode && r.linkedControlCodes.includes(ind.controlCode)
      );
      const residualRisk = linkedRisk?.residualRiskScore ?? critW * 3;

      const isBlockedControl = Boolean(ind.controlCode && gateControlCodes.has(ind.controlCode));
      const priorityScore = Math.round(
        critW * 18 + gap * 10 + residualRisk * 2 + (isBlockedControl ? 15 : 0)
      );

      let horizon: RemediationHorizon = 'MEDIUM_TERM_IMPROVEMENT';
      let horizonLabel = 'Medium-term improvement';
      let dayWindow: '30-Day' | '60-Day' | '90-Day' = '60-Day';

      if (ind.criticality === 'CRITICAL' && (effScore === null || effScore <= 2)) {
        horizon = 'IMMEDIATE_ACTION';
        horizonLabel = 'Immediate action';
        dayWindow = '30-Day';
      } else if (ind.criticality === 'HIGH' || (effScore !== null && effScore <= 2)) {
        horizon = 'SHORT_TERM_REMEDIATION';
        horizonLabel = 'Short-term remediation';
        dayWindow = '30-Day';
      } else if (ind.dimensionId === 'INSTITUTIONAL_MATURITY') {
        horizon = 'LONG_TERM_INSTITUTIONAL';
        horizonLabel = 'Long-term institutional development';
        dayWindow = '90-Day';
      } else if (effScore === 3) {
        horizon = 'MEDIUM_TERM_IMPROVEMENT';
        horizonLabel = 'Medium-term improvement';
        dayWindow = '60-Day';
      }

      const dimWeight = config.weights[ind.dimensionId] || 15;
      const expectedGriLift = Math.round((gap / 4) * (dimWeight / 5) * 10) / 10;

      const dimName =
        GRAM_DIMENSION_DEFINITIONS.find((d) => d.id === ind.dimensionId)?.name || ind.dimensionId;

      items.push({
        id: `rem-ind-${ind.id}`,
        title: ind.title,
        controlCode: ind.controlCode,
        dimensionIds: [ind.dimensionId],
        frameworkCodes: Array.from(new Set(ind.frameworkMappings.map((m) => m.frameworkCode))),
        horizon,
        horizonLabel,
        dayWindow,
        priorityScore,
        isMandatoryGateBlocker: false,
        criticality: ind.criticality,
        residualRiskScore: residualRisk,
        effortLevel: ind.effortLevel,
        expectedGriLift,
        whyItMatters:
          effScore === null
            ? `Unassessed ${ind.criticality.toLowerCase()}-criticality indicator reduces Assessment Completeness in ${dimName}.`
            : `Scored ${effScore}/4 in ${dimName} (${ind.deficiencies[0] || 'below target readiness criteria'}).`,
        recommendedAction:
          ind.recommendedAction ||
          `Address deficiencies for ${ind.title} and submit verifiable evidence for advisor review.`,
        ownerName: ind.ownerName,
        dueDate: ind.dueDate || '2026-04-30',
      });
    });

  return items.sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * Main GRAM Multidimensional Evaluation Function.
 * Supports Enterprise-wide (deduplicated), Framework-specific, or Jurisdiction-specific scopes.
 */
export function evaluateGramAssessment(
  assessment: GramAssessmentRecord,
  config: MethodologyVersionConfig = DEFAULT_METHODOLOGY_CONFIG,
  scope: string = 'ENTERPRISE'
): GramEvaluationResult {
  // Filter indicators by scope without double-counting shared controls at enterprise level
  const isEnterprise = scope === 'ENTERPRISE';
  const isJurisdiction = scope.startsWith('JURISDICTION:');
  const targetJurisdiction = isJurisdiction ? scope.replace('JURISDICTION:', '') : null;

  const scopedIndicators = assessment.indicators.filter((ind) => {
    if (isEnterprise) return true;
    if (isJurisdiction && targetJurisdiction) {
      return (
        ind.frameworkMappings.length === 0 ||
        ind.frameworkMappings.some((m) => {
          const fw = FRAMEWORKS.find((f) => f.code === m.frameworkCode);
          return (
            m.jurisdiction?.toLowerCase().includes(targetJurisdiction.toLowerCase()) ||
            fw?.jurisdiction.toLowerCase().includes(targetJurisdiction.toLowerCase())
          );
        })
      );
    }
    // Framework-specific scope: include indicators mapped to that framework OR enterprise governance indicators
    return (
      ind.frameworkMappings.some((m) => m.frameworkCode === scope) ||
      ind.dimensionId === 'INSTITUTIONAL_MATURITY' ||
      ind.dimensionId === 'RISK_MANAGEMENT'
    );
  });

  // Deduplicate by indicator ID (and controlId per dimension) for enterprise calculations
  const uniqueScopedIndicators = Array.from(
    new Map(scopedIndicators.map((i) => [i.id, i])).values()
  );

  // Scope readiness gates
  const scopedGates = assessment.readinessGates.filter((g) => {
    if (isEnterprise || isJurisdiction) return true;
    return g.frameworkCode === 'ALL' || g.frameworkCode === scope;
  });

  // Compute all 6 dimensions independently
  const dimensionTraces: DimensionCalculationTrace[] = GRAM_DIMENSION_DEFINITIONS.map((def) => {
    const dimInds = uniqueScopedIndicators.filter((i) => i.dimensionId === def.id);
    return calculateDimensionTrace(
      def,
      dimInds,
      config.weights[def.id],
      def.id === 'RISK_MANAGEMENT' ? assessment.riskIdentificationAdequacyScore : undefined
    );
  });

  const dimensionsMap = dimensionTraces.reduce((acc, trace) => {
    acc[trace.dimensionId] = trace;
    return acc;
  }, {} as Record<GramDimensionId, DimensionCalculationTrace>);

  // Aggregate completeness and assurance across all applicable indicators
  const totalApplicableIndicators = dimensionTraces.reduce(
    (sum, d) => sum + d.totalApplicableIndicators,
    0
  );
  const assessedIndicators = dimensionTraces.reduce((sum, d) => sum + d.assessedIndicators, 0);
  const verifiedIndicators = dimensionTraces.reduce((sum, d) => sum + d.verifiedIndicators, 0);
  const unassessedIndicators = dimensionTraces.reduce((sum, d) => sum + d.unassessedIndicators, 0);

  const excludedApprovedCount = uniqueScopedIndicators.filter(isApprovedExclusion).length;
  const excludedPendingCount = uniqueScopedIndicators.filter(
    (i) => i.exclusion?.requested && i.exclusion?.approvalStatus === 'PENDING'
  ).length;

  const completenessPercent =
    totalApplicableIndicators > 0
      ? Math.round((assessedIndicators / totalApplicableIndicators) * 100)
      : 0;
  const assurancePercent =
    assessedIndicators > 0 ? Math.round((verifiedIndicators / assessedIndicators) * 100) : 0;

  // Weighted Aggregate GRI Formula:
  // GRI = Sum(weight_d/100 * score_d) normalized if any dimension has zero assessed indicators
  let weightedDimSum = 0;
  let activeWeightSum = 0;
  dimensionTraces.forEach((d) => {
    if (d.score !== null) {
      weightedDimSum += (d.weight / 100) * d.score;
      activeWeightSum += d.weight / 100;
    }
  });

  const provisionalGriScore =
    activeWeightSum > 0 ? Math.round((weightedDimSum / activeWeightSum) * 10) / 10 : 0;

  const isInsufficientData = completenessPercent < config.minCompletenessThreshold;
  const griScore = isInsufficientData ? null : provisionalGriScore;
  const isProvisional =
    !isInsufficientData &&
    (completenessPercent < config.auditReadyCompletenessThreshold ||
      assurancePercent < config.auditReadyAssuranceThreshold);

  const maturityTier = classifyReadinessMaturity(griScore, isInsufficientData);

  const { recommendation, reasons: recommendationReasons } = evaluatePreparationRecommendation({
    griScore,
    isInsufficientData,
    dimensionScores: dimensionTraces.map((d) => d.score),
    completenessPercent,
    assurancePercent,
    gates: scopedGates,
    config,
    advisorValidated: assessment.advisorSignOff.isFinalized,
  });

  const criticalBlockers = scopedGates.filter(
    (g) => g.status === 'FAILED' || g.status === 'PENDING_VERIFICATION'
  );
  const passedGates = scopedGates.filter((g) => g.status === 'PASSED');
  const pendingGates = scopedGates.filter((g) => g.status === 'PENDING_VERIFICATION');

  const remediationPlan = buildRemediationPlan(
    uniqueScopedIndicators,
    scopedGates,
    assessment,
    config
  );

  // Build framework-specific profiles when evaluating Enterprise scope
  const frameworkProfiles: FrameworkReadinessProfile[] = isEnterprise
    ? assessment.activeFrameworks.map((fwCode) => {
        const fwMeta = FRAMEWORKS.find((f) => f.code === fwCode);
        const fwEval = evaluateGramAssessment(assessment, config, fwCode);
        const fwMappedInds = assessment.indicators.filter((i) =>
          i.frameworkMappings.some((m) => m.frameworkCode === fwCode)
        );
        const fwMappings = fwMappedInds.flatMap((i) =>
          i.frameworkMappings.filter((m) => m.frameworkCode === fwCode)
        );
        const uniqueControls = new Set(fwMappedInds.map((i) => i.controlCode).filter(Boolean));

        return {
          frameworkCode: fwCode,
          frameworkName: fwMeta?.name || fwCode,
          jurisdiction: fwMeta?.jurisdiction || 'International',
          griScore: fwEval.griScore,
          maturityTier: fwEval.maturityTier,
          recommendation: fwEval.recommendation,
          completenessPercent: fwEval.completenessPercent,
          assurancePercent: fwEval.assurancePercent,
          failedGatesCount: fwEval.criticalBlockers.filter((g) => g.status === 'FAILED').length,
          pendingGatesCount: fwEval.pendingGates.length,
          mappedControlsCount: uniqueControls.size || fwMappedInds.length,
          fullAlignmentCount: fwMappings.filter((m) => m.alignment === 'FULL').length,
          partialAlignmentCount: fwMappings.filter((m) => m.alignment === 'PARTIAL').length,
          unaddressedObligationsCount: fwMappings.filter((m) => m.obligationStatus === 'UNADDRESSED')
            .length,
          dimensionScores: {
            CONTROL_IMPLEMENTATION: fwEval.dimensions.CONTROL_IMPLEMENTATION.score,
            EVIDENCE_ASSURANCE: fwEval.dimensions.EVIDENCE_ASSURANCE.score,
            OPERATIONAL_EFFECTIVENESS: fwEval.dimensions.OPERATIONAL_EFFECTIVENESS.score,
            RISK_MANAGEMENT: fwEval.dimensions.RISK_MANAGEMENT.score,
            INSTITUTIONAL_MATURITY: fwEval.dimensions.INSTITUTIONAL_MATURITY.score,
            REGULATORY_COVERAGE: fwEval.dimensions.REGULATORY_COVERAGE.score,
          },
        };
      })
    : [];

  // Enterprise deduplication stats
  const uniqueControlCodes = new Set(
    uniqueScopedIndicators.map((i) => i.controlCode).filter(Boolean)
  );
  const totalMappings = uniqueScopedIndicators.reduce(
    (sum, i) => sum + i.frameworkMappings.length,
    0
  );

  return {
    scope,
    methodologyVersion: config.version,
    griScore,
    provisionalGriScore,
    isInsufficientData,
    isProvisional,
    maturityTier,
    recommendation,
    recommendationReasons,
    completenessPercent,
    assurancePercent,
    totalApplicableIndicators,
    assessedIndicators,
    verifiedIndicators,
    unassessedIndicators,
    excludedApprovedCount,
    excludedPendingCount,
    dimensions: dimensionsMap,
    dimensionList: dimensionTraces,
    criticalBlockers,
    passedGates,
    pendingGates,
    remediationPlan,
    frameworkProfiles,
    deduplicatedControlCount: uniqueControlCodes.size,
    totalFrameworkMappingCount: totalMappings,
  };
}

/**
 * Computes Inter-Rater Reliability (weighted agreement & quadratic Cohen's Kappa proxy)
 * between two independent reviewers for the Methodology Calibration Workbench.
 */
export function computeInterRaterReliability(
  reviewerA: ReviewerAssessmentSample,
  reviewerB: ReviewerAssessmentSample
): {
  indicatorCount: number;
  exactAgreementPercent: number;
  withinOneAgreementPercent: number;
  meanAbsoluteDifference: number;
  weightedKappa: number;
  discrepancies: { indicatorId: string; scoreA: number; scoreB: number; diff: number }[];
} {
  const sharedKeys = Object.keys(reviewerA.indicatorScores).filter(
    (k) => reviewerB.indicatorScores[k] !== undefined
  );
  if (sharedKeys.length === 0) {
    return {
      indicatorCount: 0,
      exactAgreementPercent: 0,
      withinOneAgreementPercent: 0,
      meanAbsoluteDifference: 0,
      weightedKappa: 0,
      discrepancies: [],
    };
  }

  let exact = 0;
  let withinOne = 0;
  let sumAbsDiff = 0;
  let sumSqDiff = 0;
  const scoresA: number[] = [];
  const scoresB: number[] = [];
  const discrepancies: { indicatorId: string; scoreA: number; scoreB: number; diff: number }[] = [];

  sharedKeys.forEach((k) => {
    const a = reviewerA.indicatorScores[k];
    const b = reviewerB.indicatorScores[k];
    scoresA.push(a);
    scoresB.push(b);
    const diff = Math.abs(a - b);
    if (diff === 0) exact += 1;
    if (diff <= 1) withinOne += 1;
    sumAbsDiff += diff;
    sumSqDiff += diff * diff;
    if (diff > 0) {
      discrepancies.push({ indicatorId: k, scoreA: a, scoreB: b, diff });
    }
  });

  const n = sharedKeys.length;
  const meanA = scoresA.reduce((s, v) => s + v, 0) / n;
  const meanB = scoresB.reduce((s, v) => s + v, 0) / n;
  const varA = scoresA.reduce((s, v) => s + (v - meanA) ** 2, 0) / n;
  const varB = scoresB.reduce((s, v) => s + (v - meanB) ** 2, 0) / n;
  const expectedSqDiff = varA + varB + (meanA - meanB) ** 2;
  const observedSqDiff = sumSqDiff / n;
  const weightedKappa =
    expectedSqDiff > 0 ? Math.max(0, Math.min(1, 1 - observedSqDiff / expectedSqDiff)) : 1;

  return {
    indicatorCount: n,
    exactAgreementPercent: Math.round((exact / n) * 100),
    withinOneAgreementPercent: Math.round((withinOne / n) * 100),
    meanAbsoluteDifference: Math.round((sumAbsDiff / n) * 100) / 100,
    weightedKappa: Math.round(weightedKappa * 100) / 100,
    discrepancies: discrepancies.sort((a, b) => b.diff - a.diff),
  };
}
