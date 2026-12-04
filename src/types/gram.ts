// ==============================================================================
// GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) — Core Data Architecture
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

export type GramDimensionId =
  | 'CONTROL_IMPLEMENTATION'
  | 'EVIDENCE_ASSURANCE'
  | 'OPERATIONAL_EFFECTIVENESS'
  | 'RISK_MANAGEMENT'
  | 'INSTITUTIONAL_MATURITY'
  | 'REGULATORY_COVERAGE';

export type ControlCriticality = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW';

export const CRITICALITY_WEIGHTS: Record<ControlCriticality, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MODERATE: 2,
  LOW: 1,
};

export type AssessmentState =
  | 'NOT_ASSESSED'
  | 'SELF_ASSESSED'
  | 'ADVISOR_REVIEWED'
  | 'VERIFIED'
  | 'NOT_APPLICABLE';

export type GramEvidenceClassification =
  | 'MISSING'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'NOT_REQUIRED';

export type VerificationAuthority =
  | 'NONE'
  | 'CLIENT_SELF_REPORTED'
  | 'GRIMSKY_ADVISOR'
  | 'INDEPENDENT_AUDITOR';

export type TestingClassification =
  | 'NOT_TESTED'
  | 'INEFFECTIVE'
  | 'INCONSISTENT'
  | 'MATERIAL_DEFICIENCIES'
  | 'OPERATES_AS_INTENDED'
  | 'DEMONSTRATED_OVER_PERIOD';

export type ReadinessGateStatus =
  | 'PASSED'
  | 'FAILED'
  | 'PENDING_VERIFICATION'
  | 'NOT_APPLICABLE';

export type ReadinessMaturityTier =
  | 'Foundational'
  | 'Developing'
  | 'Established'
  | 'Advanced'
  | 'High readiness'
  | 'Insufficient assessment data';

export type PreparationRecommendation =
  | 'Assessment incomplete'
  | 'Significant remediation required'
  | 'Preparing for review'
  | 'Ready for advisor validation'
  | 'Recommended for independent audit or external review';

export type RemediationHorizon =
  | 'IMMEDIATE_ACTION'
  | 'SHORT_TERM_REMEDIATION'
  | 'MEDIUM_TERM_IMPROVEMENT'
  | 'LONG_TERM_INSTITUTIONAL';

export type MappingAlignment = 'FULL' | 'PARTIAL' | 'NONE';

export interface RubricLevel {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  description: string;
}

export interface GramDimensionDefinition {
  id: GramDimensionId;
  code: string;
  name: string;
  shortName: string;
  defaultWeight: number; // Percentage summing to 100
  description: string;
  keyPrinciple: string;
  rubric: RubricLevel[];
}

export interface ScoreAdjustmentRecord {
  id: string;
  timestamp: string;
  reviewerName: string;
  reviewerRole: 'ADVISOR' | 'INDEPENDENT_AUDITOR';
  previousScore: number | null;
  newScore: number | null;
  previousState: AssessmentState;
  newState: AssessmentState;
  justification: string;
}

export interface ApplicabilityExclusion {
  requested: boolean;
  justification: string;
  requestedBy: string;
  requestedAt: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface ControlTestingRecord {
  classification: TestingClassification;
  lastTestedDate?: string;
  testingMethod?: 'Automated Telemetry' | 'Sample Inspection' | 'Walkthrough & Inquiry' | 'Tabletop Exercise' | 'Penetration Test' | 'Observation Period Audit';
  reviewerName?: string;
  observationPeriodDays?: number;
  exceptionsFound: number;
  unresolvedExceptions: string[];
  summary?: string;
}

export interface IndicatorEvidenceRef {
  id: string;
  filename: string;
  s3Key?: string;
  classification: GramEvidenceClassification;
  verificationAuthority: VerificationAuthority;
  uploadedBy: string;
  uploadedAt: string;
  validUntil?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  reviewNotes?: string;
}

export interface FrameworkObligationMapping {
  frameworkCode: string;
  clauseSection: string;
  requirementTitle: string;
  alignment: MappingAlignment;
  mandatory: boolean;
  obligationStatus: 'ADDRESSED' | 'PARTIAL' | 'UNADDRESSED' | 'EXCLUDED';
  jurisdiction?: string;
}

export interface GramIndicator {
  id: string;
  code: string;
  dimensionId: GramDimensionId;
  controlId?: string;
  controlCode?: string;
  title: string;
  description: string;
  indicatorCategory: string;
  ownerName: string;
  criticality: ControlCriticality;
  indicatorWeight: number; // Default derived from criticality (4/3/2/1) or explicit weight
  // Assessment state & scores (0-4 scale, null when NOT_ASSESSED or approved NOT_APPLICABLE)
  assessmentState: AssessmentState;
  clientReportedScore: number | null; // Immutable client baseline when advisor adjusts
  rawScore: number | null; // Effective score (0-4)
  previousScore: number | null; // Prior period score (0-4)
  // Evidence & Testing specifics
  evidenceRefs: IndicatorEvidenceRef[];
  testingRecord?: ControlTestingRecord;
  // Regulatory & Framework mapping
  frameworkMappings: FrameworkObligationMapping[];
  // Applicability exclusion workflow
  exclusion?: ApplicabilityExclusion;
  // Governance & comments
  clientComments?: string;
  advisorObservations?: string;
  deficiencies: string[];
  recommendedAction?: string;
  effortLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate?: string;
  dependencies?: string[];
  // Traceability
  lastAssessedAt?: string;
  lastReviewedBy?: string;
  lastReviewedAt?: string;
  adjustmentHistory: ScoreAdjustmentRecord[];
}

export interface ExpandedRiskEntry {
  id: string;
  code: string;
  title: string;
  category: string;
  linkedControlCodes: string[];
  applicableFrameworks: string[];
  mandatoryRegulatoryObligation: boolean;
  // Likelihood & Impact (1-5)
  inherentLikelihood: number;
  inherentImpact: number;
  inherentRiskScore: number; // 1-25
  existingMitigations: string;
  residualLikelihood: number;
  residualImpact: number;
  residualRiskScore: number; // 1-25
  targetRiskScore: number; // 1-25
  riskAppetiteThreshold: number; // Max acceptable residual risk
  withinTolerance: boolean;
  treatmentStatus: 'IDENTIFIED' | 'MITIGATING' | 'TRANSFERRED' | 'ACCEPTED_WITH_APPROVAL' | 'RESOLVED';
  acceptanceApprovedBy?: string;
  acceptanceDate?: string;
  acceptanceOverridesMandatoryBlocked?: boolean; // Policy guardrail flag
  ownerName: string;
  nextReviewDate: string;
}

export interface MandatoryReadinessGate {
  id: string;
  code: string;
  name: string;
  category:
    | 'MANDATORY_REGULATORY'
    | 'CRITICAL_CONTROL'
    | 'MANDATORY_EVIDENCE'
    | 'UNVERIFIED_CRITICAL'
    | 'OPERATIONAL_FAILURE'
    | 'UNACCEPTABLE_RISK'
    | 'OBSERVATION_PERIOD'
    | 'MANAGEMENT_APPROVAL'
    | 'FRAMEWORK_AUDIT_PREP';
  frameworkCode: string; // 'ALL' or specific framework code e.g. 'SOC2', 'GDPR', 'KDPA'
  controlCode?: string;
  requirementRef: string;
  status: ReadinessGateStatus;
  failureReason?: string;
  regulatoryImplication: string;
  assignedOwner: string;
  recommendedRemediation: string;
  dueDate: string;
  verificationStatus: VerificationAuthority;
  exclusionJustification?: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface MethodologyVersionConfig {
  version: string;
  status: 'PROVISIONAL' | 'PILOT_VALIDATED' | 'PRODUCTION';
  effectiveDate: string;
  authoredBy: string;
  weights: Record<GramDimensionId, number>; // Must sum to 100
  minCompletenessThreshold: number; // e.g., 60% -> below shows "Insufficient assessment data"
  auditReadyCompletenessThreshold: number; // e.g., 95%
  auditReadyAssuranceThreshold: number; // e.g., 85%
  auditReadyMinGri: number; // e.g., 85
  auditReadyMinDimension: number; // e.g., 70
  changeNotes: string;
}

export interface MethodologyChangeLogEntry {
  id: string;
  version: string;
  timestamp: string;
  author: string;
  summary: string;
  previousWeights?: Record<GramDimensionId, number>;
  newWeights: Record<GramDimensionId, number>;
  impactNote: string;
}

export interface HistoricalAssessmentSnapshot {
  periodId: string;
  periodLabel: string; // e.g. "Q1 2025", "Q2 2025", "Q3 2025", "Q4 2025", "Q1 2026"
  date: string;
  methodologyVersion: string;
  isLegacyScore: boolean;
  comparabilityBreakNote?: string;
  frameworkCode: string; // 'ENTERPRISE' or framework code
  griScore: number | null; // null if legacy only had simple percentage
  legacyPercentScore?: number;
  completenessPercent: number;
  assurancePercent: number;
  dimensionScores: Partial<Record<GramDimensionId, number>>;
}

export interface AdvisorSignOff {
  approvedRecommendation: PreparationRecommendation;
  advisorName: string;
  signedOffAt?: string;
  executiveObservations: string;
  isFinalized: boolean;
}

export interface GramAssessmentRecord {
  assessmentId: string;
  scenarioKey: string;
  scenarioLabel: string;
  scenarioDescription: string;
  isDemonstrationData: boolean;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  industry: string;
  jurisdictions: string[];
  activeFrameworks: string[];
  assessmentPeriod: string;
  lastAssessmentDate: string;
  methodologyVersion: string;
  targetProfile: Record<GramDimensionId, number>;
  indicators: GramIndicator[];
  risks: ExpandedRiskEntry[];
  readinessGates: MandatoryReadinessGate[];
  historicalSnapshots: HistoricalAssessmentSnapshot[];
  riskIdentificationAdequacyScore: number; // 0-4 assessed separately from risk count
  riskIdentificationNotes: string;
  advisorSignOff: AdvisorSignOff;
}

// ==============================================================================
// SCORING ENGINE COMPUTATION OUTPUTS
// ==============================================================================

export interface DimensionCalculationTrace {
  dimensionId: GramDimensionId;
  name: string;
  shortName: string;
  weight: number;
  score: number | null; // null when insufficient data for dimension
  previousScore: number | null;
  delta: number | null;
  weightedScoreSum: number;
  maxPossibleWeightedScore: number;
  totalApplicableIndicators: number;
  assessedIndicators: number;
  verifiedIndicators: number;
  notApplicableIndicators: number;
  unassessedIndicators: number;
  completenessPercent: number;
  assurancePercent: number;
  outstandingIssuesCount: number;
  highestPriorityAction: string;
  isProvisional: boolean;
}

export interface PrioritizedRemediationItem {
  id: string;
  title: string;
  controlCode?: string;
  dimensionIds: GramDimensionId[];
  frameworkCodes: string[];
  horizon: RemediationHorizon;
  horizonLabel: string;
  dayWindow: '30-Day' | '60-Day' | '90-Day';
  priorityScore: number;
  isMandatoryGateBlocker: boolean;
  criticality: ControlCriticality;
  residualRiskScore: number;
  effortLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  expectedGriLift: number;
  whyItMatters: string;
  recommendedAction: string;
  ownerName: string;
  dueDate: string;
}

export interface FrameworkReadinessProfile {
  frameworkCode: string;
  frameworkName: string;
  jurisdiction: string;
  griScore: number | null;
  maturityTier: ReadinessMaturityTier;
  recommendation: PreparationRecommendation;
  completenessPercent: number;
  assurancePercent: number;
  failedGatesCount: number;
  pendingGatesCount: number;
  mappedControlsCount: number;
  fullAlignmentCount: number;
  partialAlignmentCount: number;
  unaddressedObligationsCount: number;
  dimensionScores: Record<GramDimensionId, number | null>;
}

export interface GramEvaluationResult {
  scope: string; // 'ENTERPRISE' | frameworkCode | jurisdiction
  methodologyVersion: string;
  griScore: number | null; // null if completeness < minCompletenessThreshold
  provisionalGriScore: number; // raw computed score even if provisional
  isInsufficientData: boolean;
  isProvisional: boolean;
  maturityTier: ReadinessMaturityTier;
  recommendation: PreparationRecommendation;
  recommendationReasons: string[];
  completenessPercent: number;
  assurancePercent: number;
  totalApplicableIndicators: number;
  assessedIndicators: number;
  verifiedIndicators: number;
  unassessedIndicators: number;
  excludedApprovedCount: number;
  excludedPendingCount: number;
  dimensions: Record<GramDimensionId, DimensionCalculationTrace>;
  dimensionList: DimensionCalculationTrace[];
  criticalBlockers: MandatoryReadinessGate[];
  passedGates: MandatoryReadinessGate[];
  pendingGates: MandatoryReadinessGate[];
  remediationPlan: PrioritizedRemediationItem[];
  frameworkProfiles: FrameworkReadinessProfile[];
  deduplicatedControlCount: number;
  totalFrameworkMappingCount: number;
}

// Calibration & Inter-Rater Reliability Types
export interface ReviewerAssessmentSample {
  reviewerId: string;
  reviewerName: string;
  reviewerRole: string;
  indicatorScores: Record<string, number>; // indicatorId -> 0..4
}

export interface ExternalAuditBenchmark {
  id: string;
  clientAlias: string;
  frameworkCode: string;
  gramGriScore: number;
  gramRecommendation: PreparationRecommendation;
  externalAuditOutcome: 'UNQUALIFIED_PASS' | 'PASS_WITH_MINOR_NC' | 'QUALIFIED_MAJOR_NC' | 'DEFERRED';
  majorFindingsCount: number;
  minorFindingsCount: number;
  alignmentMatch: boolean;
  notes: string;
}
