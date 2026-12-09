// ==============================================================================
// GRIMSKY READINESS ENGINE (GRE) — Shared Organizational Data Layer & Event Types
// Founder & Lead Architect: Caroline Ikiriinya
//
// Defines unified cross-module entities shared by:
//   1. Grimsky Assess     2. Grimsky Risk      3. Grimsky Govern
//   4. Grimsky Assurance  5. Grimsky Trust
// Plus the Advisor Console, Auditor Portal, and Commercial Settings.
// ==============================================================================

import {
  GramDimensionId,
  ControlCriticality,
  VerificationAuthority,
  GramEvidenceClassification,
  RemediationHorizon,
} from './gram';

export type ProductModuleId =
  | 'ASSESS'
  | 'RISK'
  | 'GOVERN'
  | 'ASSURANCE'
  | 'TRUST';

export type PrimaryNavSection =
  | 'OVERVIEW'
  | 'ASSESS'
  | 'RISK'
  | 'GOVERN'
  | 'ASSURANCE'
  | 'TRUST'
  | 'ACTION_CENTER'
  | 'REPORTS'
  | 'ADVISOR_CONSOLE'
  | 'AUDITOR_PORTAL'
  | 'SETTINGS';

export type GreEventType =
  | 'ControlUpdated'
  | 'PolicyApproved'
  | 'EvidenceSubmitted'
  | 'EvidenceVerified'
  | 'EvidenceRejected'
  | 'EvidenceExpired'
  | 'ControlTestCompleted'
  | 'CriticalControlFailed'
  | 'RiskIdentified'
  | 'RiskTreatmentCompleted'
  | 'VendorAssessed'
  | 'TrainingCompleted'
  | 'ObligationUpdated'
  | 'ApplicabilityApproved'
  | 'GovernanceDomainUpdated'
  | 'AdvisorReviewCompleted'
  | 'TrustDisclosureApproved';

export interface AssessmentObservation {
  id: string;
  organizationId: string;
  assessmentId: string;
  originatingModule: ProductModuleId | 'ADVISOR_CONSOLE';
  dimensionId: GramDimensionId;
  indicatorId?: string;
  controlCode?: string;
  obligationRef?: string;
  observationType:
    | 'IMPLEMENTATION_CHECK'
    | 'EVIDENCE_REVIEW'
    | 'EFFECTIVENESS_TEST'
    | 'RISK_EVALUATION'
    | 'GOVERNANCE_REVIEW'
    | 'REGULATORY_CHANGE'
    | 'VENDOR_ASSESSMENT'
    | 'POLICY_REASSESSMENT';
  resultSummary: string;
  suggestedRubricScore?: number | null;
  evidenceRefId?: string;
  verificationStatus: VerificationAuthority;
  reviewer: string;
  observationDate: string;
  assessmentPeriod: string;
  methodologyVersion: string;
  comments: string;
  convertedToScore: boolean;
}

export interface PlatformEventRecord {
  id: string;
  dedupeKey: string;
  eventType: GreEventType;
  timestamp: string;
  originatingModule: ProductModuleId | 'ADVISOR_CONSOLE' | 'SYSTEM';
  actor: string;
  title: string;
  description: string;
  affectedControlCodes: string[];
  affectedFrameworks: string[];
  affectedDimensions: GramDimensionId[];
  triggeredRecalculation: boolean;
  gatesReevaluated: boolean;
}

export interface PolicyVersionEntry {
  version: string;
  approvedAt?: string;
  approvedBy?: string;
  summary: string;
}

export interface PolicyRecord {
  id: string;
  code: string;
  title: string;
  category: 'Information Security' | 'Data Privacy' | 'Risk & Governance' | 'Business Continuity' | 'Vendor Management';
  status: 'DRAFT' | 'UNDER_REVIEW' | 'APPROVED' | 'REVIEW_OVERDUE';
  version: string;
  ownerName: string;
  approverName: string;
  lastReviewedDate: string;
  nextReviewDate: string;
  linkedControlCodes: string[];
  linkedObligations: string[];
  linkedIndicatorIds: string[];
  acknowledgmentRate: number; // 0-100
  acknowledgedEmployees: number;
  totalTargetEmployees: number;
  versionHistory: PolicyVersionEntry[];
}

export interface GovernanceCommittee {
  id: string;
  name: string;
  chair: string;
  cadence: 'Monthly' | 'Quarterly' | 'Semi-Annual';
  lastMeetingDate: string;
  nextMeetingDate: string;
  charterApproved: boolean;
  openActionsCount: number;
  mandate: string;
}

export interface TrainingRequirement {
  id: string;
  title: string;
  audience: string;
  frequency: 'Annual' | 'Onboarding + Annual' | 'Semi-Annual';
  completionRate: number; // 0-100
  completedCount: number;
  assignedCount: number;
  overdueCount: number;
  dueDate: string;
  linkedControlCodes: string[];
}

export type GovernanceMaturityLevel = 0 | 1 | 2 | 3 | 4;

export interface GovernanceDomainAssessment {
  id: string;
  domainNumber: number;
  name: string;
  description: string;
  continuityQuestion: string;
  level: GovernanceMaturityLevel; // 0: Absent, 1: Reactive, 2: Developing, 3: Institutionalized, 4: Sustainable & adaptive
  ownerName: string;
  lastReviewedDate: string;
  evidenceSummary: string;
  linkedIndicatorId: string;
}

export interface VendorRecord {
  id: string;
  name: string;
  category: string;
  tier: 'TIER_1_CRITICAL' | 'TIER_2_HIGH' | 'TIER_3_STANDARD';
  jurisdiction: string;
  dataProcessed: string;
  inherentRiskScore: number; // 1-25
  residualRiskScore: number; // 1-25
  assessmentStatus: 'ASSESSED_APPROVED' | 'ASSESSMENT_DUE' | 'REMEDIATION_REQUIRED' | 'UNDER_REVIEW';
  dpaSigned: boolean;
  soc2OrIsoVerified: boolean;
  lastAssessmentDate: string;
  nextReviewDate: string;
  ownerName: string;
  linkedControlCodes: string[];
  linkedFrameworks: string[];
  linkedObligations: string[];
  openDeficiencies: string[];
}

export interface RegulatoryObligationRecord {
  id: string;
  frameworkCode: string;
  clauseRef: string;
  jurisdiction: string;
  title: string;
  description: string;
  version: string;
  effectiveDate: string;
  mandatory: boolean;
  applicabilityStatus: 'APPLICABLE' | 'PENDING_REVIEW' | 'EXCLUDED_APPROVED';
  linkedControlCodes: string[];
  coverageStatus: 'FULLY_MAPPED' | 'PARTIALLY_MAPPED' | 'UNMAPPED';
  ownerName: string;
  isRecentRegulatoryChange?: boolean;
}

export type TrustProvenanceTier =
  | 'CLIENT_SELF_REPORTED'
  | 'GRIMSKY_ADVISOR_REVIEWED'
  | 'EVIDENCE_VERIFIED_CRITERIA'
  | 'INDEPENDENT_CERTIFICATION';

export interface TrustDisclosure {
  id: string;
  title: string;
  category: 'Compliance Posture' | 'Security Architecture' | 'Privacy & Data Protection' | 'Governance Summary' | 'Policy Summary';
  sourceEntityType: 'ASSESSMENT_RESULT' | 'POLICY' | 'CERTIFICATION' | 'CONTROL_SUMMARY';
  sourceEntityRef: string;
  provenance: TrustProvenanceTier;
  approvalStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED_PUBLISHED' | 'EXPIRED';
  approvedBy?: string;
  approvedAt?: string;
  expiresAt: string;
  version: string;
  publicSummary: string;
  audience: 'PUBLIC_TRUST_CENTER' | 'NDA_RESTRICTED' | 'REGULATOR_ONLY';
}

export interface ExternalCertificationRecord {
  id: string;
  name: string;
  frameworkCode: string;
  issuingBody: string;
  status: 'ACTIVE_VERIFIED' | 'IN_PREPARATION' | 'EXPIRING_SOON';
  issueDate?: string;
  expiryDate?: string;
  scopeSummary: string;
  certificateNumber?: string;
  publiclyVisible: boolean;
}

export interface StakeholderInfoRequest {
  id: string;
  requesterOrg: string;
  requesterEmail: string;
  requestType: 'SOC2_REPORT_PACKAGE' | 'DDQ_QUESTIONNAIRE' | 'DPA_EXECUTION' | 'PEN_TEST_SUMMARY';
  status: 'PENDING_REVIEW' | 'APPROVED_SHARED' | 'DECLINED';
  requestedAt: string;
  ndaSigned: boolean;
  linkedDisclosureIds: string[];
  ownerName: string;
}

export interface UnifiedRemediationAction {
  id: string;
  dedupeKey: string;
  title: string;
  description: string;
  originatingModules: ProductModuleId[];
  linkedControlCodes: string[];
  linkedRiskCodes: string[];
  linkedObligationRefs: string[];
  frameworkCodes: string[];
  dimensionIds: GramDimensionId[];
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  horizon: RemediationHorizon;
  status: 'OPEN' | 'IN_PROGRESS' | 'PENDING_VERIFICATION' | 'COMPLETED';
  ownerName: string;
  dueDate: string;
  isGateBlocker: boolean;
  expectedGriLift: number;
  createdAt: string;
}

export interface AdvisorPortfolioClient {
  organizationId: string;
  organizationName: string;
  industry: string;
  jurisdictions: string[];
  assignedAdvisor: string;
  isAssignedToCurrentAdvisor: boolean;
  engagementStage: 'ONBOARDING' | 'ACTIVE_ASSESSMENT' | 'ADVISOR_VALIDATION' | 'AUDIT_PREP';
  methodologyVersion: string;
  griScore: number | null;
  completenessPercent: number;
  assurancePercent: number;
  failedGatesCount: number;
  recommendation: string;
  nextMilestone: string;
  nextMilestoneDate: string;
}

export interface GreAcceptanceTestResult {
  testId: string;
  name: string;
  passed: boolean;
  summary: string;
  details: string;
}

export interface EvidenceRequestRecord {
  id: string;
  title: string;
  controlCode: string;
  frameworkCode: string;
  indicatorId: string;
  requestedBy: string;
  assignedTo: string;
  dueDate: string;
  status: 'OPEN' | 'SUBMITTED' | 'OVERDUE' | 'FULFILLED';
  reason: string;
  classification: GramEvidenceClassification;
}
