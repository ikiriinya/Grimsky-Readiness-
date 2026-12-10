// ==============================================================================
// GRIMSKY READINESS — 10-Step Post-Authentication Authorization Pipeline
// Founder & Lead Architect: Caroline Ikiriinya
//
// Strictly separates authentication (Supabase Auth session) from authorization
// (Migration 001 relational records: user_profiles, organization_memberships,
// advisor_assignments, client_engagements, roles, role_permissions, permissions,
// module_entitlements, tenants, clients, organizations).
//
// NEVER trusts user-editable metadata or frontend role selections as proof of
// authorization, and NEVER fabricates success when Migration 001 is uninitialized.
// ==============================================================================

import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import {
  AuthLifecycleStatus,
  AuthorizedWorkspace,
  CanonicalMembershipRole,
  GrimskyUserProfile,
  LandingDestination,
  MfaSessionState,
  TenantLifecycleStatus,
} from '../types/auth';
import { ProductModuleId } from '../types/gre';
import {
  deriveUserCategory,
  isMfaRequiredForUser,
  resolveRoleLandingDestination,
  ROLE_PERMISSION_MATRIX,
} from '../config/rbacPolicy';

export interface AuthorizationResolutionResult {
  lifecycleStatus: AuthLifecycleStatus;
  schemaInitialized: boolean;
  schemaMessage?: string;
  userProfile: GrimskyUserProfile | null;
  workspaces: AuthorizedWorkspace[];
  mfaState: MfaSessionState;
  recommendedLanding: LandingDestination | null;
  suspensionReason?: string;
}

function isMissingRelationError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '');
  const message = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('could not find the table') ||
    message.includes('does not exist')
  );
}

/**
 * Executes the authoritative 10-step authorization pipeline for a verified
 * Supabase Auth user session.
 */
export async function resolveUserAuthorizationPipeline(
  supabase: SupabaseClient,
  session: Session
): Promise<AuthorizationResolutionResult> {
  const authUser: User = session.user;

  // Step 1: Verify authenticated identity & email verification state
  if (!authUser?.id) {
    return {
      lifecycleStatus: 'UNAUTHENTICATED',
      schemaInitialized: false,
      userProfile: null,
      workspaces: [],
      mfaState: {
        required: false,
        enrolled: false,
        currentLevel: null,
        nextLevel: null,
        verifiedFactorsCount: 0,
      },
      recommendedLanding: null,
    };
  }

  if (!authUser.email_confirmed_at) {
    return {
      lifecycleStatus: 'EMAIL_UNVERIFIED',
      schemaInitialized: true,
      userProfile: null,
      workspaces: [],
      mfaState: {
        required: false,
        enrolled: false,
        currentLevel: null,
        nextLevel: null,
        verifiedFactorsCount: 0,
      },
      recommendedLanding: null,
    };
  }

  // Evaluate live Supabase Auth MFA assurance level (never relies on user_profiles.mfa_enabled alone)
  let currentLevel: 'aal1' | 'aal2' | null = 'aal1';
  let nextLevel: 'aal1' | 'aal2' | null = 'aal1';
  let verifiedFactorsCount = 0;

  try {
    const [aalRes, factorsRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (!aalRes.error && aalRes.data) {
      currentLevel = (aalRes.data.currentLevel as 'aal1' | 'aal2' | null) || 'aal1';
      nextLevel = (aalRes.data.nextLevel as 'aal1' | 'aal2' | null) || currentLevel;
    }
    if (!factorsRes.error && factorsRes.data) {
      const verifiedTotp = (factorsRes.data.totp || []).filter((f) => f.status === 'verified');
      verifiedFactorsCount = verifiedTotp.length;
    }
  } catch {
    // Keep conservative defaults (aal1, 0 verified factors)
  }

  // Step 2: Retrieve linked Grimsky user profile strictly by auth_user_id (Supabase Auth UUID)
  const profileQuery = await supabase
    .from('user_profiles')
    .select(
      'id, auth_user_id, email, full_name, job_title, avatar_url, account_status, is_grimsky_advisor, is_platform_admin, mfa_enabled, last_active_at'
    )
    .eq('auth_user_id', authUser.id)
    .maybeSingle();

  if (profileQuery.error) {
    if (isMissingRelationError(profileQuery.error)) {
      return {
        lifecycleStatus: 'MIGRATION_001_REQUIRED',
        schemaInitialized: false,
        schemaMessage:
          'Supabase Auth succeeded, but Migration 001 (public.user_profiles and organizational identity tables) has not yet been executed in this Supabase database.',
        userProfile: null,
        workspaces: [],
        mfaState: {
          required: false,
          enrolled: verifiedFactorsCount > 0,
          currentLevel,
          nextLevel,
          verifiedFactorsCount,
        },
        recommendedLanding: null,
      };
    }
    throw new Error(`Unable to load authorized user profile: ${profileQuery.error.message}`);
  }

  if (!profileQuery.data) {
    return {
      lifecycleStatus: 'ACCOUNT_SUSPENDED',
      schemaInitialized: true,
      userProfile: null,
      workspaces: [],
      mfaState: {
        required: false,
        enrolled: verifiedFactorsCount > 0,
        currentLevel,
        nextLevel,
        verifiedFactorsCount,
      },
      recommendedLanding: null,
      suspensionReason:
        'No active Grimsky Readiness user profile is linked to this authenticated identity. Contact your organization administrator or Grimsky Platform Administration.',
    };
  }

  const rawProfile = profileQuery.data;
  const userProfile: GrimskyUserProfile = {
    id: rawProfile.id,
    authUserId: rawProfile.auth_user_id,
    email: rawProfile.email,
    fullName: rawProfile.full_name,
    jobTitle: rawProfile.job_title,
    avatarUrl: rawProfile.avatar_url,
    accountStatus: rawProfile.account_status,
    isGrimskyAdvisor: Boolean(rawProfile.is_grimsky_advisor),
    isPlatformAdmin: Boolean(rawProfile.is_platform_admin),
    mfaEnabled: Boolean(rawProfile.mfa_enabled) || verifiedFactorsCount > 0,
    lastActiveAt: rawProfile.last_active_at,
  };

  // Step 6a: Evaluate user account suspension / deactivation immediately
  if (userProfile.accountStatus !== 'ACTIVE') {
    return {
      lifecycleStatus: 'ACCOUNT_SUSPENDED',
      schemaInitialized: true,
      userProfile,
      workspaces: [],
      mfaState: {
        required: false,
        enrolled: verifiedFactorsCount > 0,
        currentLevel,
        nextLevel,
        verifiedFactorsCount,
      },
      recommendedLanding: null,
      suspensionReason: `Your Grimsky account status is currently ${userProfile.accountStatus}. Access has been disabled by an administrator.`,
    };
  }

  // Steps 3, 4, 5: Fetch active memberships, verified advisor assignments, and auditor scopes in parallel
  const [membershipsRes, advisorRes] = await Promise.all([
    supabase
      .from('organization_memberships')
      .select(
        `
        id,
        tenant_id,
        organization_id,
        organizational_unit_id,
        role_id,
        role,
        status,
        scoped_engagement_id,
        allowed_frameworks,
        approved_evidence_only,
        access_expires_at,
        revoked_at,
        organizations (
          id,
          slug,
          name,
          is_active,
          client_id,
          tenant_id,
          clients ( id, legal_name, status ),
          tenants ( id, tenant_key, display_name, status )
        )
      `
      )
      .eq('user_profile_id', userProfile.id)
      .eq('status', 'ACTIVE')
      .is('revoked_at', null),
    userProfile.isGrimskyAdvisor
      ? supabase
          .from('advisor_assignments')
          .select(
            `
            id,
            tenant_id,
            client_id,
            organization_id,
            assignment_role,
            status,
            revoked_at,
            organizations (
              id,
              slug,
              name,
              is_active,
              client_id,
              tenant_id,
              clients ( id, legal_name, status ),
              tenants ( id, tenant_key, display_name, status )
            )
          `
          )
          .eq('advisor_user_id', userProfile.id)
          .eq('status', 'ACTIVE')
          .is('revoked_at', null)
      : Promise.resolve({ data: [], error: null }),
  ]);

  // Fail closed on unexpected database authorization errors (never silently ignore DB failures)
  if (membershipsRes.error) {
    if (isMissingRelationError(membershipsRes.error)) {
      return {
        lifecycleStatus: 'MIGRATION_001_REQUIRED',
        schemaInitialized: false,
        schemaMessage:
          'Migration 001 table public.organization_memberships is missing in this Supabase database.',
        userProfile,
        workspaces: [],
        mfaState: {
          required: false,
          enrolled: verifiedFactorsCount > 0,
          currentLevel,
          nextLevel,
          verifiedFactorsCount,
        },
        recommendedLanding: null,
      };
    }
    throw new Error(`Unable to verify organization memberships: ${membershipsRes.error.message}`);
  }
  if (advisorRes.error && !isMissingRelationError(advisorRes.error)) {
    throw new Error(`Unable to verify advisor assignments: ${advisorRes.error.message}`);
  }

  const memberships = Array.isArray(membershipsRes.data) ? membershipsRes.data : [];
  const advisorAssignments = Array.isArray(advisorRes.data) ? advisorRes.data : [];

  // Collect all candidate organization IDs and role IDs to resolve Steps 8 & 9
  const candidateOrgIds = new Set<string>();
  const candidateRoleIds = new Set<string>();

  memberships.forEach((m: any) => {
    if (m.organization_id) candidateOrgIds.add(m.organization_id);
    if (m.role_id) candidateRoleIds.add(m.role_id);
  });
  advisorAssignments.forEach((a: any) => {
    if (a.organization_id) candidateOrgIds.add(a.organization_id);
  });

  // Step 8 & 9: Retrieve effective permissions from role_permissions + module_entitlements
  const [rolePermsRes, entitlementsRes] = await Promise.all([
    candidateRoleIds.size > 0
      ? supabase
          .from('role_permissions')
          .select('role_id, permissions ( code )')
          .in('role_id', Array.from(candidateRoleIds))
      : Promise.resolve({ data: [], error: null }),
    candidateOrgIds.size > 0
      ? supabase
          .from('module_entitlements')
          .select('organization_id, module_id, is_enabled, status')
          .in('organization_id', Array.from(candidateOrgIds))
          .eq('is_enabled', true)
          .in('status', ['ACTIVE', 'TRIAL'])
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (rolePermsRes.error && !isMissingRelationError(rolePermsRes.error)) {
    throw new Error(`Unable to verify role permissions: ${rolePermsRes.error.message}`);
  }
  if (entitlementsRes.error && !isMissingRelationError(entitlementsRes.error)) {
    throw new Error(`Unable to verify module entitlements: ${entitlementsRes.error.message}`);
  }

  const permsByRoleId = new Map<string, string[]>();
  (rolePermsRes.data || []).forEach((rp: any) => {
    const code = rp.permissions?.code;
    if (!code) return;
    const list = permsByRoleId.get(rp.role_id) || [];
    list.push(code);
    permsByRoleId.set(rp.role_id, list);
  });

  const entitlementsByOrgId = new Map<string, ProductModuleId[]>();
  (entitlementsRes.data || []).forEach((ent: any) => {
    const list = entitlementsByOrgId.get(ent.organization_id) || [];
    list.push(ent.module_id as ProductModuleId);
    entitlementsByOrgId.set(ent.organization_id, list);
  });

  const workspaces: AuthorizedWorkspace[] = [];
  const encounteredRoles: CanonicalMembershipRole[] = [];
  let sawSuspendedOrArchivedTenant = false;

  // Build authorized workspaces from active memberships (internal + engagement-scoped auditors)
  const now = new Date();
  for (const m of memberships as any[]) {
    const org = m.organizations;
    const tenant = org?.tenants;
    const client = org?.clients;
    if (!org || !tenant) continue;

    // Enforce access_expires_at across ALL roles (aligned with SQL Migration 001c)
    if (m.access_expires_at && new Date(m.access_expires_at) <= now) {
      continue;
    }

    const role = m.role as CanonicalMembershipRole;
    const tenantStatus = tenant.status as TenantLifecycleStatus;

    // Step 6b: Enforce tenant/client/org lifecycle rules strictly
    if (tenantStatus === 'ARCHIVED' || client?.status === 'OFFBOARDED') {
      sawSuspendedOrArchivedTenant = true;
      continue;
    }

    const isSuspendedOrInactive = tenantStatus === 'SUSPENDED' || org.is_active === false;
    if (isSuspendedOrInactive) {
      sawSuspendedOrArchivedTenant = true;
      if (role !== 'OWNER' && role !== 'ADMIN') {
        continue;
      }
    }

    // External Auditor validation: must be engagement-scoped, non-expired, approved evidence only
    if (role === 'AUDITOR') {
      if (
        !m.scoped_engagement_id ||
        !m.access_expires_at ||
        new Date(m.access_expires_at) <= now ||
        m.approved_evidence_only !== true
      ) {
        continue;
      }
      encounteredRoles.push('AUDITOR');
      workspaces.push({
        workspaceKey: `auditor:${org.id}:${m.scoped_engagement_id}`,
        accessSource: 'AUDITOR_ENGAGEMENT',
        tenantId: tenant.id,
        tenantKey: tenant.tenant_key,
        tenantName: tenant.display_name,
        tenantStatus,
        clientId: client?.id || org.client_id,
        clientLegalName: client?.legal_name || org.name,
        organizationId: org.id,
        organizationSlug: org.slug,
        organizationName: org.name,
        organizationActive: Boolean(org.is_active),
        effectiveRole: 'AUDITOR',
        userCategory: 'EXTERNAL_AUDITOR',
        readOnlySuspendedException: false,
        permissions: ROLE_PERMISSION_MATRIX.AUDITOR,
        moduleEntitlements: ['ASSURANCE'],
        scopedEngagementId: m.scoped_engagement_id,
        allowedFrameworks: m.allowed_frameworks || [],
        accessExpiresAt: m.access_expires_at,
      });
      continue;
    }

    // Standard internal organizational member
    encounteredRoles.push(role);
    const dbPerms = permsByRoleId.get(m.role_id) || [];
    const effectivePerms =
      dbPerms.length > 0 ? dbPerms : ROLE_PERMISSION_MATRIX[role] || ['organization.read'];
    const entitlements = entitlementsByOrgId.get(org.id) || ['ASSESS'];

    workspaces.push({
      workspaceKey: `member:${org.id}`,
      accessSource: 'MEMBERSHIP',
      tenantId: tenant.id,
      tenantKey: tenant.tenant_key,
      tenantName: tenant.display_name,
      tenantStatus,
      clientId: client?.id || org.client_id,
      clientLegalName: client?.legal_name || org.name,
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      organizationActive: Boolean(org.is_active),
      organizationalUnitId: m.organizational_unit_id,
      effectiveRole: role,
      userCategory: deriveUserCategory({
        isPlatformAdmin: userProfile.isPlatformAdmin,
        isGrimskyAdvisor: userProfile.isGrimskyAdvisor,
        effectiveRole: role,
        accessSource: 'MEMBERSHIP',
      }),
      readOnlySuspendedException: isSuspendedOrInactive,
      permissions: isSuspendedOrInactive
        ? effectivePerms.filter((p) => p.endsWith('.read'))
        : effectivePerms,
      moduleEntitlements: entitlements,
    });
  }

  // Build authorized workspaces from formal verified advisor assignments
  for (const a of advisorAssignments as any[]) {
    const org = a.organizations;
    const tenant = org?.tenants;
    const client = org?.clients;
    if (!org || !tenant) continue;
    if (tenant.status !== 'ACTIVE' && tenant.status !== 'TRIAL') continue;
    if (org.is_active === false || client?.status === 'OFFBOARDED') continue;

    encounteredRoles.push('ADVISOR');
    const entitlements = entitlementsByOrgId.get(org.id) || [
      'ASSESS',
      'RISK',
      'GOVERN',
      'ASSURANCE',
      'TRUST',
    ];

    workspaces.push({
      workspaceKey: `advisor:${org.id}`,
      accessSource: 'ADVISOR_ASSIGNMENT',
      tenantId: tenant.id,
      tenantKey: tenant.tenant_key,
      tenantName: tenant.display_name,
      tenantStatus: tenant.status as TenantLifecycleStatus,
      clientId: client?.id || org.client_id,
      clientLegalName: client?.legal_name || org.name,
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      organizationActive: true,
      effectiveRole: 'ADVISOR',
      userCategory: 'GRIMSKY_ADVISOR',
      readOnlySuspendedException: false,
      permissions: ROLE_PERMISSION_MATRIX.ADVISOR,
      moduleEntitlements: entitlements,
    });
  }

  // Platform Administrator governance workspace (always available to verified platform admins)
  if (userProfile.isPlatformAdmin) {
    workspaces.unshift({
      workspaceKey: 'platform:admin',
      accessSource: 'PLATFORM_ADMIN',
      tenantId: 'platform-administration',
      tenantKey: 'grimsky-platform',
      tenantName: 'Grimsky Platform Administration',
      tenantStatus: 'ACTIVE',
      clientId: 'platform-administration',
      clientLegalName: 'Grimsky Readiness Platform',
      organizationId: 'platform-administration',
      organizationSlug: 'grimsky-platform',
      organizationName: 'Grimsky Platform Administration',
      organizationActive: true,
      effectiveRole: 'OWNER',
      userCategory: 'PLATFORM_ADMIN',
      readOnlySuspendedException: false,
      permissions: ROLE_PERMISSION_MATRIX.PLATFORM_ADMIN,
      moduleEntitlements: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST'],
    });
  }

  // Step 7: Evaluate MFA requirements strictly against real Supabase Auth AAL / factors
  const mfaRequired = isMfaRequiredForUser({
    isPlatformAdmin: userProfile.isPlatformAdmin,
    isGrimskyAdvisor: userProfile.isGrimskyAdvisor,
    roles: encounteredRoles,
  });

  const mfaState: MfaSessionState = {
    required: mfaRequired,
    enrolled: verifiedFactorsCount > 0,
    currentLevel,
    nextLevel,
    verifiedFactorsCount,
  };

  if (mfaRequired) {
    if (verifiedFactorsCount === 0) {
      return {
        lifecycleStatus: 'MFA_SETUP_REQUIRED',
        schemaInitialized: true,
        userProfile,
        workspaces,
        mfaState,
        recommendedLanding: null,
      };
    }
    if (currentLevel !== 'aal2') {
      return {
        lifecycleStatus: 'MFA_VERIFICATION_REQUIRED',
        schemaInitialized: true,
        userProfile,
        workspaces,
        mfaState,
        recommendedLanding: null,
      };
    }
  }

  // If user has zero authorized workspaces after lifecycle checks
  if (workspaces.length === 0) {
    return {
      lifecycleStatus: sawSuspendedOrArchivedTenant
        ? 'TENANT_SUSPENDED_BLOCKED'
        : 'ACCOUNT_SUSPENDED',
      schemaInitialized: true,
      userProfile,
      workspaces: [],
      mfaState,
      recommendedLanding: null,
      suspensionReason: sawSuspendedOrArchivedTenant
        ? 'Your organization workspace is currently suspended or archived. Contact your Organization Owner or Grimsky Platform Administration.'
        : 'Your account is verified, but no active organization membership, advisor assignment, or authorized audit engagement has been granted yet.',
    };
  }

  // Step 10: Determine authorized landing page (or require workspace selector if > 1 workspace)
  const primaryWorkspace = workspaces[0];
  const recommendedLanding = resolveRoleLandingDestination({
    isPlatformAdmin: userProfile.isPlatformAdmin && primaryWorkspace.accessSource === 'PLATFORM_ADMIN',
    userCategory: primaryWorkspace.userCategory,
  });

  return {
    lifecycleStatus:
      workspaces.length > 1 ? 'WORKSPACE_SELECTION_REQUIRED' : 'AUTHENTICATED_READY',
    schemaInitialized: true,
    userProfile,
    workspaces,
    mfaState,
    recommendedLanding,
  };
}
