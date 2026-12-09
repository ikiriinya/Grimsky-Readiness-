// ==============================================================================
// GRIMSKY READINESS — Unified Pre-Backend Platform Architecture Contracts
// Founder & Lead Architect: Caroline Ikiriinya
//
// Centralizes typed contracts across:
// - Three-Tier Administrative Boundaries (Global / Professional Services / Client)
// - Global Knowledge Registry vs Client Implementation Records
// - Workflow Engine, Business Rules & Idempotent Event Processing
// - Common Approval Infrastructure with Separation of Duties (SoD)
// - Shared Historical Versioning & Immutable Assessment Snapshots
// - Shared Document/Evidence Architecture & Data Governance
// - Commercial Configuration & Unified Notifications
// - Safe AI Governance & Append-Only Audit Logging
// - Runtime Environments & Standard API Envelopes
// ==============================================================================

import { CanonicalMembershipRole } from './auth';
import { ProductModuleId } from './gre';

// -----------------------------------------------------------------------------
// 1. THREE-TIER ADMINISTRATIVE HIERARCHY
// -----------------------------------------------------------------------------
export type AdministrativeTier =
  | 'GRIMSKY_GLOBAL_ADMIN'
  | 'GRIMSKY_PROFESSIONAL_SERVICES'
  | 'CLIENT_ORG_ADMIN'
  | 'CLIENT_OPERATIONAL'
  | 'EXTERNAL_AUDITOR';

export type ConfidentialityClassification =
  | 'PUBLIC'
  | 'INTERNAL'
  | 'CONFIDENTIAL'
  | 'RESTRICTED_CLIENT_DATA';

export interface AdministrativeBoundaryDefinition {
  tier: AdministrativeTier;
  label: string;
  responsibilities: string[];
  explicitExclusions: string[];
  clientDocumentAccessPolicy:
    | 'DENIED_BY_DEFAULT_REQUIRES_ENGAGEMENT_OR_BREAK_GLASS'
    | 'ASSIGNED_CLIENT_ENGAGEMENTS_ONLY'
    | 'OWN_ORGANIZATION_ONLY'
    | 'APPROVED_ENGAGEMENT_EVIDENCE_ONLY';
  requiresMfaAal2: boolean;
}

// -----------------------------------------------------------------------------
// 2. ENVIRONMENT SEPARATION
// -----------------------------------------------------------------------------
export type DeploymentEnvironment =
  | 'LOCAL_DEMO'
  | 'DB_CONNECTED_DEV'
  | 'STAGING'
  | 'PRODUCTION';

export interface EnvironmentPolicy {
  environment: DeploymentEnvironment;
  allowDemoFallback: boolean;
  allowSeedDataInjection: boolean;
  requireLiveSupabaseAuth: boolean;
  requireCustomSmtp: boolean;
  actualInfrastructureRegion: string;
  actualHostingProvider: string;
}

// -----------------------------------------------------------------------------
// 3. SHARED VERSIONING & APPROVAL INFRASTRUCTURE
// -----------------------------------------------------------------------------
export type VersionLifecycleState = 'DRAFT' | 'ACTIVE' | 'HISTORICAL' | 'SUPERSEDED';

export type ApprovalWorkflowStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED_FOR_CORRECTION'
  | 'EFFECTIVE'
  | 'SUPERSEDED'
  | 'ARCHIVED';

export type ApprovableEntityCategory =
  | 'REGULATORY_CHANGE'
  | 'EVIDENCE_VERIFICATION'
  | 'POLICY_APPROVAL'
  | 'RISK_ACCEPTANCE'
  | 'ASSESSMENT_VALIDATION'
  | 'TRUST_DISCLOSURE'
  | 'METHODOLOGY_CHANGE';

export interface ApprovalWorkflowDefinition {
  category: ApprovableEntityCategory;
  displayName: string;
  requiresIndependentReviewer: boolean; // Enforces Separation of Duties
  allowedApproverTiers: AdministrativeTier[];
  allowedApproverRoles: (CanonicalMembershipRole | 'PLATFORM_ADMIN')[];
  requiredCriteria: string[];
  requireJustificationOnDecision: boolean;
}

export interface ApprovalRecord {
  id: string;
  organizationId: string | null; // null for Global Knowledge / Methodology records
  entityCategory: ApprovableEntityCategory;
  entityId: string;
  entityTitle: string;
  entityVersion: number;
  status: ApprovalWorkflowStatus;
  submittedByUserId: string;
  submittedByEmail: string;
  submittedAt: string;
  reviewerUserId?: string | null;
  reviewerEmail?: string | null;
  reviewerTier?: AdministrativeTier | null;
  reviewCriteriaEvaluated: string[];
  decisionJustification?: string | null;
  decidedAt?: string | null;
  effectiveAt?: string | null;
  supersededById?: string | null;
  recordVersion: number; // Optimistic concurrency version
}

export interface VersionedRecordMetadata {
  versionNumber: number;
  semanticVersion: string;
  versionState: VersionLifecycleState;
  effectiveFrom: string;
  effectiveTo?: string | null;
  supersedesVersionId?: string | null;
  changeSummary: string;
  authoredBy: string;
  approvedBy?: string | null;
}

export interface ImmutableAssessmentSnapshot {
  snapshotId: string;
  organizationId: string;
  assessmentId: string;
  assessmentTitle: string;
  snapshotVersion: number;
  lockedAt: string;
  approvedByUserId: string;
  approvedByEmail: string;
  methodologyVersion: string;
  frameworkVersions: Record<string, string>;
  obligationVersionHashes: string[];
  evidenceVersionIds: string[];
  scopeSummary: string;
  readinessScore: number;
  readinessBand: string;
  passedGatesCount: number;
  failedGatesCount: number;
  immutableHash: string;
}

// -----------------------------------------------------------------------------
// 4. CENTRALIZED GLOBAL KNOWLEDGE ARCHITECTURE
// -----------------------------------------------------------------------------
export interface GlobalFrameworkVersionRecord {
  id: string;
  code: string;
  name: string;
  authorityId: string;
  jurisdictionIds: string[];
  version: VersionedRecordMetadata;
  mandatoryByDefault: boolean; // Always false: applicability must be determined per org scope, never country alone
  obligationCount: number;
}

export interface GlobalObligationVersionRecord {
  id: string;
  frameworkCode: string;
  frameworkVersionId: string;
  clauseRef: string;
  title: string;
  authorityId: string;
  jurisdictionId: string;
  summary: string;
  mappedCommonControlCodes: string[];
  requiredEvidenceTemplates: string[];
  requiredTestingFrequency: 'CONTINUOUS' | 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL';
  version: VersionedRecordMetadata;
}

export interface GlobalCommonControlRecord {
  id: string;
  code: string;
  title: string;
  domain: string;
  objective: string;
  evidenceRequirements: string[];
  testingRequirements: string[];
  version: VersionedRecordMetadata;
}

export interface GlobalKnowledgeChangeReviewNotice {
  id: string;
  knowledgeRecordType: 'FRAMEWORK' | 'OBLIGATION' | 'COMMON_CONTROL' | 'METHODOLOGY' | 'READINESS_GATE';
  knowledgeRecordId: string;
  changeSummary: string;
  newSemanticVersion: string;
  requiresClientReview: boolean;
  overwritesHistoricalAssessments: false; // Invariant
  createdAt: string;
}

// -----------------------------------------------------------------------------
// 5. CENTRAL WORKFLOW ENGINE & BUSINESS RULES REGISTRY
// -----------------------------------------------------------------------------
export type WorkflowEventType =
  | 'REGULATORY_AMENDMENT_PUBLISHED'
  | 'CONTROL_IMPLEMENTATION_CHANGED'
  | 'CRITICAL_CONTROL_FAILED'
  | 'EVIDENCE_EXPIRED'
  | 'EVIDENCE_REJECTED'
  | 'POLICY_APPROVED'
  | 'POLICY_AMENDED'
  | 'EMPLOYEE_ONBOARDED'
  | 'EMPLOYEE_DEPARTED'
  | 'RISK_ESCALATED'
  | 'RISK_ACCEPTED'
  | 'ADVISOR_ASSIGNED'
  | 'ADVISOR_REVOKED'
  | 'AUDITOR_ACCESS_EXPIRED'
  | 'SUBSCRIPTION_CHANGED'
  | 'ASSESSMENT_APPROVED'
  | 'READINESS_GATE_FAILED'
  | 'TRUST_DISCLOSURE_INVALIDATED';

export interface WorkflowEvent {
  eventId: string;
  idempotencyKey: string;
  eventType: WorkflowEventType;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  organizationId: string;
  sourceModule: ProductModuleId | 'PLATFORM' | 'IAM' | 'COMMERCIAL';
  sourceEntityType: string;
  sourceEntityId: string;
  payload: Record<string, unknown>;
  occurredAt: string;
}

export interface BusinessRuleDefinition {
  ruleId: string;
  name: string;
  triggerEvent: WorkflowEventType;
  conditionsSummary: string;
  requiredActions: string[];
  responsibleRole: CanonicalMembershipRole | 'PLATFORM_ADMIN';
  affectedRecordTypes: string[];
  notificationRecipients: (CanonicalMembershipRole | 'PLATFORM_ADMIN')[];
  requiredApprovalCategory: ApprovableEntityCategory | null;
  assessmentImplications: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  slaDays: number;
  modifiableByClientUsers: false; // Platform security & methodology invariant
}

export interface WorkflowRemediationTask {
  id: string;
  idempotencyKey: string;
  organizationId: string;
  sourceEventId: string;
  triggeredByRuleId: string;
  title: string;
  description: string;
  assignedRole: CanonicalMembershipRole | 'PLATFORM_ADMIN';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  dueDate: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'COMPLETED';
  affectedEntityType: string;
  affectedEntityId: string;
  createdAt: string;
}

export interface WorkflowProcessingResult {
  eventId: string;
  idempotencyKey: string;
  deduplicated: boolean;
  matchedRuleIds: string[];
  tasksCreated: WorkflowRemediationTask[];
  notificationsCreated: UnifiedNotificationRecord[];
  reassessmentTriggered: boolean;
  processedAt: string;
  adapterMode: 'DEVELOPMENT_IN_MEMORY_ADAPTER' | 'SUPABASE_PERSISTENT_QUEUE';
}

// -----------------------------------------------------------------------------
// 6. UNIFIED NOTIFICATIONS ARCHITECTURE
// -----------------------------------------------------------------------------
export interface UnifiedNotificationRecord {
  id: string;
  organizationId: string;
  recipientUserId?: string | null;
  recipientRole: CanonicalMembershipRole | 'PLATFORM_ADMIN';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  /** Strictly redacted summary — never leaks confidential evidence contents or PII */
  safeSummary: string;
  sourceEntityType: string;
  sourceEntityId: string;
  sourceModule: ProductModuleId | 'SETTINGS' | 'ACTION_CENTER';
  channelInApp: boolean;
  channelEmailQueued: boolean;
  readStatus: 'UNREAD' | 'READ';
  deliveryStatus: 'DELIVERED_IN_APP' | 'EMAIL_QUEUED' | 'FAILED';
  escalationStatus: 'NONE' | 'PENDING_ESCALATION' | 'ESCALATED';
  createdAt: string;
}

// -----------------------------------------------------------------------------
// 7. SHARED DOCUMENT & EVIDENCE + DATA GOVERNANCE ARCHITECTURE
// -----------------------------------------------------------------------------
export interface SharedDocumentRecord {
  id: string;
  tenantId: string;
  organizationId: string;
  documentType: 'EVIDENCE_ARTIFACT' | 'POLICY_DOCUMENT' | 'AUDIT_REPORT' | 'VENDOR_SOC_REPORT' | 'TRAINING_RECORD' | 'TRUST_PACKET';
  versionNumber: number;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  ownerUserId: string;
  ownerName: string;
  confidentiality: ConfidentialityClassification;
  storageProvider: 'SUPABASE_PRIVATE_STORAGE';
  storageBucket: 'grimsky-compliance-evidence';
  storagePath: string; // Strictly private tenant-scoped path
  publicAccessible: false; // Invariant
  relatedControlIds: string[];
  relatedObligationIds: string[];
  relatedPolicyIds: string[];
  relatedRiskIds: string[];
  verificationStatus: 'UPLOADED_UNVERIFIED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  verifiedByUserId?: string | null;
  verifiedAt?: string | null;
  retentionDays: number;
  legalHoldActive: boolean;
  expiresAt?: string | null;
  sharedWithAdvisorIds: string[];
  sharedWithAuditorEngagementIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DataGovernanceProfile {
  organizationId: string;
  defaultClassification: ConfidentialityClassification;
  retentionPolicyDays: number;
  legalHoldActive: boolean;
  legalHoldReason?: string | null;
  requestedContractualResidency: string;
  actualInfrastructureRegion: string; // Honest infrastructure fact (e.g., Supabase West US us-west-2)
  residencyAlignmentStatus: 'ALIGNED' | 'CONTRACTUAL_REGION_NOT_YET_PROVISIONED';
  offboardingRetentionGraceDays: number;
  autoDeleteOnCancellation: false; // Invariant: never auto-delete confidential client records
  exportCapabilityStatus: 'JSON_MANIFEST_AVAILABLE' | 'FULL_DB_ARCHIVE_PENDING_MIGRATIONS';
  backupStatus: 'MANAGED_BY_SUPABASE_POSTGRES_AFTER_MIGRATION';
}

// -----------------------------------------------------------------------------
// 8. CENTRALIZED AUDIT & ACTIVITY LOGGING
// -----------------------------------------------------------------------------
export type PlatformAuditDomain =
  | 'USER_ACCESS'
  | 'PERMISSIONS'
  | 'MEMBERSHIPS'
  | 'ADVISOR_ASSIGNMENTS'
  | 'REGULATORY_OBLIGATIONS'
  | 'CONTROL_MAPPINGS'
  | 'POLICIES'
  | 'RISKS'
  | 'EVIDENCE'
  | 'ASSESSMENT_FINDINGS'
  | 'READINESS_CALCULATIONS'
  | 'COMMERCIAL_ENTITLEMENTS'
  | 'EXTERNAL_DISCLOSURES'
  | 'AI_USAGE'
  | 'DATA_GOVERNANCE';

export interface PlatformAuditEventRecord {
  id: string;
  domain: PlatformAuditDomain;
  eventType: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: string;
  actorTier: AdministrativeTier;
  organizationId: string | null;
  entityType: string;
  entityId: string;
  changesSummary: string;
  reason?: string | null;
  timestamp: string;
}

// -----------------------------------------------------------------------------
// 9. STANDARD API ENVELOPE & PAGINATION CONTRACTS
// -----------------------------------------------------------------------------
export interface ApiListQueryParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  search?: string;
  status?: string;
}

export interface StandardApiResponse<T> {
  success: boolean;
  apiVersion: 'v1';
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    organizationId?: string | null;
    total?: number;
    page?: number;
    pageSize?: number;
    adapterMode?: 'LIVE_SUPABASE' | 'DEVELOPMENT_PREVIEW';
    timestamp: string;
  };
}
