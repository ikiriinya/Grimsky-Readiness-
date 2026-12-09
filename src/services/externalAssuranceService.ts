// ==============================================================================
// GRIMSKY READINESS — Independent External Assurance & Auditor Portal Service
// Founder & Lead Architect: Caroline Ikiriinya
//
// Enforces:
// - Independent Audit Firm registration (Level 1 Global Admin) & firm memberships
//   (firm membership alone grants ZERO client access)
// - 10-step engagement-based onboarding, scope locking, approval & revocation
// - Strict record-level access to authorized Grimsky Assurance controls/evidence
//   (consumes authoritative Assurance records without duplicating documents)
// - Auditor independence: Clients & Grimsky Advisors CANNOT modify external
//   auditor findings or issue external certifications; original finding text is
//   preserved immutably alongside append-only revision history
// - Confidential Audit Workpapers strictly isolated to authorized engagement
//   audit team members (blocked for Clients, Grimsky Advisors, AND Global Admins)
// - Readiness Engine neutrality: opening an engagement or inviting an auditor
//   NEVER increases the Grimsky Readiness Index automatically
//
// Adapter Note: Operates via DEVELOPMENT_IN_MEMORY_ADAPTER until Migration 001c
// is executed against Supabase PostgreSQL.
// ==============================================================================

import {
  AuditAccessLogEntry,
  AuditEngagementMember,
  AuditEngagementType,
  AuditFirm,
  AuditFirmMemberRole,
  AuditFirmMembership,
  ConfidentialAuditWorkpaper,
  EvidenceAccessPermission,
  ExternalAuditEngagement,
  ExternalEvidenceRequest,
  IndependentAuditFinding,
  IndependentAuditReport,
  IndependentControlTest,
  ManagementResponseRecord,
} from '../types/externalAssurance';
import { AdministrativeTier } from '../types/platformArchitecture';
import { workflowEngine } from './workflowEngine';

export interface ExternalAssuranceActor {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  tier: AdministrativeTier;
  organizationId: string;
  authorizedOrganizationIds: string[];
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  mfaSatisfied: boolean;
  authMode: 'LIVE_SUPABASE' | 'ISOLATED_DEMO';
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

const NOW_ISO = new Date().toISOString();
const PLUS_90_DAYS = new Date(Date.now() + 90 * 86400000).toISOString();
const MINUS_15_DAYS = new Date(Date.now() - 15 * 86400000).toISOString();

class ExternalAssuranceService {
  private readonly auditFirms: AuditFirm[] = [
    {
      id: 'firm-deloitte-001',
      firmCode: 'AUD-FIRM-DELOITTE',
      legalName: 'Deloitte & Touche Assurance LLP',
      registrationNumber: 'AICPA-PCAOB-34-00192',
      accreditations: ['AICPA Peer-Reviewed CPA Firm', 'ANAB ISO/IEC 17021-1 Accredited'],
      primaryJurisdiction: 'United States / Global',
      contactEmail: 'assurance-intake@deloitte-example.invalid',
      status: 'VERIFIED_ACTIVE',
      registeredByUserId: 'prof-preview-001',
      registeredAt: MINUS_15_DAYS,
      updatedAt: MINUS_15_DAYS,
    },
    {
      id: 'firm-kpmg-002',
      firmCode: 'AUD-FIRM-KPMG',
      legalName: 'KPMG Cyber & Privacy Assurance Partners',
      registrationNumber: 'AICPA-ISO-88-44109',
      accreditations: ['AICPA SOC 2 Practitioner', 'HITRUST External Assessor', 'PCI QSA'],
      primaryJurisdiction: 'United Kingdom / East Africa / Global',
      contactEmail: 'cyber-assurance@kpmg-example.invalid',
      status: 'VERIFIED_ACTIVE',
      registeredByUserId: 'prof-preview-001',
      registeredAt: MINUS_15_DAYS,
      updatedAt: MINUS_15_DAYS,
    },
  ];

  private readonly firmMemberships: AuditFirmMembership[] = [
    {
      id: 'afm-001',
      auditFirmId: 'firm-deloitte-001',
      auditFirmName: 'Deloitte & Touche Assurance LLP',
      userProfileId: 'demo-auditor',
      email: 'auditor.preview@grimsky-demo.invalid',
      fullName: 'Marcus Vance, CPA, CISA',
      firmRole: 'LEAD_AUDITOR',
      professionalCredentials: 'CPA, CISA, ISO 27001 Lead Auditor',
      status: 'ACTIVE',
      grantsClientAccessDirectly: false,
      joinedAt: MINUS_15_DAYS,
    },
    {
      id: 'afm-002',
      auditFirmId: 'firm-deloitte-001',
      auditFirmName: 'Deloitte & Touche Assurance LLP',
      userProfileId: 'auditor-unassigned-colleague',
      email: 'colleague.unassigned@deloitte-example.invalid',
      fullName: 'Hannah Brooks, CISA',
      firmRole: 'ENGAGEMENT_TEAM_MEMBER',
      professionalCredentials: 'CISA',
      status: 'ACTIVE',
      grantsClientAccessDirectly: false,
      joinedAt: MINUS_15_DAYS,
    },
    {
      id: 'afm-003',
      auditFirmId: 'firm-kpmg-002',
      auditFirmName: 'KPMG Cyber & Privacy Assurance Partners',
      userProfileId: 'auditor-kpmg-lead',
      email: 'david.kamau@kpmg-example.invalid',
      fullName: 'David Kamau, CPA(K), CISSP',
      firmRole: 'FIRM_ADMIN',
      professionalCredentials: 'CPA(K), CISSP, QSA',
      status: 'ACTIVE',
      grantsClientAccessDirectly: false,
      joinedAt: MINUS_15_DAYS,
    },
  ];

  private readonly engagements: ExternalAuditEngagement[] = [
    {
      id: 'ext-eng-acme-soc2-2026',
      engagementCode: 'EA-2026-SOC2-001',
      title: 'FY2026 SOC 2 Type II Independent Examination',
      clientId: 'client-acme-001',
      tenantId: 'org-acme-001',
      organizationId: 'org-acme-001',
      organizationName: 'Acme Cloud Technologies',
      auditFirmId: 'firm-deloitte-001',
      auditFirmName: 'Deloitte & Touche Assurance LLP',
      engagementType: 'SOC2_TYPE_II',
      frameworkCode: 'SOC2',
      frameworkVersion: '2017-PoF-2022',
      approvedOrganizationalScope: {
        id: 'scope-acme-soc2-001',
        engagementId: 'ext-eng-acme-soc2-2026',
        organizationId: 'org-acme-001',
        includedOrganizationalUnits: ['Core SaaS Engineering', 'Cloud Security Operations', 'People & Identity'],
        includedSystemsAndEnvironments: ['AWS Production (us-west-2)', 'GitHub Enterprise', 'Google Workspace IdP'],
        excludedSystemsRationale: 'Internal marketing website excluded (no customer data processing).',
        authorizedControlIds: ['ctrl-iam-1', 'ctrl-iam-2', 'ctrl-enc-1', 'ctrl-chg-1', 'ctrl-gov-01'],
        authorizedObligationIds: ['gobl-soc2-cc61'],
        assessmentPeriodStart: '2026-01-01',
        assessmentPeriodEnd: '2026-12-31',
        watermarkDownloadsRequired: true,
        approvedAt: MINUS_15_DAYS,
        approvedByUserId: 'demo-client',
      },
      assessmentPeriod: '2026-01-01 to 2026-12-31',
      startDate: MINUS_15_DAYS,
      expirationDate: PLUS_90_DAYS,
      authorizedAuditTeam: [
        {
          id: 'aem-001',
          engagementId: 'ext-eng-acme-soc2-2026',
          auditFirmId: 'firm-deloitte-001',
          userProfileId: 'demo-auditor',
          email: 'auditor.preview@grimsky-demo.invalid',
          fullName: 'Marcus Vance, CPA, CISA',
          engagementRole: 'LEAD_AUDITOR',
          invitationStatus: 'ACCEPTED',
          invitedAt: MINUS_15_DAYS,
          acceptedAt: MINUS_15_DAYS,
          revokedAt: null,
          accessPermissions: {
            canReadAuthorizedControls: true,
            canReadAuthorizedEvidence: true,
            canCreateEvidenceRequests: true,
            canRecordControlTests: true,
            canAuthorIndependentFindings: true,
            canVerifyRemediation: true,
            canManageWorkpapers: true,
            canIssueIndependentReport: true,
          },
        },
      ],
      authorizedEvidenceIds: ['ev-1', 'ev-2', 'ev-3'],
      accessPermissionsSummary: [
        'READ_AUTHORIZED_CONTROLS',
        'READ_GRANTED_EVIDENCE_WATERMARKED',
        'CREATE_PBC_REQUESTS',
        'RECORD_INDEPENDENT_TESTS',
        'AUTHOR_INDEPENDENT_FINDINGS',
        'MANAGE_CONFIDENTIAL_WORKPAPERS',
      ],
      status: 'ACTIVE',
      approvalRecords: [
        {
          id: 'eappr-001',
          step: 'CLIENT_INITIATION',
          actorUserId: 'demo-client',
          actorName: 'Priya Nair (Client Admin)',
          actorRole: 'OWNER',
          decision: 'APPROVED',
          justification: 'Initiated FY2026 SOC 2 Type II external audit engagement with Deloitte & Touche Assurance LLP.',
          timestamp: MINUS_15_DAYS,
        },
        {
          id: 'eappr-002',
          step: 'CLIENT_EXECUTIVE_AUTHORIZATION',
          actorUserId: 'demo-client',
          actorName: 'Priya Nair (Client Admin)',
          actorRole: 'OWNER',
          decision: 'APPROVED',
          justification: 'Approved organizational scope, 90-day access window, and watermarked evidence permissions.',
          timestamp: MINUS_15_DAYS,
        },
      ],
      revokedAt: null,
      revokedByUserId: null,
      revocationReason: null,
      automaticallyIncreasesReadinessScore: false,
      createdByUserId: 'demo-client',
      createdAt: MINUS_15_DAYS,
      updatedAt: MINUS_15_DAYS,
    },
    {
      id: 'ext-eng-health-hipaa-2026',
      engagementCode: 'EA-2026-HIPAA-002',
      title: 'FY2026 HIPAA Security Rule Independent Assessment',
      clientId: 'client-health-002',
      tenantId: 'org-health-002',
      organizationId: 'org-health-002',
      organizationName: 'Vanguard Health Systems',
      auditFirmId: 'firm-kpmg-002',
      auditFirmName: 'KPMG Cyber & Privacy Assurance Partners',
      engagementType: 'HIPAA_INDEPENDENT_ASSESSMENT',
      frameworkCode: 'HIPAA',
      frameworkVersion: '45CFR-2025.1',
      approvedOrganizationalScope: {
        id: 'scope-health-hipaa-002',
        engagementId: 'ext-eng-health-hipaa-2026',
        organizationId: 'org-health-002',
        includedOrganizationalUnits: ['Clinical Data Platform', 'Healthcare Security'],
        includedSystemsAndEnvironments: ['EHR Analytics Vault', 'AWS KMS HIPAA Enclave'],
        excludedSystemsRationale: 'Non-PHI billing brochure site excluded.',
        authorizedControlIds: ['ctrl-enc-1', 'ctrl-iam-1'],
        authorizedObligationIds: [],
        assessmentPeriodStart: '2026-01-01',
        assessmentPeriodEnd: '2026-12-31',
        watermarkDownloadsRequired: true,
        approvedAt: MINUS_15_DAYS,
        approvedByUserId: 'prof-health-001',
      },
      assessmentPeriod: '2026-01-01 to 2026-12-31',
      startDate: MINUS_15_DAYS,
      expirationDate: PLUS_90_DAYS,
      authorizedAuditTeam: [
        {
          id: 'aem-002',
          engagementId: 'ext-eng-health-hipaa-2026',
          auditFirmId: 'firm-kpmg-002',
          userProfileId: 'auditor-kpmg-lead',
          email: 'david.kamau@kpmg-example.invalid',
          fullName: 'David Kamau, CPA(K), CISSP',
          engagementRole: 'LEAD_AUDITOR',
          invitationStatus: 'ACCEPTED',
          invitedAt: MINUS_15_DAYS,
          acceptedAt: MINUS_15_DAYS,
          revokedAt: null,
          accessPermissions: {
            canReadAuthorizedControls: true,
            canReadAuthorizedEvidence: true,
            canCreateEvidenceRequests: true,
            canRecordControlTests: true,
            canAuthorIndependentFindings: true,
            canVerifyRemediation: true,
            canManageWorkpapers: true,
            canIssueIndependentReport: true,
          },
        },
      ],
      authorizedEvidenceIds: ['ev-health-1'],
      accessPermissionsSummary: ['READ_AUTHORIZED_CONTROLS', 'READ_GRANTED_EVIDENCE_WATERMARKED'],
      status: 'ACTIVE',
      approvalRecords: [],
      revokedAt: null,
      revokedByUserId: null,
      revocationReason: null,
      automaticallyIncreasesReadinessScore: false,
      createdByUserId: 'prof-health-001',
      createdAt: MINUS_15_DAYS,
      updatedAt: MINUS_15_DAYS,
    },
  ];

  private readonly evidencePermissions: EvidenceAccessPermission[] = [
    {
      id: 'eap-001',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      evidenceId: 'ev-1',
      controlId: 'ctrl-iam-1',
      controlCode: 'IAM-01',
      originalFilename: 'q1_2026_aws_iam_mfa_enforcement_report.pdf',
      grantedByUserId: 'demo-client',
      grantedByName: 'Priya Nair',
      grantedAt: MINUS_15_DAYS,
      expiresAt: PLUS_90_DAYS,
      revokedAt: null,
      downloadWatermarked: true,
    },
    {
      id: 'eap-002',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      evidenceId: 'ev-2',
      controlId: 'ctrl-enc-1',
      controlCode: 'ENC-01',
      originalFilename: 's3_kms_encryption_audit_export.json',
      grantedByUserId: 'demo-client',
      grantedByName: 'Priya Nair',
      grantedAt: MINUS_15_DAYS,
      expiresAt: PLUS_90_DAYS,
      revokedAt: null,
      downloadWatermarked: true,
    },
  ];

  private readonly evidenceRequests: ExternalEvidenceRequest[] = [
    {
      id: 'pbc-001',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      controlId: 'ctrl-iam-2',
      controlCode: 'IAM-02',
      obligationRef: 'SOC2 CC6.2',
      requestCode: 'PBC-2026-014',
      title: 'Q1–Q2 2026 Terminated Employee Access Revocation Population & 5-User Sample',
      description:
        'Provide complete HR termination listing for the observation period and timestamped IdP/AWS deprovisioning tickets for the 5 sampled departures.',
      requestedByUserId: 'demo-auditor',
      requestedByName: 'Marcus Vance, CPA, CISA',
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
      status: 'OPEN',
      linkedAssuranceEvidenceIds: [],
      clientSubmissionNote: null,
      auditorReviewNote: null,
      createdAt: MINUS_15_DAYS,
      updatedAt: MINUS_15_DAYS,
    },
  ];

  private readonly controlTests: IndependentControlTest[] = [
    {
      id: 'ict-001',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      controlId: 'ctrl-iam-1',
      controlCode: 'IAM-01',
      controlTitle: 'Enforce Multifactor Authentication on All Privileged & Cloud Accounts',
      originClassification: 'EXTERNAL_AUDITOR_FINDING',
      testProcedure:
        'Inspected AWS IAM credential report and Google Workspace MFA enforcement policy for population of 42 privileged users; sampled 15 accounts.',
      sampleSize: 15,
      exceptionsObserved: 1,
      conclusion: 'EXCEPTION_NOTED',
      testedByUserId: 'demo-auditor',
      testedByName: 'Marcus Vance, CPA, CISA',
      testedAt: NOW_ISO,
      evidenceIdsReviewed: ['ev-1'],
      notes: '1 legacy break-glass service user lacked hardware FIDO2 MFA enforcement during 14 days of Q1.',
    },
  ];

  private readonly auditFindings: IndependentAuditFinding[] = [
    {
      id: 'eaf-001',
      findingCode: 'EXF-2026-001',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      auditFirmId: 'firm-deloitte-001',
      controlId: 'ctrl-iam-1',
      controlCode: 'IAM-01',
      obligationRef: 'SOC2 CC6.1',
      originClassification: 'EXTERNAL_AUDITOR_FINDING',
      severity: 'HIGH',
      title: 'Delayed MFA Enforcement on Legacy Break-Glass IAM Account',
      originalFindingText:
        'During independent sample testing of 15 privileged AWS IAM accounts (SOC 2 CC6.1), 1 legacy break-glass account operated for 14 days without verified hardware MFA enforcement.',
      currentAssessmentNote:
        'Awaiting client management response, remediation proof, and independent follow-up testing before final report issuance.',
      recommendation:
        'Enforce SCP denying non-MFA interactive sessions, rotate break-glass credentials, and provide timestamped IAM credential report for follow-up sampling.',
      status: 'OPEN',
      authoredByUserId: 'demo-auditor',
      authoredByName: 'Marcus Vance, CPA, CISA',
      authoredAt: NOW_ISO,
      revisionHistory: [],
      linkedReadinessObservationId: null,
    },
  ];

  private readonly managementResponses: ManagementResponseRecord[] = [];

  private readonly workpapers: ConfidentialAuditWorkpaper[] = [
    {
      id: 'wp-001',
      workpaperRef: 'WP-CC6.1-SAMPLE-01',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      auditFirmId: 'firm-deloitte-001',
      title: 'Independent Statistical Sampling Methodology & IAM Population Tie-Out',
      category: 'SAMPLING_WORKSHEET',
      confidentiality: 'AUDITOR_FIRM_CONFIDENTIAL',
      visibleToClientOrAdvisor: false,
      contentSummary:
        'AICPA audit sampling worksheet (confidence level 95%, tolerable deviation rate 5%). Confidential to Deloitte & Touche engagement team; strictly excluded from client and Grimsky Advisor views.',
      linkedControlIds: ['ctrl-iam-1', 'ctrl-iam-2'],
      storagePath: 'org/org-acme-001/audit-workpapers/ext-eng-acme-soc2-2026/wp-001/sampling_cc61.xlsx',
      authoredByUserId: 'demo-auditor',
      authoredByName: 'Marcus Vance, CPA, CISA',
      reviewedByUserId: null,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  ];

  private readonly independentReports: IndependentAuditReport[] = [
    {
      id: 'iar-001',
      reportCode: 'RPT-SOC2-2026-DRAFT',
      engagementId: 'ext-eng-acme-soc2-2026',
      organizationId: 'org-acme-001',
      auditFirmId: 'firm-deloitte-001',
      auditFirmName: 'Deloitte & Touche Assurance LLP',
      originClassification: 'INDEPENDENT_CERTIFICATION',
      title: 'Independent Service Auditor Report — SOC 2 Type II (Draft Fieldwork)',
      frameworkCode: 'SOC2',
      frameworkVersion: '2017-PoF-2022',
      opinionType: 'DRAFT_IN_PROGRESS',
      assessmentPeriod: '2026-01-01 to 2026-12-31',
      executiveSummary:
        'Fieldwork in progress. Final independent CPA opinion will be issued solely by Deloitte & Touche Assurance LLP upon completion of remediation verification. Separate from Grimsky Readiness Assessment scores.',
      issuedByUserId: 'demo-auditor',
      issuedByName: 'Marcus Vance, CPA, CISA',
      issuedAt: NOW_ISO,
      isDistinctFromGrimskyReadinessAssessment: true,
      status: 'DRAFT',
    },
  ];

  private readonly accessLogs: AuditAccessLogEntry[] = [];

  // ---------------------------------------------------------------------------
  // CORE SECURITY GUARD: Engagement-Scoped External Auditor Verification
  // ---------------------------------------------------------------------------
  verifyAuditorEngagementAccess(
    actor: ExternalAssuranceActor,
    engagementId: string
  ): { ok: true; engagement: ExternalAuditEngagement; member: AuditEngagementMember; firmMembership: AuditFirmMembership } | { ok: false; status: number; code: string; message: string } {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) {
      return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Audit engagement not found.' };
    }

    // Check revocation & expiration FIRST
    if (engagement.status === 'REVOKED' || engagement.revokedAt) {
      this.logAccess(engagement, actor, 'ACCESS_CHECK', 'ENGAGEMENT', engagement.id, 'DENIED', 'Engagement revoked');
      return {
        ok: false,
        status: 403,
        code: 'ENGAGEMENT_REVOKED',
        message: 'External audit engagement access has been revoked.',
      };
    }

    if (engagement.status === 'EXPIRED' || new Date(engagement.expirationDate).getTime() <= Date.now()) {
      engagement.status = 'EXPIRED';
      this.logAccess(engagement, actor, 'ACCESS_CHECK', 'ENGAGEMENT', engagement.id, 'DENIED', 'Engagement expired');
      return {
        ok: false,
        status: 403,
        code: 'ENGAGEMENT_EXPIRED',
        message: 'External audit engagement access window has expired.',
      };
    }

    if (actor.authMode === 'LIVE_SUPABASE' && !actor.mfaSatisfied) {
      return {
        ok: false,
        status: 403,
        code: 'MFA_REQUIRED',
        message: 'External auditor access requires active Multifactor Authentication (AAL2).',
      };
    }

    // 1. Validate active Audit Firm Membership for the engagement's audit firm
    const firmMembership = this.firmMemberships.find(
      (fm) =>
        fm.auditFirmId === engagement.auditFirmId &&
        fm.status === 'ACTIVE' &&
        (fm.userProfileId === actor.userId || fm.email.toLowerCase() === actor.email.toLowerCase())
    );
    if (!firmMembership) {
      this.logAccess(engagement, actor, 'ACCESS_CHECK', 'ENGAGEMENT', engagement.id, 'DENIED', 'No active audit firm membership');
      return {
        ok: false,
        status: 403,
        code: 'AUDIT_FIRM_MEMBERSHIP_REQUIRED',
        message: 'Caller does not hold an active membership with the authorized external audit firm.',
      };
    }

    // 2. Validate explicit Engagement Team Membership (audit firm membership alone NEVER grants access!)
    const member = engagement.authorizedAuditTeam.find(
      (m) =>
        (m.userProfileId === actor.userId || m.email.toLowerCase() === actor.email.toLowerCase()) &&
        m.invitationStatus === 'ACCEPTED' &&
        !m.revokedAt
    );

    if (!member) {
      this.logAccess(
        engagement,
        actor,
        'ACCESS_CHECK',
        'ENGAGEMENT',
        engagement.id,
        'DENIED',
        'Audit firm membership alone does not grant client engagement access'
      );
      return {
        ok: false,
        status: 403,
        code: 'ENGAGEMENT_AUTHORIZATION_REQUIRED',
        message:
          'Audit firm membership alone does not grant access to client organizations. Explicit authorization on this specific engagement is required.',
      };
    }

    return { ok: true, engagement, member, firmMembership };
  }

  private canClientOrAdvisorViewEngagement(actor: ExternalAssuranceActor, engagement: ExternalAuditEngagement): boolean {
    if (actor.isPlatformAdmin) return true;
    return (
      actor.organizationId === engagement.organizationId ||
      actor.authorizedOrganizationIds.includes(engagement.organizationId)
    );
  }

  private logAccess(
    engagement: ExternalAuditEngagement,
    actor: ExternalAssuranceActor,
    action: string,
    resourceType: AuditAccessLogEntry['resourceType'],
    resourceId: string,
    outcome: 'ALLOWED' | 'DENIED',
    reason?: string
  ) {
    this.accessLogs.unshift({
      id: `alog-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      engagementId: engagement.id,
      organizationId: engagement.organizationId,
      auditFirmId: engagement.auditFirmId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      resourceType,
      resourceId,
      outcome,
      reason: reason || null,
      timestamp: new Date().toISOString(),
    });
    if (this.accessLogs.length > 500) {
      this.accessLogs.length = 500;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. AUDIT FIRMS (Level 1 Registration + Authorized Directory Read)
  // ---------------------------------------------------------------------------
  listAuditFirms(): AuditFirm[] {
    return [...this.auditFirms];
  }

  registerAuditFirm(
    actor: ExternalAssuranceActor,
    input: {
      legalName: string;
      registrationNumber: string;
      accreditations: string[];
      primaryJurisdiction: string;
      contactEmail: string;
    }
  ): ServiceResult<AuditFirm> {
    if (!actor.isPlatformAdmin) {
      return {
        ok: false,
        status: 403,
        code: 'GLOBAL_ADMIN_REQUIRED',
        message: 'Only Level 1 Grimsky Global Administration can register verified external audit firms.',
      };
    }

    const now = new Date().toISOString();
    const firm: AuditFirm = {
      id: `firm-${Date.now()}`,
      firmCode: `AUD-FIRM-${input.legalName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10)}`,
      legalName: input.legalName.trim(),
      registrationNumber: input.registrationNumber.trim(),
      accreditations: input.accreditations,
      primaryJurisdiction: input.primaryJurisdiction.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
      status: 'VERIFIED_ACTIVE',
      registeredByUserId: actor.userId,
      registeredAt: now,
      updatedAt: now,
    };
    this.auditFirms.unshift(firm);
    return { ok: true, data: firm };
  }

  getAuditorFirmAffiliations(actor: ExternalAssuranceActor): AuditFirmMembership[] {
    return this.firmMemberships.filter(
      (fm) =>
        fm.userProfileId === actor.userId ||
        fm.email.toLowerCase() === actor.email.toLowerCase()
    );
  }

  // ---------------------------------------------------------------------------
  // 2. ENGAGEMENTS LISTING & 10-STEP ONBOARDING WORKFLOW
  // ---------------------------------------------------------------------------
  listEngagementsForActor(actor: ExternalAssuranceActor): ExternalAuditEngagement[] {
    if (actor.tier === 'EXTERNAL_AUDITOR') {
      return this.engagements.filter((e) => this.verifyAuditorEngagementAccess(actor, e.id).ok);
    }
    if (actor.isPlatformAdmin) {
      return [...this.engagements];
    }
    return this.engagements.filter((e) => this.canClientOrAdvisorViewEngagement(actor, e));
  }

  initiateEngagement(
    actor: ExternalAssuranceActor,
    input: {
      organizationId: string;
      organizationName: string;
      auditFirmId: string;
      title: string;
      engagementType: AuditEngagementType;
      frameworkCode: string;
      frameworkVersion: string;
      assessmentPeriodStart: string;
      assessmentPeriodEnd: string;
      includedOrganizationalUnits: string[];
      includedSystemsAndEnvironments: string[];
      authorizedControlIds: string[];
      expiresInDays: number;
      leadAuditorEmail?: string;
      leadAuditorName?: string;
    }
  ): ServiceResult<{ engagement: ExternalAuditEngagement; readinessScoreDelta: 0 }> {
    if (actor.tier === 'EXTERNAL_AUDITOR') {
      return {
        ok: false,
        status: 403,
        code: 'SELF_ASSIGNMENT_FORBIDDEN',
        message: 'External auditors cannot initiate engagements or self-assign access to client organizations.',
      };
    }

    const canInitiate =
      actor.isPlatformAdmin ||
      ((actor.role === 'OWNER' || actor.role === 'ADMIN') &&
        (actor.organizationId === input.organizationId || actor.authorizedOrganizationIds.includes(input.organizationId)));

    if (!canInitiate) {
      return {
        ok: false,
        status: 403,
        code: 'CLIENT_ADMIN_AUTHORIZATION_REQUIRED',
        message: 'Only authorized Level 3 Client Administrators (OWNER/ADMIN) can initiate external audit engagements.',
      };
    }

    const firm = this.auditFirms.find((f) => f.id === input.auditFirmId && f.status === 'VERIFIED_ACTIVE');
    if (!firm) {
      return {
        ok: false,
        status: 404,
        code: 'AUDIT_FIRM_NOT_VERIFIED',
        message: 'Selected independent audit firm was not found or is not verified active.',
      };
    }

    const now = new Date().toISOString();
    const engId = `ext-eng-${Date.now()}`;
    const expirationDate = new Date(Date.now() + Math.max(7, Math.min(365, input.expiresInDays)) * 86400000).toISOString();

    const team: AuditEngagementMember[] = [];
    if (input.leadAuditorEmail) {
      const normalizedEmail = input.leadAuditorEmail.trim().toLowerCase();
      const existingFirmMember = this.firmMemberships.find(
        (fm) => fm.auditFirmId === firm.id && fm.email.toLowerCase() === normalizedEmail
      );
      const profileId = existingFirmMember?.userProfileId || `ext-aud-${Date.now()}`;
      if (!existingFirmMember) {
        this.firmMemberships.push({
          id: `afm-${Date.now()}`,
          auditFirmId: firm.id,
          auditFirmName: firm.legalName,
          userProfileId: profileId,
          email: normalizedEmail,
          fullName: input.leadAuditorName?.trim() || normalizedEmail,
          firmRole: 'LEAD_AUDITOR',
          professionalCredentials: 'External Auditor (Invited)',
          status: 'ACTIVE',
          grantsClientAccessDirectly: false,
          joinedAt: now,
        });
      }
      team.push({
        id: `aem-${Date.now()}`,
        engagementId: engId,
        auditFirmId: firm.id,
        userProfileId: profileId,
        email: normalizedEmail,
        fullName: input.leadAuditorName?.trim() || existingFirmMember?.fullName || normalizedEmail,
        engagementRole: 'LEAD_AUDITOR',
        invitationStatus: 'ACCEPTED',
        invitedAt: now,
        acceptedAt: now,
        revokedAt: null,
        accessPermissions: {
          canReadAuthorizedControls: true,
          canReadAuthorizedEvidence: true,
          canCreateEvidenceRequests: true,
          canRecordControlTests: true,
          canAuthorIndependentFindings: true,
          canVerifyRemediation: true,
          canManageWorkpapers: true,
          canIssueIndependentReport: true,
        },
      });
    }

    const engagement: ExternalAuditEngagement = {
      id: engId,
      engagementCode: `EA-${new Date().getFullYear()}-${input.frameworkCode}-${Math.floor(100 + Math.random() * 900)}`,
      title: input.title.trim(),
      clientId: `client-${input.organizationId}`,
      tenantId: input.organizationId,
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      auditFirmId: firm.id,
      auditFirmName: firm.legalName,
      engagementType: input.engagementType,
      frameworkCode: input.frameworkCode,
      frameworkVersion: input.frameworkVersion,
      approvedOrganizationalScope: {
        id: `scope-${Date.now()}`,
        engagementId: engId,
        organizationId: input.organizationId,
        includedOrganizationalUnits: input.includedOrganizationalUnits,
        includedSystemsAndEnvironments: input.includedSystemsAndEnvironments,
        authorizedControlIds: input.authorizedControlIds,
        authorizedObligationIds: [],
        assessmentPeriodStart: input.assessmentPeriodStart,
        assessmentPeriodEnd: input.assessmentPeriodEnd,
        watermarkDownloadsRequired: true,
        approvedAt: now,
        approvedByUserId: actor.userId,
      },
      assessmentPeriod: `${input.assessmentPeriodStart} to ${input.assessmentPeriodEnd}`,
      startDate: now,
      expirationDate,
      authorizedAuditTeam: team,
      authorizedEvidenceIds: [],
      accessPermissionsSummary: [
        'READ_AUTHORIZED_CONTROLS',
        'READ_GRANTED_EVIDENCE_WATERMARKED',
        'CREATE_PBC_REQUESTS',
        'RECORD_INDEPENDENT_TESTS',
        'AUTHOR_INDEPENDENT_FINDINGS',
      ],
      status: 'ACTIVE',
      approvalRecords: [
        {
          id: `eappr-${Date.now()}`,
          step: 'CLIENT_EXECUTIVE_AUTHORIZATION',
          actorUserId: actor.userId,
          actorName: actor.fullName,
          actorRole: actor.role,
          decision: 'APPROVED',
          justification: `Authorized engagement with ${firm.legalName} (${input.frameworkCode} ${input.frameworkVersion}).`,
          timestamp: now,
        },
      ],
      revokedAt: null,
      revokedByUserId: null,
      revocationReason: null,
      automaticallyIncreasesReadinessScore: false,
      createdByUserId: actor.userId,
      createdAt: now,
      updatedAt: now,
    };

    this.engagements.unshift(engagement);
    this.logAccess(engagement, actor, 'ENGAGEMENT_INITIATED', 'ENGAGEMENT', engagement.id, 'ALLOWED');

    workflowEngine.recordAuditEvent({
      domain: 'USER_ACCESS',
      eventType: 'EXTERNAL_AUDIT_ENGAGEMENT_AUTHORIZED',
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      actorTier: actor.tier,
      organizationId: engagement.organizationId,
      entityType: 'ExternalAuditEngagement',
      entityId: engagement.id,
      changesSummary: `Authorized external audit engagement ${engagement.engagementCode} with ${firm.legalName}. Readiness score unchanged (delta=0).`,
      reason: 'Formal external assurance onboarding',
    });

    return { ok: true, data: { engagement, readinessScoreDelta: 0 } };
  }

  revokeEngagement(
    actor: ExternalAssuranceActor,
    engagementId: string,
    reason: string
  ): ServiceResult<ExternalAuditEngagement> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) {
      return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Audit engagement not found.' };
    }
    const allowed =
      actor.isPlatformAdmin ||
      ((actor.role === 'OWNER' || actor.role === 'ADMIN') &&
        (actor.organizationId === engagement.organizationId || actor.authorizedOrganizationIds.includes(engagement.organizationId)));

    if (!allowed) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Only Client Owners/Admins or Platform Admins can revoke an external engagement.' };
    }

    const now = new Date().toISOString();
    engagement.status = 'REVOKED';
    engagement.revokedAt = now;
    engagement.revokedByUserId = actor.userId;
    engagement.revocationReason = reason.trim();
    engagement.updatedAt = now;
    engagement.authorizedAuditTeam.forEach((m) => {
      m.invitationStatus = 'REVOKED';
      m.revokedAt = now;
    });
    engagement.approvalRecords.push({
      id: `eappr-rev-${Date.now()}`,
      step: 'REVOCATION',
      actorUserId: actor.userId,
      actorName: actor.fullName,
      actorRole: actor.role,
      decision: 'REVOKED',
      justification: reason.trim(),
      timestamp: now,
    });

    this.logAccess(engagement, actor, 'ENGAGEMENT_REVOKED', 'ENGAGEMENT', engagement.id, 'ALLOWED', reason);

    workflowEngine.processEvent(
      {
        eventId: `evt-aud-rev-${Date.now()}`,
        idempotencyKey: `aud-rev:${engagement.id}`,
        eventType: 'AUDITOR_ACCESS_EXPIRED',
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        organizationId: engagement.organizationId,
        sourceModule: 'ASSURANCE',
        sourceEntityType: 'ExternalAuditEngagement',
        sourceEntityId: engagement.id,
        payload: { engagementCode: engagement.engagementCode, reason },
        occurredAt: now,
      },
      actor.tier
    );

    return { ok: true, data: engagement };
  }

  // ---------------------------------------------------------------------------
  // 3. RECORD-LEVEL AUTHORIZED EVIDENCE ACCESS (Consumes Grimsky Assurance)
  // ---------------------------------------------------------------------------
  listEvidencePermissions(actor: ExternalAssuranceActor, engagementId: string): ServiceResult<EvidenceAccessPermission[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }

    const active = this.evidencePermissions.filter(
      (p) => p.engagementId === engagementId && !p.revokedAt
    );
    this.logAccess(engagement, actor, 'READ_AUTHORIZED_EVIDENCE_LIST', 'EVIDENCE', engagementId, 'ALLOWED');
    return { ok: true, data: active };
  }

  grantEvidenceAccess(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: { evidenceId: string; controlId: string; controlCode: string; originalFilename: string }
  ): ServiceResult<EvidenceAccessPermission> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };
    if (actor.tier === 'EXTERNAL_AUDITOR' || (actor.role !== 'OWNER' && actor.role !== 'ADMIN' && !actor.isPlatformAdmin)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Only authorized Client Administrators can grant evidence access to an engagement.' };
    }

    const perm: EvidenceAccessPermission = {
      id: `eap-${Date.now()}`,
      engagementId,
      organizationId: engagement.organizationId,
      evidenceId: input.evidenceId,
      controlId: input.controlId,
      controlCode: input.controlCode,
      originalFilename: input.originalFilename,
      grantedByUserId: actor.userId,
      grantedByName: actor.fullName,
      grantedAt: new Date().toISOString(),
      expiresAt: engagement.expirationDate,
      revokedAt: null,
      downloadWatermarked: true,
    };
    this.evidencePermissions.unshift(perm);
    if (!engagement.authorizedEvidenceIds.includes(input.evidenceId)) {
      engagement.authorizedEvidenceIds.push(input.evidenceId);
    }
    this.logAccess(engagement, actor, 'GRANT_EVIDENCE_PERMISSION', 'EVIDENCE', input.evidenceId, 'ALLOWED');
    return { ok: true, data: perm };
  }

  // ---------------------------------------------------------------------------
  // 4. EVIDENCE REQUESTS & INDEPENDENT CONTROL TESTS
  // ---------------------------------------------------------------------------
  listEvidenceRequests(actor: ExternalAssuranceActor, engagementId: string): ServiceResult<ExternalEvidenceRequest[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }
    return { ok: true, data: this.evidenceRequests.filter((r) => r.engagementId === engagementId) };
  }

  createEvidenceRequest(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: { controlId: string; controlCode: string; title: string; description: string; dueDate: string }
  ): ServiceResult<ExternalEvidenceRequest> {
    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;
    if (!check.member.accessPermissions.canCreateEvidenceRequests) {
      return { ok: false, status: 403, code: 'PERMISSION_DENIED', message: 'Engagement role cannot create evidence requests.' };
    }
    const now = new Date().toISOString();
    const reqRec: ExternalEvidenceRequest = {
      id: `pbc-${Date.now()}`,
      engagementId,
      organizationId: check.engagement.organizationId,
      controlId: input.controlId,
      controlCode: input.controlCode,
      requestCode: `PBC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      title: input.title.trim(),
      description: input.description.trim(),
      requestedByUserId: actor.userId,
      requestedByName: actor.fullName,
      dueDate: input.dueDate,
      status: 'OPEN',
      linkedAssuranceEvidenceIds: [],
      createdAt: now,
      updatedAt: now,
    };
    this.evidenceRequests.unshift(reqRec);
    this.logAccess(check.engagement, actor, 'CREATE_PBC_REQUEST', 'EVIDENCE_REQUEST', reqRec.id, 'ALLOWED');
    return { ok: true, data: reqRec };
  }

  listControlTests(actor: ExternalAssuranceActor, engagementId: string): ServiceResult<IndependentControlTest[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }
    return { ok: true, data: this.controlTests.filter((t) => t.engagementId === engagementId) };
  }

  recordControlTest(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: {
      controlId: string;
      controlCode: string;
      controlTitle: string;
      testProcedure: string;
      sampleSize: number;
      exceptionsObserved: number;
      conclusion: IndependentControlTest['conclusion'];
      notes: string;
    }
  ): ServiceResult<IndependentControlTest> {
    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;
    const test: IndependentControlTest = {
      id: `ict-${Date.now()}`,
      engagementId,
      organizationId: check.engagement.organizationId,
      controlId: input.controlId,
      controlCode: input.controlCode,
      controlTitle: input.controlTitle,
      originClassification: 'EXTERNAL_AUDITOR_FINDING',
      testProcedure: input.testProcedure.trim(),
      sampleSize: input.sampleSize,
      exceptionsObserved: input.exceptionsObserved,
      conclusion: input.conclusion,
      testedByUserId: actor.userId,
      testedByName: actor.fullName,
      testedAt: new Date().toISOString(),
      evidenceIdsReviewed: [],
      notes: input.notes.trim(),
    };
    this.controlTests.unshift(test);
    this.logAccess(check.engagement, actor, 'RECORD_INDEPENDENT_TEST', 'CONTROL_TEST', test.id, 'ALLOWED');
    return { ok: true, data: test };
  }

  // ---------------------------------------------------------------------------
  // 5. INDEPENDENT AUDIT FINDINGS, MANAGEMENT RESPONSES & REMEDIATION VERIFICATION
  // ---------------------------------------------------------------------------
  listFindingsAndResponses(
    actor: ExternalAssuranceActor,
    engagementId: string
  ): ServiceResult<{ findings: IndependentAuditFinding[]; managementResponses: ManagementResponseRecord[] }> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }

    return {
      ok: true,
      data: {
        findings: this.auditFindings.filter((f) => f.engagementId === engagementId),
        managementResponses: this.managementResponses.filter((m) => m.engagementId === engagementId),
      },
    };
  }

  /**
   * STRICT AUDITOR INDEPENDENCE GUARD:
   * Clients and Grimsky Advisors CANNOT author or modify external auditor findings.
   */
  authorIndependentFinding(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: {
      controlId: string;
      controlCode: string;
      obligationRef?: string;
      severity: IndependentAuditFinding['severity'];
      title: string;
      findingText: string;
      recommendation: string;
    }
  ): ServiceResult<IndependentAuditFinding> {
    if (actor.tier !== 'EXTERNAL_AUDITOR') {
      const eng = this.engagements.find((e) => e.id === engagementId);
      if (eng) {
        this.logAccess(eng, actor, 'AUTHOR_EXTERNAL_FINDING', 'AUDIT_FINDING', engagementId, 'DENIED', 'Client/Advisor/Admin cannot author independent external auditor findings');
      }
      return {
        ok: false,
        status: 403,
        code: 'AUDITOR_INDEPENDENCE_VIOLATION',
        message: 'Auditor independence policy prohibits clients, Grimsky advisors, and platform administrators from authoring or modifying independent external audit findings.',
      };
    }

    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;

    const finding: IndependentAuditFinding = {
      id: `eaf-${Date.now()}`,
      findingCode: `EXF-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      engagementId,
      organizationId: check.engagement.organizationId,
      auditFirmId: check.engagement.auditFirmId,
      controlId: input.controlId,
      controlCode: input.controlCode,
      obligationRef: input.obligationRef || null,
      originClassification: 'EXTERNAL_AUDITOR_FINDING',
      severity: input.severity,
      title: input.title.trim(),
      originalFindingText: input.findingText.trim(),
      currentAssessmentNote: input.findingText.trim(),
      recommendation: input.recommendation.trim(),
      status: 'OPEN',
      authoredByUserId: actor.userId,
      authoredByName: actor.fullName,
      authoredAt: new Date().toISOString(),
      revisionHistory: [],
      linkedReadinessObservationId: null,
    };

    this.auditFindings.unshift(finding);
    this.logAccess(check.engagement, actor, 'AUTHOR_EXTERNAL_FINDING', 'AUDIT_FINDING', finding.id, 'ALLOWED');
    return { ok: true, data: finding };
  }

  /**
   * Preserves `originalFindingText` immutably while recording an append-only
   * auditor revision or remediation verification outcome.
   */
  reviseOrVerifyFinding(
    actor: ExternalAssuranceActor,
    findingId: string,
    input: {
      newStatus: IndependentAuditFinding['status'];
      revisionSummary: string;
      currentAssessmentNote?: string;
    }
  ): ServiceResult<IndependentAuditFinding> {
    const finding = this.auditFindings.find((f) => f.id === findingId);
    if (!finding) return { ok: false, status: 404, code: 'FINDING_NOT_FOUND', message: 'External audit finding not found.' };

    if (actor.tier !== 'EXTERNAL_AUDITOR') {
      const eng = this.engagements.find((e) => e.id === finding.engagementId);
      if (eng) {
        this.logAccess(eng, actor, 'MODIFY_EXTERNAL_FINDING', 'AUDIT_FINDING', finding.id, 'DENIED', 'Auditor independence violation');
      }
      return {
        ok: false,
        status: 403,
        code: 'AUDITOR_INDEPENDENCE_VIOLATION',
        message: 'Clients, Grimsky advisors, and administrators cannot directly modify independent external auditor findings. Submit a Management Response instead.',
      };
    }

    const check = this.verifyAuditorEngagementAccess(actor, finding.engagementId);
    if (!check.ok) return check;

    const now = new Date().toISOString();
    finding.revisionHistory.push({
      revisionNumber: finding.revisionHistory.length + 1,
      revisedByUserId: actor.userId,
      revisedByName: actor.fullName,
      revisedAt: now,
      previousStatus: finding.status,
      newStatus: input.newStatus,
      revisionSummary: input.revisionSummary.trim(),
    });
    finding.status = input.newStatus;
    if (input.currentAssessmentNote) {
      finding.currentAssessmentNote = input.currentAssessmentNote.trim();
    }
    if (input.newStatus === 'VERIFIED_RESOLVED' || input.newStatus === 'UNRESOLVED_CARRIED_TO_REPORT') {
      finding.remediationVerifiedByUserId = actor.userId;
      finding.remediationVerifiedAt = now;
      finding.remediationVerificationNote = input.revisionSummary.trim();
    }

    this.logAccess(check.engagement, actor, 'REVISE_OR_VERIFY_FINDING', 'AUDIT_FINDING', finding.id, 'ALLOWED');
    return { ok: true, data: finding };
  }

  /**
   * Allows authorized client organization personnel to submit Management Responses,
   * corrective actions, and supplementary evidence WITHOUT mutating the auditor's
   * original finding text or closing the finding.
   */
  submitManagementResponse(
    actor: ExternalAssuranceActor,
    findingId: string,
    input: {
      responseText: string;
      correctiveActionPlan: string;
      targetRemediationDate: string;
      supplementaryEvidenceIds?: string[];
    }
  ): ServiceResult<ManagementResponseRecord> {
    const finding = this.auditFindings.find((f) => f.id === findingId);
    if (!finding) return { ok: false, status: 404, code: 'FINDING_NOT_FOUND', message: 'External audit finding not found.' };
    const engagement = this.engagements.find((e) => e.id === finding.engagementId)!;

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      return {
        ok: false,
        status: 403,
        code: 'CLIENT_MANAGEMENT_ONLY',
        message: 'Management responses must be authored by authorized client organization personnel.',
      };
    }

    if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Caller is not authorized for this organization.' };
    }

    const response: ManagementResponseRecord = {
      id: `mresp-${Date.now()}`,
      findingId: finding.id,
      engagementId: engagement.id,
      organizationId: engagement.organizationId,
      responseText: input.responseText.trim(),
      correctiveActionPlan: input.correctiveActionPlan.trim(),
      targetRemediationDate: input.targetRemediationDate,
      supplementaryEvidenceIds: input.supplementaryEvidenceIds || [],
      submittedByUserId: actor.userId,
      submittedByName: actor.fullName,
      submittedByRole: actor.role,
      submittedAt: new Date().toISOString(),
    };

    this.managementResponses.unshift(response);
    if (finding.status === 'OPEN') {
      finding.status = 'MANAGEMENT_RESPONSE_SUBMITTED';
    }
    this.logAccess(engagement, actor, 'SUBMIT_MANAGEMENT_RESPONSE', 'MANAGEMENT_RESPONSE', response.id, 'ALLOWED');
    return { ok: true, data: response };
  }

  // ---------------------------------------------------------------------------
  // 6. CONFIDENTIAL AUDIT WORKPAPERS (STRICTLY EXTERNAL AUDITOR ENGAGEMENT TEAM ONLY)
  // ---------------------------------------------------------------------------
  listConfidentialWorkpapers(
    actor: ExternalAssuranceActor,
    engagementId: string
  ): ServiceResult<ConfidentialAuditWorkpaper[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    // STRICT ISOLATION: Clients, Grimsky Advisors, AND Global Admins are DENIED access!
    if (actor.tier !== 'EXTERNAL_AUDITOR') {
      this.logAccess(
        engagement,
        actor,
        'READ_CONFIDENTIAL_WORKPAPERS',
        'WORKPAPER',
        engagementId,
        'DENIED',
        `Confidential audit workpapers are strictly isolated from ${actor.tier}`
      );
      return {
        ok: false,
        status: 403,
        code: 'CONFIDENTIAL_WORKPAPERS_ISOLATED',
        message:
          'Confidential audit workpapers are strictly protected and accessible only to authorized external audit engagement team members. Clients, Grimsky advisors, and platform administrators are denied access.',
      };
    }

    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;
    if (!check.member.accessPermissions.canManageWorkpapers) {
      return { ok: false, status: 403, code: 'WORKPAPER_PERMISSION_DENIED', message: 'Engagement role lacks workpaper access.' };
    }

    const list = this.workpapers.filter(
      (w) => w.engagementId === engagementId && w.auditFirmId === check.engagement.auditFirmId
    );
    this.logAccess(check.engagement, actor, 'READ_CONFIDENTIAL_WORKPAPERS', 'WORKPAPER', engagementId, 'ALLOWED');
    return { ok: true, data: list };
  }

  createConfidentialWorkpaper(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: {
      title: string;
      category: ConfidentialAuditWorkpaper['category'];
      contentSummary: string;
      linkedControlIds?: string[];
    }
  ): ServiceResult<ConfidentialAuditWorkpaper> {
    if (actor.tier !== 'EXTERNAL_AUDITOR') {
      return {
        ok: false,
        status: 403,
        code: 'CONFIDENTIAL_WORKPAPERS_ISOLATED',
        message: 'Only authorized external audit engagement team members can author confidential audit workpapers.',
      };
    }
    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;

    const now = new Date().toISOString();
    const wpId = `wp-${Date.now()}`;
    const wp: ConfidentialAuditWorkpaper = {
      id: wpId,
      workpaperRef: `WP-${check.engagement.frameworkCode}-${Math.floor(100 + Math.random() * 900)}`,
      engagementId,
      organizationId: check.engagement.organizationId,
      auditFirmId: check.engagement.auditFirmId,
      title: input.title.trim(),
      category: input.category,
      confidentiality: 'AUDITOR_FIRM_CONFIDENTIAL',
      visibleToClientOrAdvisor: false,
      contentSummary: input.contentSummary.trim(),
      linkedControlIds: input.linkedControlIds || [],
      storagePath: `org/${check.engagement.organizationId}/audit-workpapers/${engagementId}/${wpId}/workpaper.pdf`,
      authoredByUserId: actor.userId,
      authoredByName: actor.fullName,
      reviewedByUserId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.workpapers.unshift(wp);
    this.logAccess(check.engagement, actor, 'CREATE_CONFIDENTIAL_WORKPAPER', 'WORKPAPER', wp.id, 'ALLOWED');
    return { ok: true, data: wp };
  }

  // ---------------------------------------------------------------------------
  // 7. INDEPENDENT AUDIT REPORTS & ENGAGEMENT ACCESS LOGS
  // ---------------------------------------------------------------------------
  listIndependentReports(actor: ExternalAssuranceActor, engagementId: string): ServiceResult<IndependentAuditReport[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }

    return { ok: true, data: this.independentReports.filter((r) => r.engagementId === engagementId) };
  }

  issueIndependentReport(
    actor: ExternalAssuranceActor,
    engagementId: string,
    input: {
      title: string;
      opinionType: IndependentAuditReport['opinionType'];
      executiveSummary: string;
    }
  ): ServiceResult<IndependentAuditReport> {
    if (actor.tier !== 'EXTERNAL_AUDITOR') {
      return {
        ok: false,
        status: 403,
        code: 'EXTERNAL_CERTIFICATION_AUTHORITY_REQUIRED',
        message: 'Grimsky advisors, clients, and platform administrators cannot issue independent external audit reports or certifications.',
      };
    }
    const check = this.verifyAuditorEngagementAccess(actor, engagementId);
    if (!check.ok) return check;
    if (!check.member.accessPermissions.canIssueIndependentReport) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Only authorized Lead Auditors or Certification Professionals can issue independent reports.' };
    }

    const report: IndependentAuditReport = {
      id: `iar-${Date.now()}`,
      reportCode: `RPT-${check.engagement.frameworkCode}-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 90)}`,
      engagementId,
      organizationId: check.engagement.organizationId,
      auditFirmId: check.engagement.auditFirmId,
      auditFirmName: check.engagement.auditFirmName,
      originClassification: 'INDEPENDENT_CERTIFICATION',
      title: input.title.trim(),
      frameworkCode: check.engagement.frameworkCode,
      frameworkVersion: check.engagement.frameworkVersion,
      opinionType: input.opinionType,
      assessmentPeriod: check.engagement.assessmentPeriod,
      executiveSummary: input.executiveSummary.trim(),
      issuedByUserId: actor.userId,
      issuedByName: actor.fullName,
      issuedAt: new Date().toISOString(),
      isDistinctFromGrimskyReadinessAssessment: true,
      status: input.opinionType === 'DRAFT_IN_PROGRESS' ? 'DRAFT' : 'ISSUED_FINAL',
    };

    this.independentReports.unshift(report);
    this.logAccess(check.engagement, actor, 'ISSUE_INDEPENDENT_REPORT', 'AUDIT_REPORT', report.id, 'ALLOWED');
    return { ok: true, data: report };
  }

  listAccessLogs(actor: ExternalAssuranceActor, engagementId: string): ServiceResult<AuditAccessLogEntry[]> {
    const engagement = this.engagements.find((e) => e.id === engagementId);
    if (!engagement) return { ok: false, status: 404, code: 'ENGAGEMENT_NOT_FOUND', message: 'Engagement not found.' };

    if (actor.tier === 'EXTERNAL_AUDITOR') {
      const check = this.verifyAuditorEngagementAccess(actor, engagementId);
      if (!check.ok) return check;
    } else if (!this.canClientOrAdvisorViewEngagement(actor, engagement)) {
      return { ok: false, status: 403, code: 'FORBIDDEN', message: 'Unauthorized organization.' };
    }

    return { ok: true, data: this.accessLogs.filter((l) => l.engagementId === engagementId).slice(0, 100) };
  }
}

export const externalAssuranceService = new ExternalAssuranceService();
