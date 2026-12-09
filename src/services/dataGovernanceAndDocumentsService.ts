// ==============================================================================
// GRIMSKY READINESS — Shared Document/Evidence & Data Governance Service
// Founder & Lead Architect: Caroline Ikiriinya
//
// Enforces:
// - Private Supabase Storage bucket architecture (`grimsky-compliance-evidence`,
//   strictly private, tenant-prefixed path confinement, `publicAccessible: false`)
// - Strict separation between Document Upload (`UPLOADED_UNVERIFIED`) and
//   Independent Evidence Verification (`VERIFIED` via Separation of Duties)
// - Three-tier confidential document access checks (Global Admins do NOT get
//   automatic unrestricted client document access without formal assignment or
//   audited break-glass ticket)
// - Data Governance clarity: separates requested contractual residency from
//   actual infrastructure region (`us-west-2`), enforces legal hold, and NEVER
//   auto-deletes confidential client records on subscription cancellation.
// ==============================================================================

import {
  AdministrativeTier,
  ConfidentialityClassification,
  DataGovernanceProfile,
  SharedDocumentRecord,
} from '../types/platformArchitecture';
import { evaluateConfidentialClientDocumentAccess } from '../config/rbacPolicy';
import { approvalAndVersioningService } from './approvalAndVersioningService';
import { workflowEngine } from './workflowEngine';

export const ACTUAL_INFRASTRUCTURE_REGION = 'Supabase PostgreSQL — West US (Oregon / us-west-2)';

function sanitizeStorageSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 96);
}

/**
 * Generates a strictly tenant-confined private Supabase Storage path.
 * Never permits path traversal (`..`) or public bucket prefixes.
 */
export function buildPrivateTenantStoragePath(params: {
  organizationId: string;
  documentType: SharedDocumentRecord['documentType'];
  documentId: string;
  versionNumber: number;
  originalFilename: string;
}): string {
  const safeOrg = sanitizeStorageSegment(params.organizationId);
  const safeType = sanitizeStorageSegment(params.documentType.toLowerCase());
  const safeDoc = sanitizeStorageSegment(params.documentId);
  const safeFile = sanitizeStorageSegment(params.originalFilename);
  return `org/${safeOrg}/${safeType}/${safeDoc}/v${params.versionNumber}/${safeFile}`;
}

class DataGovernanceAndDocumentsService {
  private readonly documents: SharedDocumentRecord[] = [
    {
      id: 'doc-acme-mfa-001',
      tenantId: 'org-acme-001',
      organizationId: 'org-acme-001',
      documentType: 'EVIDENCE_ARTIFACT',
      versionNumber: 1,
      title: 'AWS IAM MFA Enforcement Export (Q1 2026)',
      originalFilename: 'aws-iam-mfa-q1-2026.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 245120,
      sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      ownerUserId: 'prof-preview-003',
      ownerName: 'Priya Nair',
      confidentiality: 'RESTRICTED_CLIENT_DATA',
      storageProvider: 'SUPABASE_PRIVATE_STORAGE',
      storageBucket: 'grimsky-compliance-evidence',
      storagePath: 'org/org-acme-001/evidence_artifact/doc-acme-mfa-001/v1/aws-iam-mfa-q1-2026.pdf',
      publicAccessible: false,
      relatedControlIds: ['ctrl-iam-1'],
      relatedObligationIds: ['gobl-soc2-cc61'],
      relatedPolicyIds: ['pol-iam-001'],
      relatedRiskIds: [],
      verificationStatus: 'UPLOADED_UNVERIFIED',
      verifiedByUserId: null,
      verifiedAt: null,
      retentionDays: 2555, // 7 years audit retention
      legalHoldActive: false,
      expiresAt: new Date(Date.now() + 90 * 86400000).toISOString(),
      sharedWithAdvisorIds: ['prof-preview-001'],
      sharedWithAuditorEngagementIds: [],
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'doc-health-hipaa-001',
      tenantId: 'org-health-002',
      organizationId: 'org-health-002',
      documentType: 'EVIDENCE_ARTIFACT',
      versionNumber: 1,
      title: 'HIPAA PHI Encryption at Rest Verification',
      originalFilename: 'hipaa-kms-encryption-2026.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 188420,
      sha256Checksum: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      ownerUserId: 'prof-health-001',
      ownerName: 'Dr. Elena Rostova',
      confidentiality: 'RESTRICTED_CLIENT_DATA',
      storageProvider: 'SUPABASE_PRIVATE_STORAGE',
      storageBucket: 'grimsky-compliance-evidence',
      storagePath: 'org/org-health-002/evidence_artifact/doc-health-hipaa-001/v1/hipaa-kms-encryption-2026.pdf',
      publicAccessible: false,
      relatedControlIds: ['ctrl-enc-1'],
      relatedObligationIds: [],
      relatedPolicyIds: [],
      relatedRiskIds: [],
      verificationStatus: 'VERIFIED',
      verifiedByUserId: 'prof-preview-001',
      verifiedAt: new Date(Date.now() - 43200000).toISOString(),
      retentionDays: 2555,
      legalHoldActive: true,
      expiresAt: new Date(Date.now() + 180 * 86400000).toISOString(),
      sharedWithAdvisorIds: ['prof-preview-001'],
      sharedWithAuditorEngagementIds: ['eng-health-hipaa-2026'],
      createdAt: new Date(Date.now() - 172800000).toISOString(),
      updatedAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ];

  private readonly governanceProfiles = new Map<string, DataGovernanceProfile>();

  getGovernanceProfile(organizationId: string): DataGovernanceProfile {
    const existing = this.governanceProfiles.get(organizationId);
    if (existing) return { ...existing };

    const defaultRequestedResidency =
      organizationId === 'org-fin-003' ? 'Kenya / East Africa (Requested Contractual)' : 'United States (West US)';

    const profile: DataGovernanceProfile = {
      organizationId,
      defaultClassification: 'CONFIDENTIAL',
      retentionPolicyDays: 2555,
      legalHoldActive: organizationId === 'org-health-002',
      legalHoldReason:
        organizationId === 'org-health-002'
          ? 'Active HIPAA readiness assurance evidence preservation window.'
          : null,
      requestedContractualResidency: defaultRequestedResidency,
      actualInfrastructureRegion: ACTUAL_INFRASTRUCTURE_REGION,
      residencyAlignmentStatus:
        defaultRequestedResidency.includes('United States')
          ? 'ALIGNED'
          : 'CONTRACTUAL_REGION_NOT_YET_PROVISIONED',
      offboardingRetentionGraceDays: 90,
      autoDeleteOnCancellation: false,
      exportCapabilityStatus: 'JSON_MANIFEST_AVAILABLE',
      backupStatus: 'MANAGED_BY_SUPABASE_POSTGRES_AFTER_MIGRATION',
    };

    this.governanceProfiles.set(organizationId, profile);
    return { ...profile };
  }

  updateGovernanceProfile(
    organizationId: string,
    patch: Partial<
      Pick<
        DataGovernanceProfile,
        | 'defaultClassification'
        | 'retentionPolicyDays'
        | 'legalHoldActive'
        | 'legalHoldReason'
        | 'requestedContractualResidency'
        | 'offboardingRetentionGraceDays'
      >
    >
  ): DataGovernanceProfile {
    const current = this.getGovernanceProfile(organizationId);
    const updatedResidency = patch.requestedContractualResidency ?? current.requestedContractualResidency;
    const next: DataGovernanceProfile = {
      ...current,
      ...patch,
      requestedContractualResidency: updatedResidency,
      actualInfrastructureRegion: ACTUAL_INFRASTRUCTURE_REGION,
      residencyAlignmentStatus: updatedResidency.toLowerCase().includes('united states') ||
        updatedResidency.toLowerCase().includes('us-west')
        ? 'ALIGNED'
        : 'CONTRACTUAL_REGION_NOT_YET_PROVISIONED',
      autoDeleteOnCancellation: false, // Invariant
    };
    this.governanceProfiles.set(organizationId, next);
    return { ...next };
  }

  /**
   * Lists documents strictly for the authorized target organization, applying
   * Three-Tier Confidential Client Document Access Rules.
   */
  listDocumentsAuthorized(params: {
    organizationId: string;
    tier: AdministrativeTier;
    hasActiveOrgMembership: boolean;
    hasFormalAdvisorAssignment: boolean;
    hasActiveAuditorEngagementScope: boolean;
    auditedBreakGlassTicketId?: string | null;
  }): { ok: true; documents: SharedDocumentRecord[] } | { ok: false; status: number; reason: string } {
    const access = evaluateConfidentialClientDocumentAccess({
      tier: params.tier,
      targetOrganizationId: params.organizationId,
      hasActiveOrgMembership: params.hasActiveOrgMembership,
      hasFormalAdvisorAssignment: params.hasFormalAdvisorAssignment,
      hasActiveAuditorEngagementScope: params.hasActiveAuditorEngagementScope,
      auditedBreakGlassTicketId: params.auditedBreakGlassTicketId,
    });

    if (!access.allowed) {
      return { ok: false, status: 403, reason: access.reason };
    }

    let scoped = this.documents.filter((d) => d.organizationId === params.organizationId);
    // External auditors may ONLY view independently VERIFIED evidence artifacts
    if (params.tier === 'EXTERNAL_AUDITOR') {
      scoped = scoped.filter((d) => d.verificationStatus === 'VERIFIED');
    }

    return { ok: true, documents: scoped };
  }

  /**
   * Registers a newly uploaded document strictly as UPLOADED_UNVERIFIED (never
   * auto-approved on upload) and opens an independent Evidence Verification approval.
   */
  registerUploadedDocument(input: {
    tenantId: string;
    organizationId: string;
    documentType: SharedDocumentRecord['documentType'];
    title: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Checksum: string;
    ownerUserId: string;
    ownerEmail: string;
    ownerName: string;
    confidentiality?: ConfidentialityClassification;
    relatedControlIds?: string[];
    relatedObligationIds?: string[];
    expiresAt?: string | null;
  }): { document: SharedDocumentRecord; approvalId: string } {
    const id = `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();
    const doc: SharedDocumentRecord = {
      id,
      tenantId: input.tenantId,
      organizationId: input.organizationId,
      documentType: input.documentType,
      versionNumber: 1,
      title: input.title,
      originalFilename: input.originalFilename,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      sha256Checksum: input.sha256Checksum,
      ownerUserId: input.ownerUserId,
      ownerName: input.ownerName,
      confidentiality: input.confidentiality || 'RESTRICTED_CLIENT_DATA',
      storageProvider: 'SUPABASE_PRIVATE_STORAGE',
      storageBucket: 'grimsky-compliance-evidence',
      storagePath: buildPrivateTenantStoragePath({
        organizationId: input.organizationId,
        documentType: input.documentType,
        documentId: id,
        versionNumber: 1,
        originalFilename: input.originalFilename,
      }),
      publicAccessible: false,
      relatedControlIds: input.relatedControlIds || [],
      relatedObligationIds: input.relatedObligationIds || [],
      relatedPolicyIds: [],
      relatedRiskIds: [],
      verificationStatus: 'UPLOADED_UNVERIFIED', // Strictly separated from verification
      verifiedByUserId: null,
      verifiedAt: null,
      retentionDays: this.getGovernanceProfile(input.organizationId).retentionPolicyDays,
      legalHoldActive: this.getGovernanceProfile(input.organizationId).legalHoldActive,
      expiresAt: input.expiresAt || null,
      sharedWithAdvisorIds: [],
      sharedWithAuditorEngagementIds: [],
      createdAt: now,
      updatedAt: now,
    };

    this.documents.unshift(doc);

    const approval = approvalAndVersioningService.submitForApproval({
      organizationId: input.organizationId,
      entityCategory: 'EVIDENCE_VERIFICATION',
      entityId: doc.id,
      entityTitle: doc.title,
      entityVersion: doc.versionNumber,
      submittedByUserId: input.ownerUserId,
      submittedByEmail: input.ownerEmail,
    });

    return { document: doc, approvalId: approval.id };
  }

  /**
   * Independent Evidence Verification enforcing Separation of Duties (uploader
   * cannot self-verify their own evidence artifact).
   */
  verifyDocumentIndependently(input: {
    documentId: string;
    organizationId: string;
    reviewerUserId: string;
    reviewerEmail: string;
    reviewerRole: string;
    reviewerTier: AdministrativeTier;
    decision: 'VERIFIED' | 'REJECTED';
    justification: string;
  }): { ok: true; document: SharedDocumentRecord } | { ok: false; status: number; code: string; message: string } {
    const doc = this.documents.find(
      (d) => d.id === input.documentId && d.organizationId === input.organizationId
    );
    if (!doc) {
      return { ok: false, status: 404, code: 'DOCUMENT_NOT_FOUND', message: 'Document not found in organization.' };
    }

    if (doc.ownerUserId === input.reviewerUserId) {
      return {
        ok: false,
        status: 403,
        code: 'SEPARATION_OF_DUTIES_VIOLATION',
        message: 'Document uploader cannot self-verify their own evidence artifact. An independent reviewer is required.',
      };
    }

    doc.verificationStatus = input.decision;
    doc.verifiedByUserId = input.reviewerUserId;
    doc.verifiedAt = new Date().toISOString();
    doc.updatedAt = doc.verifiedAt;

    if (input.decision === 'REJECTED') {
      workflowEngine.processEvent(
        {
          eventId: `evt-ev-rej-${Date.now()}`,
          idempotencyKey: `ev-reject:${doc.id}:v${doc.versionNumber}`,
          eventType: 'EVIDENCE_REJECTED',
          actorUserId: input.reviewerUserId,
          actorEmail: input.reviewerEmail,
          actorRole: input.reviewerRole,
          organizationId: doc.organizationId,
          sourceModule: 'ASSURANCE',
          sourceEntityType: 'SharedDocumentRecord',
          sourceEntityId: doc.id,
          payload: { justification: input.justification },
          occurredAt: doc.verifiedAt,
        },
        input.reviewerTier
      );
    } else {
      workflowEngine.recordAuditEvent({
        domain: 'EVIDENCE',
        eventType: 'EVIDENCE_VERIFIED_INDEPENDENTLY',
        actorUserId: input.reviewerUserId,
        actorEmail: input.reviewerEmail,
        actorRole: input.reviewerRole,
        actorTier: input.reviewerTier,
        organizationId: doc.organizationId,
        entityType: 'SharedDocumentRecord',
        entityId: doc.id,
        changesSummary: `Evidence artifact ${doc.originalFilename} independently verified.`,
        reason: input.justification,
      });
    }

    return { ok: true, document: { ...doc } };
  }
}

export const dataGovernanceAndDocumentsService = new DataGovernanceAndDocumentsService();
