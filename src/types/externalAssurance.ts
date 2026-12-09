// ==============================================================================
// GRIMSKY READINESS — Independent External Assurance & Auditor Portal Contracts
// Founder & Lead Architect: Caroline Ikiriinya
//
// Establishes the Independent External Assurance Environment (Grimsky Auditor
// Portal) alongside the three administrative levels:
//   - Level 1: Grimsky Global Administration
//   - Level 2: Grimsky Professional Services & Advisor Management
//   - Level 3: Client Organizational Administration (incl. Internal Auditors)
//   - Independent External Assurance Environment (External Audit Firms & Auditors)
//
// Invariants:
// - External auditors are NOT ordinary client employees, client admins, or
//   Grimsky advisors.
// - Audit firm membership alone NEVER grants access to any client organization.
// - Clients and Grimsky Advisors NEVER modify independent external findings.
// - Confidential audit workpapers are strictly isolated to authorized engagement
//   audit team members.
// - Inviting an auditor or opening an engagement NEVER increases the GRAM score.
// ==============================================================================

export type AuditFirmMemberRole =
  | 'FIRM_ADMIN'
  | 'LEAD_AUDITOR'
  | 'ENGAGEMENT_TEAM_MEMBER'
  | 'EXTERNAL_ASSESSOR'
  | 'CERTIFICATION_PROFESSIONAL';

export type AuditEngagementType =
  | 'SOC2_TYPE_I'
  | 'SOC2_TYPE_II'
  | 'ISO27001_CERTIFICATION'
  | 'ISO27001_SURVEILLANCE'
  | 'HIPAA_INDEPENDENT_ASSESSMENT'
  | 'PCI_DSS_ROC'
  | 'GDPR_DPIA_ASSURANCE'
  | 'KDPA_COMPLIANCE_AUDIT'
  | 'CUSTOM_INDEPENDENT_ASSURANCE';

export type ExternalEngagementStatus =
  | 'DRAFT_INITIATED'
  | 'PENDING_CLIENT_AUTHORIZATION'
  | 'AUTHORIZED_INVITING_AUDITORS'
  | 'ACTIVE'
  | 'FIELDWORK_COMPLETE'
  | 'REPORT_ISSUED'
  | 'EXPIRED'
  | 'REVOKED';

export type AssessmentOriginClassification =
  | 'CLIENT_SELF_ASSESSMENT'
  | 'GRIMSKY_ADVISOR_ASSESSMENT'
  | 'INTERNAL_AUDIT_FINDING'
  | 'EXTERNAL_AUDITOR_FINDING'
  | 'INDEPENDENT_CERTIFICATION';

export type AuditorPortalSubView =
  | 'engagement-overview'
  | 'assigned-organizations'
  | 'audit-scope'
  | 'applicable-frameworks'
  | 'control-assessments'
  | 'evidence-repository'
  | 'evidence-requests'
  | 'control-testing'
  | 'audit-findings'
  | 'management-responses'
  | 'remediation-verification'
  | 'audit-workpapers'
  | 'independent-reports'
  | 'engagement-history'
  | 'account-security';

export interface AuditFirm {
  id: string;
  firmCode: string;
  legalName: string;
  registrationNumber: string;
  accreditations: string[]; // e.g. AICPA Peer-Reviewed CPA Firm, ANAB ISO/IEC 17021-1
  primaryJurisdiction: string;
  contactEmail: string;
  status: 'PENDING_VERIFICATION' | 'VERIFIED_ACTIVE' | 'SUSPENDED' | 'REVOKED';
  registeredByUserId: string;
  registeredAt: string;
  updatedAt: string;
}

export interface AuditFirmMembership {
  id: string;
  auditFirmId: string;
  auditFirmName: string;
  userProfileId: string;
  email: string;
  fullName: string;
  firmRole: AuditFirmMemberRole;
  professionalCredentials: string; // e.g., CPA, CISA, ISO 27001 Lead Auditor
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'REVOKED';
  /** Invariant: Audit firm membership alone grants ZERO client org access */
  grantsClientAccessDirectly: false;
  joinedAt: string;
}

export interface AuditEngagementMember {
  id: string;
  engagementId: string;
  auditFirmId: string;
  userProfileId: string;
  email: string;
  fullName: string;
  engagementRole: AuditFirmMemberRole;
  invitationStatus: 'INVITED' | 'ACCEPTED' | 'REVOKED';
  invitedAt: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  accessPermissions: {
    canReadAuthorizedControls: boolean;
    canReadAuthorizedEvidence: boolean;
    canCreateEvidenceRequests: boolean;
    canRecordControlTests: boolean;
    canAuthorIndependentFindings: boolean;
    canVerifyRemediation: boolean;
    canManageWorkpapers: boolean;
    canIssueIndependentReport: boolean;
  };
}

export interface AuditScopeRecord {
  id: string;
  engagementId: string;
  organizationId: string;
  includedOrganizationalUnits: string[];
  includedSystemsAndEnvironments: string[];
  excludedSystemsRationale?: string | null;
  authorizedControlIds: string[];
  authorizedObligationIds: string[];
  assessmentPeriodStart: string;
  assessmentPeriodEnd: string;
  watermarkDownloadsRequired: boolean;
  approvedAt: string;
  approvedByUserId: string;
}

export interface EvidenceAccessPermission {
  id: string;
  engagementId: string;
  organizationId: string;
  evidenceId: string;
  controlId: string;
  controlCode: string;
  originalFilename: string;
  grantedByUserId: string;
  grantedByName: string;
  grantedAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  downloadWatermarked: boolean;
}

export interface EngagementApprovalEntry {
  id: string;
  step:
    | 'CLIENT_INITIATION'
    | 'SCOPE_DEFINITION'
    | 'CLIENT_EXECUTIVE_AUTHORIZATION'
    | 'AUDIT_FIRM_ACCEPTANCE'
    | 'REVOCATION';
  actorUserId: string;
  actorName: string;
  actorRole: string;
  decision: 'APPROVED' | 'REJECTED' | 'REVOKED';
  justification: string;
  timestamp: string;
}

export interface ExternalAuditEngagement {
  id: string;
  engagementCode: string;
  title: string;
  clientId: string;
  tenantId: string;
  organizationId: string;
  organizationName: string;
  auditFirmId: string;
  auditFirmName: string;
  engagementType: AuditEngagementType;
  frameworkCode: string;
  frameworkVersion: string;
  approvedOrganizationalScope: AuditScopeRecord;
  assessmentPeriod: string;
  startDate: string;
  expirationDate: string;
  authorizedAuditTeam: AuditEngagementMember[];
  authorizedEvidenceIds: string[];
  accessPermissionsSummary: string[];
  status: ExternalEngagementStatus;
  approvalRecords: EngagementApprovalEntry[];
  revokedAt?: string | null;
  revokedByUserId?: string | null;
  revocationReason?: string | null;
  /** Invariant: Creating an engagement never auto-increases the GRAM readiness score */
  automaticallyIncreasesReadinessScore: false;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalEvidenceRequest {
  id: string;
  engagementId: string;
  organizationId: string;
  controlId: string;
  controlCode: string;
  obligationRef?: string | null;
  requestCode: string;
  title: string;
  description: string;
  requestedByUserId: string;
  requestedByName: string;
  dueDate: string;
  status: 'OPEN' | 'FULFILLED_PENDING_AUDITOR_REVIEW' | 'ACCEPTED_BY_AUDITOR' | 'RETURNED_FOR_CLARIFICATION';
  linkedAssuranceEvidenceIds: string[];
  clientSubmissionNote?: string | null;
  auditorReviewNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IndependentControlTest {
  id: string;
  engagementId: string;
  organizationId: string;
  controlId: string;
  controlCode: string;
  controlTitle: string;
  originClassification: 'EXTERNAL_AUDITOR_FINDING';
  testProcedure: string;
  sampleSize: number;
  exceptionsObserved: number;
  conclusion: 'OPERATING_EFFECTIVELY' | 'EXCEPTION_NOTED' | 'DEFICIENCY' | 'MATERIAL_WEAKNESS' | 'NOT_TESTED';
  testedByUserId: string;
  testedByName: string;
  testedAt: string;
  evidenceIdsReviewed: string[];
  notes: string;
}

export interface AuditFindingRevision {
  revisionNumber: number;
  revisedByUserId: string;
  revisedByName: string;
  revisedAt: string;
  previousStatus: IndependentAuditFinding['status'];
  newStatus: IndependentAuditFinding['status'];
  revisionSummary: string;
}

export interface IndependentAuditFinding {
  id: string;
  findingCode: string;
  engagementId: string;
  organizationId: string;
  auditFirmId: string;
  controlId: string;
  controlCode: string;
  obligationRef?: string | null;
  originClassification: 'EXTERNAL_AUDITOR_FINDING';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'OBSERVATION';
  title: string;
  /** Preserved immutably after initial publication */
  originalFindingText: string;
  currentAssessmentNote: string;
  recommendation: string;
  status:
    | 'OPEN'
    | 'MANAGEMENT_RESPONSE_SUBMITTED'
    | 'REMEDIATION_UNDER_AUDITOR_REVIEW'
    | 'VERIFIED_RESOLVED'
    | 'UNRESOLVED_CARRIED_TO_REPORT';
  authoredByUserId: string;
  authoredByName: string;
  authoredAt: string;
  revisionHistory: AuditFindingRevision[];
  /** Optional explicit human-reviewed link to a Readiness Engine observation (never auto-mutates score) */
  linkedReadinessObservationId?: string | null;
  remediationVerifiedByUserId?: string | null;
  remediationVerifiedAt?: string | null;
  remediationVerificationNote?: string | null;
}

export interface ManagementResponseRecord {
  id: string;
  findingId: string;
  engagementId: string;
  organizationId: string;
  responseText: string;
  correctiveActionPlan: string;
  targetRemediationDate: string;
  supplementaryEvidenceIds: string[];
  submittedByUserId: string;
  submittedByName: string;
  submittedByRole: string;
  submittedAt: string;
}

export interface ConfidentialAuditWorkpaper {
  id: string;
  workpaperRef: string;
  engagementId: string;
  organizationId: string;
  auditFirmId: string;
  title: string;
  category: 'PLANNING' | 'SAMPLING_WORKSHEET' | 'WALKTHROUGH_NOTES' | 'TESTING_EVALUATION' | 'QUALITY_REVIEW';
  confidentiality: 'AUDITOR_FIRM_CONFIDENTIAL';
  /** Invariant: Strictly isolated from clients, Grimsky advisors, and ordinary platform admins */
  visibleToClientOrAdvisor: false;
  contentSummary: string;
  linkedControlIds: string[];
  storagePath: string; // Private firm-scoped bucket path
  authoredByUserId: string;
  authoredByName: string;
  reviewedByUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IndependentAuditReport {
  id: string;
  reportCode: string;
  engagementId: string;
  organizationId: string;
  auditFirmId: string;
  auditFirmName: string;
  originClassification: 'INDEPENDENT_CERTIFICATION';
  title: string;
  frameworkCode: string;
  frameworkVersion: string;
  opinionType:
    | 'UNQUALIFIED_OPINION'
    | 'QUALIFIED_OPINION'
    | 'ADVERSE_OPINION'
    | 'ATTESTATION_ISSUED'
    | 'DRAFT_IN_PROGRESS';
  assessmentPeriod: string;
  executiveSummary: string;
  issuedByUserId: string;
  issuedByName: string;
  issuedAt: string;
  isDistinctFromGrimskyReadinessAssessment: true;
  status: 'DRAFT' | 'ISSUED_FINAL' | 'SUPERSEDED';
}

export interface AuditAccessLogEntry {
  id: string;
  engagementId: string;
  organizationId: string;
  auditFirmId: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType:
    | 'ENGAGEMENT'
    | 'CONTROL'
    | 'EVIDENCE'
    | 'EVIDENCE_REQUEST'
    | 'CONTROL_TEST'
    | 'AUDIT_FINDING'
    | 'MANAGEMENT_RESPONSE'
    | 'WORKPAPER'
    | 'AUDIT_REPORT';
  resourceId: string;
  outcome: 'ALLOWED' | 'DENIED';
  reason?: string | null;
  timestamp: string;
}
