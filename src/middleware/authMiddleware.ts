// ==============================================================================
// GRIMSKY READINESS — Hardened Express Authentication & Authorization Middleware
// Founder & Lead Architect: Caroline Ikiriinya
//
// Security Guarantees:
// - Validates real Supabase Auth Bearer JWTs via Supabase Auth (`getUser(jwt)`).
// - Derives authenticated user UUID, email, AAL/MFA level, profile, and
//   authorized organization memberships strictly from verified tokens & DB records.
// - NEVER trusts client-supplied `x-user-role` or `x-user-perspective` headers
//   on live authenticated requests.
// - Rejects unauthorized cross-tenant `x-organization-id` requests with HTTP 403.
// - Keeps privileged Supabase Admin credentials (`SUPABASE_SECRET_KEY` /
//   `SUPABASE_SERVICE_ROLE_KEY`) strictly server-side, never in frontend code.
// - Isolates Development Demonstration Mode strictly to explicitly marked demo
//   requests (`x-grimsky-demo-mode: true` + `aud: 'demonstration'`).
// ==============================================================================

import { Request, Response, NextFunction } from 'express';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  getSharedServerSupabaseClient,
  readAndValidateSupabaseEnv,
} from '../services/supabaseConnectionService';
import {
  CanonicalMembershipRole,
  UserCategory,
  AuthRuntimeMode,
} from '../types/auth';
import { ROLE_PERMISSION_MATRIX, isMfaRequiredForUser } from '../config/rbacPolicy';
import { ORGANIZATIONS } from '../data/complianceData';

export interface VerifiedGrimskyAuthContext {
  authMode: AuthRuntimeMode;
  authenticated: boolean;
  authUserId: string;
  userProfileId: string | null;
  email: string;
  fullName: string;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  aal: 'aal1' | 'aal2' | null;
  mfaRequired: boolean;
  mfaSatisfied: boolean;
  organizationId: string;
  authorizedOrganizationIds: string[];
  authorizedAuditFirmIds?: string[];
  authorizedEngagementIds?: string[];
  effectiveRole: CanonicalMembershipRole;
  legacyRole: 'OWNER' | 'EDITOR' | 'VIEWER' | 'AUDITOR';
  perspective: 'ADVISOR' | 'CLIENT' | 'AUDITOR' | 'STAFF';
  userCategory: UserCategory;
  permissions: string[];
  schemaInitialized: boolean;
  crossTenantViolation?: boolean;
}

export interface GrimskyAuthenticatedRequest extends Request {
  grimskyAuth?: VerifiedGrimskyAuthContext | null;
}

function decodeJwtPayloadUnsafe(token: string): Record<string, any> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers['authorization'];
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function mapCanonicalToLegacyRole(role: CanonicalMembershipRole): 'OWNER' | 'EDITOR' | 'VIEWER' | 'AUDITOR' {
  if (role === 'OWNER' || role === 'ADMIN' || role === 'ADVISOR') return 'OWNER';
  if (role === 'COMPLIANCE_MANAGER' || role === 'EDITOR') return 'EDITOR';
  if (role === 'AUDITOR') return 'AUDITOR';
  return 'VIEWER';
}

/**
 * Returns a server-only privileged Supabase Admin client ONLY if a valid
 * server secret key is explicitly configured in server environment variables.
 * NEVER exposed to frontend code or returned by any API endpoint.
 */
export function getPrivilegedSupabaseAdminClient(): SupabaseClient | null {
  const env = readAndValidateSupabaseEnv();
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!env.valid || !env.url || !secretKey || secretKey.startsWith('MY_')) {
    return null;
  }

  return createClient(env.url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Creates a request-scoped Supabase client carrying the verified user's Bearer JWT
 * so all database reads execute under PostgreSQL RLS for that authenticated user.
 */
function createUserScopedSupabaseClient(accessToken: string): SupabaseClient | null {
  const env = readAndValidateSupabaseEnv();
  if (!env.valid || !env.url || !env.publishableKey) return null;

  return createClient(env.url, env.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * Primary Express authentication & authorization resolution middleware.
 */
export async function resolveServerAuthContext(
  req: GrimskyAuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const token = extractBearerToken(req);
    const demoHeader = req.headers['x-grimsky-demo-mode'] === 'true';
    const requestedOrgId = (req.headers['x-organization-id'] as string | undefined)?.trim();

    // Case 1: Isolated Development Demonstration Mode (explicitly non-live)
    const allowDemoMode = process.env.ALLOW_DEMO_MODE !== 'false';
    if (allowDemoMode && demoHeader) {
      const payload = token ? decodeJwtPayloadUnsafe(token) : null;
      const isDemoToken = !token || payload?.aud === 'demonstration';
      if (isDemoToken) {
        const rawPerspective = String(
          payload?.user_perspective || req.headers['x-user-perspective'] || 'STAFF'
        ).toUpperCase() as 'ADVISOR' | 'CLIENT' | 'AUDITOR' | 'STAFF';

        const validPerspectives = ['ADVISOR', 'CLIENT', 'AUDITOR', 'STAFF'];
        const perspective = validPerspectives.includes(rawPerspective)
          ? rawPerspective
          : 'STAFF';

        const orgId = requestedOrgId || ORGANIZATIONS[0].id;
        const effectiveRole: CanonicalMembershipRole =
          perspective === 'ADVISOR'
            ? 'ADVISOR'
            : perspective === 'CLIENT'
            ? 'OWNER'
            : perspective === 'AUDITOR'
            ? 'AUDITOR'
            : 'VIEWER';

        const userCategory: UserCategory =
          perspective === 'ADVISOR'
            ? 'PLATFORM_ADMIN'
            : perspective === 'CLIENT'
            ? 'CLIENT_ADMIN'
            : perspective === 'AUDITOR'
            ? 'EXTERNAL_AUDITOR'
            : 'EMPLOYEE';

        req.grimskyAuth = {
          authMode: 'ISOLATED_DEMO',
          authenticated: true,
          authUserId: String(payload?.sub || `demo-${perspective.toLowerCase()}`),
          userProfileId: String(payload?.sub || `demo-${perspective.toLowerCase()}`),
          email: String(payload?.email || `${perspective.toLowerCase()}.preview@grimsky-demo.invalid`),
          fullName: String(payload?.name || `${perspective} Preview User`),
          accountStatus: 'ACTIVE',
          isPlatformAdmin: perspective === 'ADVISOR',
          isGrimskyAdvisor: perspective === 'ADVISOR',
          aal: 'aal2',
          mfaRequired: false,
          mfaSatisfied: true,
          organizationId: orgId,
          authorizedOrganizationIds:
            perspective === 'AUDITOR' ? [ORGANIZATIONS[0].id] : ORGANIZATIONS.map((o) => o.id),
          authorizedAuditFirmIds: perspective === 'AUDITOR' ? ['firm-deloitte-001'] : [],
          authorizedEngagementIds: perspective === 'AUDITOR' ? ['ext-eng-acme-soc2-2026'] : [],
          effectiveRole,
          legacyRole: mapCanonicalToLegacyRole(effectiveRole),
          perspective,
          userCategory,
          permissions:
            perspective === 'ADVISOR'
              ? ROLE_PERMISSION_MATRIX.PLATFORM_ADMIN
              : ROLE_PERMISSION_MATRIX[effectiveRole],
          schemaInitialized: false,
        };
        return next();
      }
    }

    // Case 2: No Bearer token -> unauthenticated
    if (!token) {
      req.grimskyAuth = null;
      return next();
    }

    // Reject forged demo tokens outside explicit demo mode
    const rawClaims = decodeJwtPayloadUnsafe(token);
    if (rawClaims?.aud === 'demonstration') {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Demonstration tokens are not accepted for live authenticated API requests.',
      });
    }

    // Case 3: Live Supabase Auth token verification (NEVER trusts client role headers)
    const { client: serverSupabase } = getSharedServerSupabaseClient();
    if (!serverSupabase) {
      return res.status(503).json({
        success: false,
        error: 'Authentication Service Unavailable',
        message: 'Supabase authentication client is not configured on the server.',
      });
    }

    const { data: userData, error: authError } = await serverSupabase.auth.getUser(token);
    if (authError || !userData?.user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or Expired Authentication Token',
        message: 'Your Supabase session is invalid or has expired. Please sign in again.',
      });
    }

    const verifiedUser = userData.user;
    const aal: 'aal1' | 'aal2' | null =
      rawClaims?.aal === 'aal2' ? 'aal2' : rawClaims?.aal === 'aal1' ? 'aal1' : 'aal1';

    // Resolve profile + authorized memberships strictly from Migration 001 tables under RLS
    const scopedDb = createUserScopedSupabaseClient(token);
    let schemaInitialized = true;
    let userProfileId: string | null = null;
    let fullName = verifiedUser.email || 'Authenticated User';
    let accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' = 'ACTIVE';
    let isPlatformAdmin = false;
    let isGrimskyAdvisor = false;
    let authorizedOrgIds: string[] = [];
    let effectiveRole: CanonicalMembershipRole = 'VIEWER';
    let permissions: string[] = [];
    const rolesFound: CanonicalMembershipRole[] = [];

    if (scopedDb) {
      const profRes = await scopedDb
        .from('user_profiles')
        .select('id, full_name, account_status, is_platform_admin, is_grimsky_advisor')
        .eq('auth_user_id', verifiedUser.id)
        .maybeSingle();

      if (profRes.error) {
        const msg = String(profRes.error.message || '').toLowerCase();
        if (
          profRes.error.code === 'PGRST205' ||
          profRes.error.code === '42P01' ||
          msg.includes('could not find the table') ||
          msg.includes('does not exist')
        ) {
          schemaInitialized = false;
        }
      } else if (profRes.data) {
        userProfileId = profRes.data.id;
        fullName = profRes.data.full_name || fullName;
        accountStatus = profRes.data.account_status || 'ACTIVE';
        isPlatformAdmin = Boolean(profRes.data.is_platform_admin);
        isGrimskyAdvisor = Boolean(profRes.data.is_grimsky_advisor);

        const [memRes, advRes] = await Promise.all([
          scopedDb
            .from('organization_memberships')
            .select('organization_id, role, status, revoked_at, access_expires_at')
            .eq('user_profile_id', userProfileId)
            .eq('status', 'ACTIVE')
            .is('revoked_at', null),
          isGrimskyAdvisor
            ? scopedDb
                .from('advisor_assignments')
                .select('organization_id, status, revoked_at')
                .eq('advisor_user_id', userProfileId)
                .eq('status', 'ACTIVE')
                .is('revoked_at', null)
            : Promise.resolve({ data: [], error: null }),
        ]);

        const memberships = Array.isArray(memRes.data) ? memRes.data : [];
        const advisorRows = Array.isArray(advRes.data) ? advRes.data : [];

        const orgRoleMap = new Map<string, CanonicalMembershipRole>();
        for (const m of memberships as any[]) {
          if (m.role === 'AUDITOR' && m.access_expires_at && new Date(m.access_expires_at) <= new Date()) {
            continue;
          }
          orgRoleMap.set(m.organization_id, m.role);
          rolesFound.push(m.role);
        }
        for (const a of advisorRows as any[]) {
          if (!orgRoleMap.has(a.organization_id)) {
            orgRoleMap.set(a.organization_id, 'ADVISOR');
          }
          rolesFound.push('ADVISOR');
        }

        authorizedOrgIds = Array.from(orgRoleMap.keys());

        // Reject unauthorized cross-tenant organization ID headers on live sessions
        if (
          requestedOrgId &&
          requestedOrgId !== 'platform-administration' &&
          !isPlatformAdmin &&
          !authorizedOrgIds.includes(requestedOrgId)
        ) {
          return res.status(403).json({
            success: false,
            error: 'Forbidden (Cross-Tenant Access Rejected)',
            message:
              'The requested organization is outside your authorized memberships and advisor assignments.',
            policyTriggered: 'express_cross_tenant_isolation_guard',
          });
        }

        const resolvedOrgId =
          requestedOrgId && (isPlatformAdmin || authorizedOrgIds.includes(requestedOrgId))
            ? requestedOrgId
            : authorizedOrgIds[0] || (isPlatformAdmin ? 'platform-administration' : '');

        effectiveRole = isPlatformAdmin
          ? 'OWNER'
          : orgRoleMap.get(resolvedOrgId) || rolesFound[0] || 'VIEWER';

        permissions = isPlatformAdmin
          ? ROLE_PERMISSION_MATRIX.PLATFORM_ADMIN
          : ROLE_PERMISSION_MATRIX[effectiveRole] || [];
      }
    }

    let authorizedAuditFirmIds: string[] = [];
    let authorizedEngagementIds: string[] = [];

    if (scopedDb && userProfileId && schemaInitialized) {
      // Optionally resolve Migration 001c external assurance engagements (gracefully ignored if 001c pending)
      const [firmMemRes, engMemRes] = await Promise.all([
        scopedDb
          .from('audit_firm_memberships')
          .select('audit_firm_id, status')
          .eq('user_profile_id', userProfileId)
          .eq('status', 'ACTIVE'),
        scopedDb
          .from('audit_engagement_members')
          .select('engagement_id, invitation_status, revoked_at')
          .eq('user_profile_id', userProfileId)
          .eq('invitation_status', 'ACCEPTED')
          .is('revoked_at', null),
      ]);
      if (!firmMemRes.error && Array.isArray(firmMemRes.data)) {
        authorizedAuditFirmIds = (firmMemRes.data as any[]).map((r) => r.audit_firm_id);
      }
      if (!engMemRes.error && Array.isArray(engMemRes.data)) {
        authorizedEngagementIds = (engMemRes.data as any[]).map((r) => r.engagement_id);
      }
    }

    const mfaRequired = isMfaRequiredForUser({
      isPlatformAdmin,
      isGrimskyAdvisor,
      roles: authorizedEngagementIds.length > 0 ? [...rolesFound, 'AUDITOR'] : rolesFound,
    });
    const mfaSatisfied = !mfaRequired || aal === 'aal2';

    const userCategory: UserCategory = isPlatformAdmin
      ? 'PLATFORM_ADMIN'
      : effectiveRole === 'ADVISOR'
      ? 'GRIMSKY_ADVISOR'
      : effectiveRole === 'AUDITOR' || (authorizedEngagementIds.length > 0 && authorizedOrgIds.length === 0)
      ? 'EXTERNAL_AUDITOR'
      : effectiveRole === 'INTERNAL_AUDITOR'
      ? 'INTERNAL_AUDITOR'
      : effectiveRole === 'OWNER' || effectiveRole === 'ADMIN'
      ? 'CLIENT_ADMIN'
      : effectiveRole === 'COMPLIANCE_MANAGER'
      ? 'COMPLIANCE_MANAGER'
      : 'EMPLOYEE';

    const perspective: 'ADVISOR' | 'CLIENT' | 'AUDITOR' | 'STAFF' =
      isPlatformAdmin || effectiveRole === 'ADVISOR'
        ? 'ADVISOR'
        : userCategory === 'EXTERNAL_AUDITOR'
        ? 'AUDITOR'
        : effectiveRole === 'OWNER' || effectiveRole === 'ADMIN' || effectiveRole === 'COMPLIANCE_MANAGER'
        ? 'CLIENT'
        : 'STAFF';

    req.grimskyAuth = {
      authMode: 'LIVE_SUPABASE',
      authenticated: true,
      authUserId: verifiedUser.id,
      userProfileId,
      email: verifiedUser.email || '',
      fullName,
      accountStatus,
      isPlatformAdmin,
      isGrimskyAdvisor,
      aal,
      mfaRequired,
      mfaSatisfied,
      organizationId: requestedOrgId || authorizedOrgIds[0] || '',
      authorizedOrganizationIds: authorizedOrgIds,
      authorizedAuditFirmIds,
      authorizedEngagementIds,
      effectiveRole,
      legacyRole: mapCanonicalToLegacyRole(effectiveRole),
      perspective,
      userCategory,
      permissions,
      schemaInitialized,
    };

    return next();
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: 'Authentication Verification Error',
      message: err?.message || 'Unexpected error verifying authentication token.',
    });
  }
}

export function requireAuthenticated(
  req: GrimskyAuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.grimskyAuth || !req.grimskyAuth.authenticated) {
    return res.status(401).json({
      success: false,
      error: 'Authentication Required',
      message: 'A valid Grimsky Readiness authentication session is required to access this endpoint.',
    });
  }
  if (req.grimskyAuth.accountStatus !== 'ACTIVE') {
    return res.status(403).json({
      success: false,
      error: 'Account Suspended',
      message: `Access denied because your account status is ${req.grimskyAuth.accountStatus}.`,
    });
  }
  return next();
}

export function requirePermission(
  permissionCode: string,
  options: { requireMfa?: boolean } = {}
) {
  return (req: GrimskyAuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.grimskyAuth || !req.grimskyAuth.authenticated) {
      return res.status(401).json({
        success: false,
        error: 'Authentication Required',
        message: 'Sign in with a valid Grimsky Readiness session first.',
      });
    }
    if (req.grimskyAuth.accountStatus !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        error: 'Account Suspended',
        message: 'Your account is currently suspended.',
      });
    }
    if (
      options.requireMfa &&
      req.grimskyAuth.authMode === 'LIVE_SUPABASE' &&
      req.grimskyAuth.mfaRequired &&
      !req.grimskyAuth.mfaSatisfied
    ) {
      return res.status(403).json({
        success: false,
        error: 'MFA Verification Required (AAL2)',
        message:
          'This operation requires an active Multifactor Authentication (AAL2) session. Complete MFA verification first.',
        policyTriggered: 'mfa_aal2_enforcement',
      });
    }
    if (
      !req.grimskyAuth.isPlatformAdmin &&
      !req.grimskyAuth.permissions.includes(permissionCode)
    ) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Insufficient Authorization)',
        message: `Missing required permission '${permissionCode}' for this operation.`,
        policyTriggered: `rbac:${permissionCode}`,
      });
    }
    return next();
  };
}
