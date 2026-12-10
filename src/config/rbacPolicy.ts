// ==============================================================================
// GRIMSKY READINESS — Canonical Role & Permission Matrix, Route Guards &
// Redirect Allowlist Policy
// Founder & Lead Architect: Caroline Ikiriinya
//
// Aligned 1:1 with Migration 001 (roles, permissions, role_permissions) and
// enforces role-based landing pages, MFA policy, and safe internal redirects.
// ==============================================================================

import {
  AuthRoutePath,
  CanonicalMembershipRole,
  LandingDestination,
  UserCategory,
} from '../types/auth';
import { PrimaryNavSection, ProductModuleId } from '../types/gre';
import {
  AdministrativeBoundaryDefinition,
  AdministrativeTier,
} from '../types/platformArchitecture';

/**
 * Three-Tier Administrative Boundaries (Section 3):
 * Explicitly distinguishes platform/commercial administration from permission
 * to access confidential client documents.
 */
export const ADMINISTRATIVE_BOUNDARIES: readonly AdministrativeBoundaryDefinition[] = [
  {
    tier: 'GRIMSKY_GLOBAL_ADMIN',
    label: 'Level 1 — Grimsky Global Administration',
    responsibilities: [
      'Platform administration, infrastructure & database connection health',
      'Global regulatory intelligence, framework & control libraries, and GRAM methodology administration',
      'Client & tenant provisioning, commercial administration, subscriptions & 5-module entitlements',
      'Platform security, advisor & independent audit firm registration, system configuration & platform activity monitoring',
    ],
    explicitExclusions: [
      'No automatic unrestricted read/download access to confidential client records or evidence without a formal advisor assignment or audited break-glass authorization',
      'No access to confidential external audit firm workpapers',
    ],
    clientDocumentAccessPolicy: 'DENIED_BY_DEFAULT_REQUIRES_ENGAGEMENT_OR_BREAK_GLASS',
    requiresMfaAal2: true,
  },
  {
    tier: 'GRIMSKY_PROFESSIONAL_SERVICES',
    label: 'Level 2 — Grimsky Professional Services & Advisor Management',
    responsibilities: [
      'Grimsky advisor management, assigned client portfolios & consulting engagements',
      'Readiness assessments, assessment validation, remediation planning & quality assurance',
      'Client advisory services, audit preparation support & professional services reporting',
    ],
    explicitExclusions: [
      'Cannot access unassigned client organizations or outside authorized engagement scopes',
      'Cannot modify independent external auditor findings or issue external certifications via advisory permissions',
      'Cannot access confidential external audit workpapers or modify commercial billing contracts',
    ],
    clientDocumentAccessPolicy: 'ASSIGNED_CLIENT_ENGAGEMENTS_ONLY',
    requiresMfaAal2: true,
  },
  {
    tier: 'CLIENT_ORG_ADMIN',
    label: 'Level 3 — Client Organizational Administration',
    responsibilities: [
      'Organizational administration, employee management, internal roles & internal auditor independence',
      'Applicable frameworks & obligations, control implementation, risk management, policy management & evidence submission',
      'Workforce compliance, internal auditing, governance oversight & remediation activities',
      'External audit engagement initiation, scope authorization & management responses to external audit findings',
    ],
    explicitExclusions: [
      'Cannot modify commercial plan, seat/storage quotas, global regulatory knowledge, or GRAM methodology weights',
      'Cannot directly modify independent external auditor findings or view confidential auditor workpapers',
      'Cannot access other tenant organizations or self-assign external auditor privileges',
    ],
    clientDocumentAccessPolicy: 'OWN_ORGANIZATION_ONLY',
    requiresMfaAal2: true,
  },
  {
    tier: 'EXTERNAL_AUDITOR',
    label: 'Independent External Assurance Environment — Grimsky Auditor Portal',
    responsibilities: [
      'Independent audit firm membership, authorized engagement-team collaboration & independent control testing',
      'Scoped read-only review of approved Grimsky Assurance controls & authorized evidence artifacts',
      'Evidence request management, independent audit findings authoring & remediation verification',
      'Confidential audit workpapers & independent assurance reports / attestations',
    ],
    explicitExclusions: [
      'Not classified as client employees, client admins, or Grimsky advisors; zero general access via a generic AUDITOR role',
      'Audit firm membership alone grants ZERO client access; requires active firm membership + explicit time-limited engagement authorization',
      'Cannot access unassigned client organizations, unauthorized evidence, or non-scoped operational modules',
    ],
    clientDocumentAccessPolicy: 'APPROVED_ENGAGEMENT_EVIDENCE_ONLY',
    requiresMfaAal2: true,
  },
] as const;

export function deriveAdministrativeTier(params: {
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  userCategory: UserCategory;
}): AdministrativeTier {
  if (params.isPlatformAdmin || params.userCategory === 'PLATFORM_ADMIN') {
    return 'GRIMSKY_GLOBAL_ADMIN';
  }
  if (params.isGrimskyAdvisor || params.userCategory === 'GRIMSKY_ADVISOR') {
    return 'GRIMSKY_PROFESSIONAL_SERVICES';
  }
  if (params.userCategory === 'EXTERNAL_AUDITOR') {
    return 'EXTERNAL_AUDITOR';
  }
  if (params.userCategory === 'CLIENT_ADMIN') {
    return 'CLIENT_ORG_ADMIN';
  }
  return 'CLIENT_OPERATIONAL';
}

/**
 * Distinguishes Global Administration capability from access to confidential
 * client documents. Global Admins are NOT automatically granted unrestricted
 * access to confidential client documents unless they ALSO hold an active
 * organization membership, formal advisor assignment, or explicitly audited
 * break-glass grant for that organization.
 */
export function evaluateConfidentialClientDocumentAccess(params: {
  tier: AdministrativeTier;
  targetOrganizationId: string;
  hasActiveOrgMembership: boolean;
  hasFormalAdvisorAssignment: boolean;
  hasActiveAuditorEngagementScope: boolean;
  auditedBreakGlassTicketId?: string | null;
}): { allowed: boolean; reason: string } {
  if (params.tier === 'GRIMSKY_GLOBAL_ADMIN') {
    if (params.hasFormalAdvisorAssignment || params.hasActiveOrgMembership) {
      return {
        allowed: true,
        reason: 'Authorized via explicit formal advisor assignment or organizational membership.',
      };
    }
    if (params.auditedBreakGlassTicketId && params.auditedBreakGlassTicketId.trim().length >= 6) {
      return {
        allowed: true,
        reason: `Authorized via audited break-glass ticket (${params.auditedBreakGlassTicketId.trim()}).`,
      };
    }
    return {
      allowed: false,
      reason:
        'Global Administration privilege does not automatically grant access to confidential client documents. A formal advisor assignment or audited break-glass authorization is required.',
    };
  }

  if (params.tier === 'GRIMSKY_PROFESSIONAL_SERVICES') {
    return params.hasFormalAdvisorAssignment
      ? { allowed: true, reason: 'Authorized via active advisor assignment.' }
      : {
          allowed: false,
          reason: 'Advisor does not hold an active assignment to this client organization.',
        };
  }

  if (params.tier === 'EXTERNAL_AUDITOR') {
    return params.hasActiveAuditorEngagementScope
      ? { allowed: true, reason: 'Authorized for verified engagement evidence only.' }
      : {
          allowed: false,
          reason: 'Document falls outside external auditor approved engagement scope or window.',
        };
  }

  return params.hasActiveOrgMembership
    ? { allowed: true, reason: 'Authorized via active organizational membership.' }
    : { allowed: false, reason: 'Caller does not hold active membership in the target organization.' };
}

export const PUBLIC_AUTH_ROUTES: readonly AuthRoutePath[] = [
  '/login',
  '/accept-invitation',
  '/auth/callback',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/request-access',
] as const;

export const GATEWAY_AUTH_ROUTES: readonly AuthRoutePath[] = [
  '/mfa/setup',
  '/mfa/verify',
  '/select-workspace',
  '/access-denied',
  '/account-suspended',
] as const;

export const ALL_APPROVED_AUTH_ROUTES: readonly AuthRoutePath[] = [
  ...PUBLIC_AUTH_ROUTES,
  ...GATEWAY_AUTH_ROUTES,
  '/',
] as const;

/**
 * Strictly validates post-authentication redirect targets to block open redirects.
 * Only same-origin relative paths on the Grimsky allowlist are accepted.
 */
export function sanitizeInternalRedirectPath(rawPath?: string | null): AuthRoutePath {
  if (!rawPath || typeof rawPath !== 'string') return '/';
  const trimmed = rawPath.trim();

  // Block protocol-relative URLs, explicit schemes, backslashes, or whitespace control chars
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.includes('\\') ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return '/';
  }

  const pathnameOnly = trimmed.split('?')[0].split('#')[0] as AuthRoutePath;
  if ((ALL_APPROVED_AUTH_ROUTES as readonly string[]).includes(pathnameOnly)) {
    return pathnameOnly;
  }

  return '/';
}

/**
 * Approved browser origin for Supabase redirect URLs (never trusts arbitrary hosts).
 */
export function getApprovedAuthCallbackUrl(nextPath: AuthRoutePath = '/', type?: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';
  const safeNext = sanitizeInternalRedirectPath(nextPath);
  const params = new URLSearchParams();
  if (type) params.set('type', type);
  if (safeNext !== '/') params.set('next', safeNext);
  const query = params.toString();
  return `${origin}/auth/callback${query ? `?${query}` : ''}`;
}

/**
 * Canonical permissions aligned 1:1 with Migrations 001, 001b, and 001c
 * (`public.permissions` & `public.role_permissions`).
 * Application-layer UI routing tokens (`platform.*`, `advisor.console.access`,
 * `auditor.portal.access`, `auditor.engagement.read`) are kept strictly for
 * navigation/shell gating while all operational permissions match SQL RLS 1:1.
 */
export const ROLE_PERMISSION_MATRIX: Record<CanonicalMembershipRole | 'PLATFORM_ADMIN', string[]> = {
  PLATFORM_ADMIN: [
    'platform.admin',
    'platform.iam.manage',
    'platform.infrastructure.manage',
    'platform.commercial.manage',
    'audit_firm.register',
    'client.read',
    'client.update_profile',
    'organization.read',
    'organization.update',
    'org_unit.read',
    'org_unit.manage',
    'org_unit.delete',
    'membership.read',
    'membership.manage',
    'advisor.read',
    'advisor.assign',
    'engagement.read',
    'engagement.manage',
    'engagement.delete',
    'entitlement.read',
    'entitlement.manage',
    'invitation.manage',
    'audit_logs.read',
  ],
  ADVISOR: [
    'advisor.console.access',
    'client.read',
    'organization.read',
    'org_unit.read',
    'membership.read',
    'advisor.read',
    'engagement.read',
    'engagement.manage',
    'entitlement.read',
    'controls.read',
    'assessments.read',
    'assessments.create',
    'assessments.write',
    'assessments.validate',
    'evidence.read',
    'evidence.verify',
    'approvals.read',
    'approvals.decide',
    'risks.read',
    'policies.read',
    'workforce.read',
    'trust.read',
    'workflows.read',
    'workflows.manage',
    'audit_logs.read',
  ],
  OWNER: [
    'client.read',
    'client.update_profile',
    'organization.read',
    'organization.update',
    'org_unit.read',
    'org_unit.manage',
    'org_unit.delete',
    'membership.read',
    'membership.manage',
    'invitation.manage',
    'advisor.read',
    'engagement.read',
    'engagement.manage',
    'engagement.delete',
    'entitlement.read',
    'controls.read',
    'controls.create',
    'controls.write',
    'controls.delete',
    'assessments.read',
    'assessments.create',
    'assessments.write',
    'assessments.publish',
    'evidence.read',
    'evidence.upload',
    'evidence.write',
    'evidence.verify',
    'evidence.delete',
    'approvals.read',
    'approvals.submit',
    'approvals.decide',
    'risks.read',
    'risks.write',
    'risks.accept',
    'risks.delete',
    'policies.read',
    'policies.write',
    'policies.approve',
    'workforce.read',
    'workforce.manage',
    'trust.read',
    'trust.write',
    'trust.publish',
    'workflows.read',
    'workflows.manage',
    'external_audit.initiate',
    'external_audit.respond',
    'audit_logs.read',
  ],
  ADMIN: [
    'client.read',
    'organization.read',
    'organization.update',
    'org_unit.read',
    'org_unit.manage',
    'org_unit.delete',
    'membership.read',
    'membership.manage',
    'invitation.manage',
    'advisor.read',
    'engagement.read',
    'engagement.manage',
    'entitlement.read',
    'controls.read',
    'controls.create',
    'controls.write',
    'controls.delete',
    'assessments.read',
    'assessments.create',
    'assessments.write',
    'assessments.publish',
    'evidence.read',
    'evidence.upload',
    'evidence.write',
    'evidence.verify',
    'evidence.delete',
    'approvals.read',
    'approvals.submit',
    'approvals.decide',
    'risks.read',
    'risks.write',
    'risks.accept',
    'policies.read',
    'policies.write',
    'policies.approve',
    'workforce.read',
    'workforce.manage',
    'trust.read',
    'trust.write',
    'trust.publish',
    'workflows.read',
    'workflows.manage',
    'external_audit.initiate',
    'external_audit.respond',
    'audit_logs.read',
  ],
  COMPLIANCE_MANAGER: [
    'client.read',
    'organization.read',
    'org_unit.read',
    'org_unit.manage',
    'membership.read',
    'advisor.read',
    'engagement.read',
    'entitlement.read',
    'controls.read',
    'controls.create',
    'controls.write',
    'assessments.read',
    'assessments.create',
    'assessments.write',
    'evidence.read',
    'evidence.upload',
    'evidence.write',
    'evidence.verify',
    'approvals.read',
    'approvals.submit',
    'approvals.decide',
    'risks.read',
    'risks.write',
    'policies.read',
    'policies.write',
    'workforce.read',
    'workforce.manage',
    'trust.read',
    'trust.write',
    'workflows.read',
    'workflows.manage',
    'external_audit.initiate',
    'external_audit.respond',
    'audit_logs.read',
  ],
  // Internal Auditors hold strictly read-only operational visibility plus independent
  // internal testing and internal audit findings — ZERO control/evidence/policy mutation rights.
  INTERNAL_AUDITOR: [
    'organization.read',
    'org_unit.read',
    'engagement.read',
    'entitlement.read',
    'controls.read',
    'assessments.read',
    'evidence.read',
    'approvals.read',
    'risks.read',
    'policies.read',
    'workforce.read',
    'trust.read',
    'workflows.read',
    'audit_logs.read',
    'internal_audit.test',
    'internal_audit.findings',
  ],
  EDITOR: [
    'organization.read',
    'org_unit.read',
    'membership.read',
    'engagement.read',
    'entitlement.read',
    'controls.read',
    'controls.create',
    'controls.write',
    'assessments.read',
    'assessments.write',
    'evidence.read',
    'evidence.upload',
    'approvals.read',
    'approvals.submit',
    'risks.read',
    'risks.write',
    'policies.read',
    'policies.write',
    'workforce.read',
    'trust.read',
    'workflows.read',
    'workflows.manage',
  ],
  VIEWER: [
    'organization.read',
    'org_unit.read',
    'membership.read',
    'engagement.read',
    'entitlement.read',
    'controls.read',
    'assessments.read',
    'evidence.read',
    'approvals.read',
    'risks.read',
    'policies.read',
    'workforce.read',
    'trust.read',
    'workflows.read',
  ],
  // External auditors receive ZERO broad operational permissions in public.role_permissions;
  // access is strictly gated by verified audit firm membership + explicit active engagement scope.
  AUDITOR: ['auditor.portal.access', 'auditor.engagement.read'],
};

/**
 * Categories initially required to enforce MFA (TOTP / AAL2).
 */
export const MFA_REQUIRED_CATEGORIES: readonly UserCategory[] = [
  'PLATFORM_ADMIN',
  'GRIMSKY_ADVISOR',
  'CLIENT_ADMIN',
  'EXTERNAL_AUDITOR',
] as const;

export function isMfaRequiredForUser(params: {
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  roles: CanonicalMembershipRole[];
}): boolean {
  if (params.isPlatformAdmin || params.isGrimskyAdvisor) return true;
  return params.roles.some((r) => r === 'OWNER' || r === 'ADMIN' || r === 'AUDITOR');
}

export function deriveUserCategory(params: {
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  effectiveRole: CanonicalMembershipRole;
  accessSource?: 'MEMBERSHIP' | 'ADVISOR_ASSIGNMENT' | 'AUDITOR_ENGAGEMENT' | 'PLATFORM_ADMIN';
}): UserCategory {
  if (params.isPlatformAdmin && params.accessSource === 'PLATFORM_ADMIN') {
    return 'PLATFORM_ADMIN';
  }
  if (params.accessSource === 'ADVISOR_ASSIGNMENT' || params.effectiveRole === 'ADVISOR') {
    return 'GRIMSKY_ADVISOR';
  }
  if (params.accessSource === 'AUDITOR_ENGAGEMENT' || params.effectiveRole === 'AUDITOR') {
    return 'EXTERNAL_AUDITOR';
  }
  if (params.effectiveRole === 'OWNER' || params.effectiveRole === 'ADMIN') {
    return 'CLIENT_ADMIN';
  }
  if (params.effectiveRole === 'COMPLIANCE_MANAGER') {
    return 'COMPLIANCE_MANAGER';
  }
  if (params.effectiveRole === 'INTERNAL_AUDITOR') {
    return 'INTERNAL_AUDITOR';
  }
  return 'EMPLOYEE';
}

/**
 * Resolves the authoritative role-based landing page strictly from trusted
 * authorization records (never from user-editable metadata).
 */
export function resolveRoleLandingDestination(params: {
  isPlatformAdmin: boolean;
  userCategory: UserCategory;
}): LandingDestination {
  if (params.isPlatformAdmin || params.userCategory === 'PLATFORM_ADMIN') {
    return {
      section: 'SETTINGS',
      subView: 'iam',
      label: 'Platform Administration & IAM',
      reason: 'Authorized Grimsky Platform Administrator',
    };
  }
  switch (params.userCategory) {
    case 'GRIMSKY_ADVISOR':
      return {
        section: 'ADVISOR_CONSOLE',
        subView: 'portfolio',
        label: 'Advisor Console',
        reason: 'Verified Grimsky Advisor with formal client assignments',
      };
    case 'CLIENT_ADMIN':
      return {
        section: 'OVERVIEW',
        subView: 'overview',
        label: 'Client Executive Dashboard',
        reason: 'Authorized Client Owner / Workspace Administrator',
      };
    case 'COMPLIANCE_MANAGER':
      return {
        section: 'ASSESS',
        subView: 'workspace',
        label: 'Organizational Compliance Workspace',
        reason: 'Authorized Compliance Manager',
      };
    case 'INTERNAL_AUDITOR':
      return {
        section: 'ASSURANCE',
        subView: 'testing',
        label: 'Internal Assurance & Control Testing',
        reason: 'Independent Internal Organizational Auditor',
      };
    case 'EXTERNAL_AUDITOR':
      return {
        section: 'AUDITOR_PORTAL',
        subView: 'engagement-overview',
        label: 'Grimsky Auditor Portal',
        reason: 'Independent engagement-scoped External Auditor',
      };
    case 'EMPLOYEE':
    default:
      return {
        section: 'ACTION_CENTER',
        subView: 'overview',
        label: 'Assigned Responsibilities & Tasks',
        reason: 'Organizational Team Member',
      };
  }
}

export interface RouteAuthorizationRule {
  requiredPermissions?: string[];
  requireAnyPermission?: string[];
  requiredModule?: ProductModuleId;
  allowExternalAuditor?: boolean;
  platformAdminOnly?: boolean;
  allowedSubViewsForAuditor?: string[];
}

export const SECTION_AUTHORIZATION_RULES: Record<PrimaryNavSection, RouteAuthorizationRule> = {
  OVERVIEW: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    allowExternalAuditor: false,
  },
  ASSESS: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    requiredModule: 'ASSESS',
    allowExternalAuditor: false,
  },
  RISK: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    requiredModule: 'RISK',
    allowExternalAuditor: false,
  },
  GOVERN: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    requiredModule: 'GOVERN',
    allowExternalAuditor: false,
  },
  ASSURANCE: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    requiredModule: 'ASSURANCE',
    allowExternalAuditor: false,
  },
  TRUST: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    requiredModule: 'TRUST',
    allowExternalAuditor: false,
  },
  ACTION_CENTER: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    allowExternalAuditor: false,
  },
  REPORTS: {
    requireAnyPermission: ['organization.read', 'platform.admin'],
    allowExternalAuditor: false,
  },
  ADVISOR_CONSOLE: {
    requireAnyPermission: ['advisor.console.access', 'platform.admin'],
    allowExternalAuditor: false,
  },
  AUDITOR_PORTAL: {
    requireAnyPermission: ['auditor.portal.access', 'auditor.engagement.read', 'external_audit.initiate', 'platform.admin'],
    allowExternalAuditor: true,
  },
  SETTINGS: {
    requireAnyPermission: ['organization.read', 'membership.manage', 'platform.admin'],
    allowExternalAuditor: false,
  },
};

export const SETTINGS_SUBVIEW_RULES: Record<string, RouteAuthorizationRule> = {
  iam: {
    requireAnyPermission: ['platform.iam.manage', 'membership.manage', 'platform.admin'],
  },
  'backend-infrastructure': {
    requireAnyPermission: ['platform.infrastructure.manage', 'platform.admin', 'organization.update'],
  },
  'backend-connection': {
    requireAnyPermission: ['platform.infrastructure.manage', 'platform.admin', 'organization.update'],
  },
  'architecture-governance': {
    requireAnyPermission: ['platform.infrastructure.manage', 'platform.admin', 'organization.update'],
  },
  'how-calculated': {
    requireAnyPermission: ['organization.read', 'platform.admin'],
  },
  billing: {
    requireAnyPermission: ['platform.commercial.manage', 'entitlement.read', 'platform.admin'],
  },
  'schema-studio': {
    requireAnyPermission: ['platform.infrastructure.manage', 'platform.admin', 'organization.update'],
  },
  'api-lab': {
    requireAnyPermission: ['platform.infrastructure.manage', 'platform.admin', 'organization.update'],
  },
};

export function evaluateRouteAuthorization(params: {
  section: PrimaryNavSection;
  subView: string;
  isPlatformAdmin: boolean;
  userCategory: UserCategory;
  permissions: string[];
  moduleEntitlements: ProductModuleId[];
}): { allowed: boolean; reason?: string; requiredPermission?: string } {
  if (params.isPlatformAdmin) {
    return { allowed: true };
  }

  const rule = SECTION_AUTHORIZATION_RULES[params.section];
  if (!rule) return { allowed: false, reason: 'Unrecognized route section.' };

  // Strict External Auditor boundary: never allow broad operational modules
  if (params.userCategory === 'EXTERNAL_AUDITOR') {
    if (!rule.allowExternalAuditor) {
      return {
        allowed: false,
        reason:
          'External auditor sessions are strictly confined to the authorized Auditor Portal and approved engagement evidence.',
        requiredPermission: 'organization.read',
      };
    }
    if (
      rule.allowedSubViewsForAuditor &&
      !rule.allowedSubViewsForAuditor.includes(params.subView)
    ) {
      return {
        allowed: false,
        reason:
          'This Assurance sub-view is outside the approved engagement scope for external auditors.',
        requiredPermission: 'organization.read',
      };
    }
    return { allowed: true };
  }

  // Module entitlement check
  if (
    rule.requiredModule &&
    params.moduleEntitlements.length > 0 &&
    !params.moduleEntitlements.includes(rule.requiredModule)
  ) {
    return {
      allowed: false,
      reason: `Your active organization does not hold an active module entitlement for Grimsky ${rule.requiredModule}.`,
      requiredPermission: `entitlement:${rule.requiredModule}`,
    };
  }

  // Section permission check
  if (rule.requireAnyPermission && rule.requireAnyPermission.length > 0) {
    const hasOne = rule.requireAnyPermission.some((perm) => params.permissions.includes(perm));
    if (!hasOne) {
      return {
        allowed: false,
        reason: `Your assigned role does not include the required authorization (${rule.requireAnyPermission.join(' or ')}).`,
        requiredPermission: rule.requireAnyPermission[0],
      };
    }
  }

  // Settings sub-view authorization check
  if (params.section === 'SETTINGS') {
    const subRule = SETTINGS_SUBVIEW_RULES[params.subView];
    if (subRule?.requireAnyPermission) {
      const hasSub = subRule.requireAnyPermission.some((perm) => params.permissions.includes(perm));
      if (!hasSub) {
        return {
          allowed: false,
          reason:
            'This administrative configuration area requires Platform Administrator or authorized Client Administrator permissions.',
          requiredPermission: subRule.requireAnyPermission[0],
        };
      }
    }
  }

  return { allowed: true };
}
