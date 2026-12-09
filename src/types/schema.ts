// ==============================================================================
// GRIMSKY READINESS — TypeScript Definitions matching Prisma & Supabase Schema
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

export type MembershipRole = 'OWNER' | 'EDITOR' | 'VIEWER' | 'AUDITOR';

// UI Multi-Role View Switcher Perspectives
export type UserPerspectiveRole = 'ADVISOR' | 'CLIENT' | 'AUDITOR' | 'STAFF';

export interface JwtSession {
  token: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserPerspectiveRole;
    backendRole: MembershipRole;
    avatarUrl?: string;
  };
  tenantId: string;
  claims: {
    sub: string;
    aud: string;
    role: string;
    user_perspective: UserPerspectiveRole;
    org_id: string;
    exp: number;
    iat: number;
    iss: string;
  };
}

export type ControlStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'IMPLEMENTED' | 'EXCLUDED';

export type HealthStatus = 'PASSING' | 'FAILING' | 'WARNING' | 'NOT_MONITORED';

export type EvidenceStatus = 'APPROVED' | 'VERIFIED' | 'UNDER_REVIEW' | 'PENDING_REVIEW' | 'EXPIRED' | 'REJECTED';

export type PolicyStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export type RiskTier = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type RiskStatus = 'IDENTIFIED' | 'MITIGATING' | 'ACCEPTED' | 'RESOLVED';

export type IntegrationProvider =
  | 'GOOGLE_WORKSPACE'
  | 'AWS'
  | 'GITHUB'
  | 'GITLAB'
  | 'OKTA'
  | 'AZURE_AD'
  | 'MDM_FLEET'
  | 'DATADOG';

export type CheckResult = 'PASS' | 'FAIL' | 'WARN' | 'ERROR';

export interface Organization {
  id: string; // UUID
  slug: string;
  name: string;
  legalName?: string;
  customDomain?: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  industry: string;
  companySize: string;
  plan: 'ENTERPRISE_ANNUAL' | 'GROWTH_TIER' | 'CUSTOM_AUDIT_READY';
  billingStatus: 'ACTIVE' | 'PAST_DUE' | 'TRIAL';
  activeFrameworks: string[];
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  mfaEnabled: boolean;
  role: MembershipRole;
}

export interface Framework {
  id: string;
  code: string; // 'SOC2' | 'ISO27001' | 'GDPR' | 'HIPAA' | 'PCIDSS' | 'KDPA' | 'NIST_CSF'
  name: string;
  version: string;
  category: string;
  jurisdiction: string;
  description: string;
  totalControls: number;
}

export interface FrameworkMapping {
  frameworkCode: string;
  clauseSection: string; // e.g. "CC6.1", "A.9.2.1", "Art. 32"
  requirementTitle: string;
  confidence: number;
}

export type ControlCategory =
  | 'GOVERNANCE'
  | 'PEOPLE_HR'
  | 'ACCESS_CONTROL'
  | 'DATA_PROTECTION'
  | 'INCIDENT_RESPONSE'
  | 'VENDOR_RISK'
  | 'OPERATIONS_INFRA'
  | 'RISK_ASSESSMENT'
  | 'CIS_CRITICAL'
  | 'CLOUD_SECURITY'
  | 'AI_SAFETY'
  | 'RESILIENCE_DORA';

export interface Control {
  id: string;
  code: string; // e.g. 'gov1', 'acc2', 'dat3', 'cld1'
  title: string;
  description: string;
  category: ControlCategory;
  suggestedCadence: 'CONTINUOUS' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  testProcedure: string;
  guidance: string;
  mappings: FrameworkMapping[];
  // Organization-scoped state
  status: ControlStatus;
  automatedHealth: HealthStatus;
  ownerName: string;
  lastTestedAt?: string;
  evidenceCount: number;
}

export interface EvidenceItem {
  id: string;
  organizationId: string;
  controlId: string;
  controlCode: string;
  controlTitle: string;
  s3Bucket: string;
  s3Key: string; // format: "{org_id}/controls/{control_id}/{filename}"
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  version: number;
  status: EvidenceStatus;
  validFrom: string;
  validUntil: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TelemetryCheck {
  id: string;
  organizationId: string;
  integrationProvider: IntegrationProvider;
  controlId: string;
  controlCode: string;
  checkName: string;
  description: string;
  cronSchedule: string;
  lastRunAt: string;
  lastStatus: CheckResult;
  durationMs: number;
  payloadSummary: string;
  failureReason?: string;
}

export interface RiskItem {
  id: string;
  title: string;
  category: string;
  likelihoodScore: number; // 1-5
  impactScore: number; // 1-5
  inherentRiskScore: number;
  residualRiskScore: number;
  status: RiskStatus;
  mitigationStrategy: string;
  ownerName: string;
}

export interface AuditShareToken {
  id: string;
  organizationId: string;
  tokenHash: string;
  tokenSecretDisplay: string;
  name: string;
  auditorFirm: string;
  auditorEmail: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  lastAccessedAt?: string;
  accessCount: number;
  isRevoked: boolean;
  allowedFrameworks: string[];
  watermarkDownloads: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: MembershipRole;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  details: string;
}
