// ==============================================================================
// GRIMSKY READINESS — Common Approval Infrastructure & Historical Versioning
// Founder & Lead Architect: Caroline Ikiriinya
//
// Provides:
// - Reusable 9-state Approval Workflow Definitions & Approval Records
//   (DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED /
//    RETURNED_FOR_CORRECTION → EFFECTIVE → SUPERSEDED → ARCHIVED)
// - Enforced Separation of Duties (prevents submitters from approving their own
//   submissions wherever independent review is required)
// - Optimistic Concurrency Checks (`expectedVersion`) on review transitions
// - Immutable Historical Assessment Snapshots recording exact methodology,
//   framework, obligation, evidence, and scope versions so methodology changes
//   NEVER silently recalculate or overwrite completed assessments.
// ==============================================================================

import {
  AdministrativeTier,
  ApprovableEntityCategory,
  ApprovalRecord,
  ApprovalWorkflowDefinition,
  ApprovalWorkflowStatus,
  ImmutableAssessmentSnapshot,
} from '../types/platformArchitecture';

export const APPROVAL_WORKFLOW_DEFINITIONS: Record<
  ApprovableEntityCategory,
  ApprovalWorkflowDefinition
> = {
  REGULATORY_CHANGE: {
    category: 'REGULATORY_CHANGE',
    displayName: 'Global Regulatory Knowledge Amendment',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    allowedApproverRoles: ['PLATFORM_ADMIN'],
    requiredCriteria: [
      'Authoritative statutory or standards body citation verified',
      'Common control crosswalk impact assessed',
      'Historical assessment preservation verified',
    ],
    requireJustificationOnDecision: true,
  },
  EVIDENCE_VERIFICATION: {
    category: 'EVIDENCE_VERIFICATION',
    displayName: 'Independent Evidence Verification',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['GRIMSKY_PROFESSIONAL_SERVICES', 'CLIENT_ORG_ADMIN'],
    allowedApproverRoles: ['ADVISOR', 'OWNER', 'ADMIN', 'COMPLIANCE_MANAGER'],
    requiredCriteria: [
      'Artifact SHA-256 integrity verified',
      'Artifact covers declared assessment period and control objective',
      'Uploaded by a different actor than verifying reviewer',
    ],
    requireJustificationOnDecision: true,
  },
  POLICY_APPROVAL: {
    category: 'POLICY_APPROVAL',
    displayName: 'Organizational Policy Approval',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['CLIENT_ORG_ADMIN'],
    allowedApproverRoles: ['OWNER', 'ADMIN'],
    requiredCriteria: [
      'Mapped to applicable organizational obligations',
      'Owner and annual review cadence assigned',
      'Workforce communication plan defined',
    ],
    requireJustificationOnDecision: true,
  },
  RISK_ACCEPTANCE: {
    category: 'RISK_ACCEPTANCE',
    displayName: 'Residual Risk Acceptance',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    allowedApproverRoles: ['OWNER', 'ADMIN', 'ADVISOR'],
    requiredCriteria: [
      'Compensating controls documented',
      'Expiration/re-evaluation date established',
      'Residual impact does not breach mandatory regulatory prohibition',
    ],
    requireJustificationOnDecision: true,
  },
  ASSESSMENT_VALIDATION: {
    category: 'ASSESSMENT_VALIDATION',
    displayName: 'Readiness Assessment Approval & Snapshot Lock',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['GRIMSKY_PROFESSIONAL_SERVICES', 'CLIENT_ORG_ADMIN'],
    allowedApproverRoles: ['ADVISOR', 'OWNER'],
    requiredCriteria: [
      'All non-compensatory readiness gates evaluated',
      'Supporting evidence verified independently',
      'Scope, framework versions, and GRAM methodology version recorded',
    ],
    requireJustificationOnDecision: true,
  },
  TRUST_DISCLOSURE: {
    category: 'TRUST_DISCLOSURE',
    displayName: 'External Trust Center Disclosure Publication',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    allowedApproverRoles: ['OWNER', 'ADMIN', 'ADVISOR'],
    requiredCriteria: [
      'No unredacted confidential client data or credentials included',
      'Claims align with latest verified assessment snapshot',
    ],
    requireJustificationOnDecision: true,
  },
  METHODOLOGY_CHANGE: {
    category: 'METHODOLOGY_CHANGE',
    displayName: 'GRAM Scoring Methodology Calibration',
    requiresIndependentReviewer: true,
    allowedApproverTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    allowedApproverRoles: ['PLATFORM_ADMIN'],
    requiredCriteria: [
      'Dimension weights sum strictly to 100%',
      'Non-compensatory readiness gates preserved',
      'Completed historical snapshots remain immutable',
    ],
    requireJustificationOnDecision: true,
  },
};

function computeDeterministicSnapshotHash(input: Record<string, unknown>): string {
  const serialized = JSON.stringify(input);
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `snap_${(hash >>> 0).toString(16).padStart(8, '0')}_${serialized.length}`;
}

class ApprovalAndVersioningService {
  private approvals: ApprovalRecord[] = [
    {
      id: 'appr-seed-001',
      organizationId: 'org-acme-001',
      entityCategory: 'EVIDENCE_VERIFICATION',
      entityId: 'ev-soc2-mfa-2026',
      entityTitle: 'AWS IAM MFA Enforcement Export (Q1 2026)',
      entityVersion: 1,
      status: 'UNDER_REVIEW',
      submittedByUserId: 'prof-preview-003',
      submittedByEmail: 'priya.nair@client-preview.invalid',
      submittedAt: new Date(Date.now() - 86400000).toISOString(),
      reviewCriteriaEvaluated: ['Artifact SHA-256 integrity verified'],
      recordVersion: 1,
    },
  ];

  private snapshots: ImmutableAssessmentSnapshot[] = [];

  listApprovals(params: { organizationId: string | null; isGlobalAdmin: boolean }): ApprovalRecord[] {
    if (params.isGlobalAdmin && params.organizationId === null) {
      return [...this.approvals];
    }
    return this.approvals.filter(
      (a) => a.organizationId === params.organizationId || (params.isGlobalAdmin && a.organizationId === null)
    );
  }

  submitForApproval(input: {
    organizationId: string | null;
    entityCategory: ApprovableEntityCategory;
    entityId: string;
    entityTitle: string;
    entityVersion: number;
    submittedByUserId: string;
    submittedByEmail: string;
  }): ApprovalRecord {
    const record: ApprovalRecord = {
      id: `appr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      entityCategory: input.entityCategory,
      entityId: input.entityId,
      entityTitle: input.entityTitle,
      entityVersion: input.entityVersion,
      status: 'SUBMITTED',
      submittedByUserId: input.submittedByUserId,
      submittedByEmail: input.submittedByEmail.toLowerCase(),
      submittedAt: new Date().toISOString(),
      reviewCriteriaEvaluated: [],
      recordVersion: 1,
    };
    this.approvals.unshift(record);
    return record;
  }

  /**
   * Executes a governed approval transition with:
   * 1. Separation of Duties check (blocks self-approval)
   * 2. Authorized reviewer tier/role check
   * 3. Optimistic concurrency check (`expectedRecordVersion`)
   * 4. Mandatory written justification
   */
  decideApproval(input: {
    approvalId: string;
    expectedRecordVersion?: number;
    decision: Extract<
      ApprovalWorkflowStatus,
      'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'RETURNED_FOR_CORRECTION' | 'EFFECTIVE' | 'SUPERSEDED' | 'ARCHIVED'
    >;
    reviewerUserId: string;
    reviewerEmail: string;
    reviewerRole: string;
    reviewerTier: AdministrativeTier;
    criteriaEvaluated: string[];
    justification: string;
  }): { ok: true; record: ApprovalRecord } | { ok: false; code: string; status: number; message: string } {
    const record = this.approvals.find((a) => a.id === input.approvalId);
    if (!record) {
      return { ok: false, code: 'APPROVAL_NOT_FOUND', status: 404, message: 'Approval record not found.' };
    }

    if (
      typeof input.expectedRecordVersion === 'number' &&
      record.recordVersion !== input.expectedRecordVersion
    ) {
      return {
        ok: false,
        code: 'OPTIMISTIC_CONCURRENCY_CONFLICT',
        status: 409,
        message: `Record version conflict: expected v${input.expectedRecordVersion}, current version is v${record.recordVersion}. Reload before retrying.`,
      };
    }

    const def = APPROVAL_WORKFLOW_DEFINITIONS[record.entityCategory];

    // Enforce Separation of Duties (SoD) on final approval/effective transitions
    const isSelfReview =
      record.submittedByUserId === input.reviewerUserId ||
      record.submittedByEmail.toLowerCase() === input.reviewerEmail.toLowerCase();

    if (
      def.requiresIndependentReviewer &&
      (input.decision === 'APPROVED' || input.decision === 'EFFECTIVE') &&
      isSelfReview
    ) {
      return {
        ok: false,
        code: 'SEPARATION_OF_DUTIES_VIOLATION',
        status: 403,
        message: `Separation of Duties policy prevents submitter (${input.reviewerEmail}) from approving their own ${def.displayName} submission.`,
      };
    }

    if (
      !def.allowedApproverTiers.includes(input.reviewerTier) &&
      !def.allowedApproverRoles.includes(input.reviewerRole as any)
    ) {
      return {
        ok: false,
        code: 'APPROVER_TIER_UNAUTHORIZED',
        status: 403,
        message: `Role '${input.reviewerRole}' (${input.reviewerTier}) is not authorized to decide ${def.displayName} approvals.`,
      };
    }

    if (def.requireJustificationOnDecision && input.justification.trim().length < 5) {
      return {
        ok: false,
        code: 'JUSTIFICATION_REQUIRED',
        status: 400,
        message: 'A written review justification (minimum 5 characters) is required for audit defensibility.',
      };
    }

    const now = new Date().toISOString();
    record.status = input.decision;
    record.reviewerUserId = input.reviewerUserId;
    record.reviewerEmail = input.reviewerEmail.toLowerCase();
    record.reviewerTier = input.reviewerTier;
    record.reviewCriteriaEvaluated = input.criteriaEvaluated;
    record.decisionJustification = input.justification.trim();
    record.decidedAt = now;
    if (input.decision === 'EFFECTIVE') {
      record.effectiveAt = now;
    }
    record.recordVersion += 1;

    return { ok: true, record: { ...record } };
  }

  /**
   * Locks an immutable historical assessment snapshot with all exact versions used.
   * Subsequent methodology weight changes or global regulatory updates NEVER
   * mutate or silently recalculate existing snapshots.
   */
  createImmutableAssessmentSnapshot(input: {
    organizationId: string;
    assessmentId: string;
    assessmentTitle: string;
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
  }): ImmutableAssessmentSnapshot {
    const existingForAssessment = this.snapshots.filter(
      (s) => s.organizationId === input.organizationId && s.assessmentId === input.assessmentId
    );
    const snapshotVersion = existingForAssessment.length + 1;
    const lockedAt = new Date().toISOString();
    const immutableHash = computeDeterministicSnapshotHash({
      ...input,
      snapshotVersion,
      lockedAt,
    });

    const snapshot: ImmutableAssessmentSnapshot = Object.freeze({
      snapshotId: `snap-${Date.now()}-${snapshotVersion}`,
      organizationId: input.organizationId,
      assessmentId: input.assessmentId,
      assessmentTitle: input.assessmentTitle,
      snapshotVersion,
      lockedAt,
      approvedByUserId: input.approvedByUserId,
      approvedByEmail: input.approvedByEmail,
      methodologyVersion: input.methodologyVersion,
      frameworkVersions: Object.freeze({ ...input.frameworkVersions }),
      obligationVersionHashes: Object.freeze([...input.obligationVersionHashes]) as string[],
      evidenceVersionIds: Object.freeze([...input.evidenceVersionIds]) as string[],
      scopeSummary: input.scopeSummary,
      readinessScore: input.readinessScore,
      readinessBand: input.readinessBand,
      passedGatesCount: input.passedGatesCount,
      failedGatesCount: input.failedGatesCount,
      immutableHash,
    });

    this.snapshots.unshift(snapshot);
    return snapshot;
  }

  listAssessmentSnapshots(organizationId: string): ImmutableAssessmentSnapshot[] {
    return this.snapshots.filter((s) => s.organizationId === organizationId);
  }
}

export const approvalAndVersioningService = new ApprovalAndVersioningService();
