// ==============================================================================
// GRIMSKY READINESS — Enterprise Authentication, Authorization & IAM Types
// Founder & Lead Architect: Caroline Ikiriinya
//
// Strictly separates:
// - Authentication identity (Supabase Auth auth.users UUID & session AAL)
// - Authorization context (Migration 001 user_profiles, memberships, advisors,
//   engagement-scoped auditors, effective permissions, and module entitlements)
// - Isolated Development Demonstration Mode (explicitly non-live)
// ==============================================================================

import { ProductModuleId, PrimaryNavSection } from './gre';

export type AuthRuntimeMode = 'LIVE_SUPABASE' | 'ISOLATED_DEMO';

export type AuthLifecycleStatus =
  | 'INITIALIZING'
  | 'UNAUTHENTICATED'
  | 'EMAIL_UNVERIFIED'
  | 'ACCOUNT_SUSPENDED'
  | 'TENANT_SUSPENDED_BLOCKED'
  | 'MFA_SETUP_REQUIRED'
  | 'MFA_VERIFICATION_REQUIRED'
  | 'WORKSPACE_SELECTION_REQUIRED'
  | 'MIGRATION_001_REQUIRED'
  | 'AUTHENTICATED_READY';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
export type TenantLifecycleStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | 'ARCHIVED';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

export type CanonicalMembershipRole =
  | 'OWNER'
  | 'ADMIN'
  | 'COMPLIANCE_MANAGER'
  | 'INTERNAL_AUDITOR'
  | 'EDITOR'
  | 'VIEWER'
  | 'ADVISOR'
  | 'AUDITOR';

export type UserCategory =
  | 'PLATFORM_ADMIN'
  | 'GRIMSKY_ADVISOR'
  | 'CLIENT_ADMIN'
  | 'COMPLIANCE_MANAGER'
  | 'INTERNAL_AUDITOR'
  | 'EMPLOYEE'
  | 'EXTERNAL_AUDITOR';

export type AuthRoutePath =
  | '/login'
  | '/accept-invitation'
  | '/auth/callback'
  | '/forgot-password'
  | '/reset-password'
  | '/verify-email'
  | '/mfa/setup'
  | '/mfa/verify'
  | '/select-workspace'
  | '/request-access'
  | '/access-denied'
  | '/account-suspended'
  | '/';

export interface GrimskyUserProfile {
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  jobTitle?: string | null;
  avatarUrl?: string | null;
  accountStatus: AccountStatus;
  isGrimskyAdvisor: boolean;
  isPlatformAdmin: boolean;
  mfaEnabled: boolean;
  lastActiveAt?: string | null;
}

export interface AuthorizedWorkspace {
  workspaceKey: string;
  accessSource: 'MEMBERSHIP' | 'ADVISOR_ASSIGNMENT' | 'AUDITOR_ENGAGEMENT' | 'PLATFORM_ADMIN';
  tenantId: string;
  tenantKey: string;
  tenantName: string;
  tenantStatus: TenantLifecycleStatus;
  clientId: string;
  clientLegalName: string;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  organizationActive: boolean;
  organizationalUnitId?: string | null;
  organizationalUnitName?: string | null;
  effectiveRole: CanonicalMembershipRole;
  userCategory: UserCategory;
  readOnlySuspendedException: boolean;
  permissions: string[];
  moduleEntitlements: ProductModuleId[];
  auditFirmId?: string | null;
  auditFirmName?: string | null;
  scopedEngagementId?: string | null;
  scopedEngagementTitle?: string | null;
  allowedFrameworks?: string[];
  accessExpiresAt?: string | null;
}

export interface MfaSessionState {
  required: boolean;
  enrolled: boolean;
  currentLevel: 'aal1' | 'aal2' | null;
  nextLevel: 'aal1' | 'aal2' | null;
  verifiedFactorsCount: number;
}

export interface AuthorizedOrganizationContext {
  authMode: AuthRuntimeMode;
  authUserId: string;
  userProfileId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  accountStatus: AccountStatus;
  activeTenantId: string;
  activeClientId: string;
  activeOrganizationId: string;
  activeOrganizationalUnitId?: string | null;
  effectiveRole: CanonicalMembershipRole;
  userCategory: UserCategory;
  authorizedPermissions: string[];
  moduleEntitlements: ProductModuleId[];
  activeEngagementId?: string | null;
  allowedFrameworks?: string[];
  readOnlyMode: boolean;
}

export interface LandingDestination {
  section: PrimaryNavSection;
  subView: string;
  label: string;
  reason: string;
}

export type InvitationDeliveryStatus =
  | 'PENDING_DISPATCH'
  | 'SENT_VIA_SUPABASE_AUTH'
  | 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED'
  | 'DELIVERY_FAILED'
  | 'QUEUED_PENDING_ADMIN_KEY'
  | 'DEMO_SIMULATED_ONLY';

export interface UserInvitationRecord {
  id: string;
  targetEmail: string;
  tenantId: string;
  organizationId: string;
  organizationName: string;
  proposedRole: CanonicalMembershipRole;
  invitedByUserId: string;
  invitedByName: string;
  scopedEngagementId?: string | null;
  scopedEngagementTitle?: string | null;
  allowedFrameworks?: string[];
  status: InvitationStatus;
  deliveryStatus?: InvitationDeliveryStatus;
  deliveryAttempts?: number;
  lastDispatchedAt?: string | null;
  lastDeliveryError?: string | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
}

export interface AccessRequestRecord {
  id: string;
  fullName: string;
  workEmail: string;
  organizationName: string;
  industry: string;
  jurisdiction: string;
  targetFrameworks: string[];
  notes: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED_FOR_INVITE' | 'DECLINED';
  createdAt: string;
}

export interface AuthSecurityEventRecord {
  id: string;
  eventType:
    | 'USER_INVITED'
    | 'INVITATION_REVOKED'
    | 'ACCOUNT_ACTIVATED'
    | 'MEMBERSHIP_CREATED'
    | 'ROLE_CHANGED'
    | 'ADVISOR_ASSIGNED'
    | 'ACCESS_REVOKED'
    | 'ACCOUNT_SUSPENDED'
    | 'WORKSPACE_SWITCHED'
    | 'MFA_ENROLLED'
    | 'MFA_VERIFIED'
    | 'LOGIN_SUCCEEDED'
    | 'LOGIN_FAILED'
    | 'LOGOUT'
    | 'ACCESS_REQUEST_SUBMITTED';
  actorEmail: string;
  actorRole: string;
  targetSummary: string;
  organizationId?: string | null;
  timestamp: string;
  outcome: 'SUCCESS' | 'BLOCKED' | 'PENDING';
  details: string;
}

export interface AuthIntegrationTestCaseResult {
  id: string;
  category: string;
  name: string;
  status: 'PASSED' | 'FAILED' | 'BLOCKED_DB_UNINITIALIZED' | 'MANUAL_VERIFICATION_REQUIRED';
  evidence: string;
}
