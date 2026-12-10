// ==============================================================================
// GRIMSKY READINESS — Hardened Express Authentication & Authorization Middleware
// Founder & Lead Architect: Caroline Ikiriinya
//
// Security Guarantees:
// - Validates real Supabase Auth Bearer JWTs via Supabase Auth (`getUser(jwt)`).
// - Derives authenticated user UUID, email, AAL/MFA level, profile, memberships,
//   and DB-backed permissions strictly from verified tokens & PostgreSQL RLS.
// - Fails CLOSED (HTTP 503) on unexpected database authorization lookup errors.
// - Enforces `access_expires_at` across ALL membership roles (not only AUDITOR).
// - Grants ZERO organization access when a live user has no active profile or
//   membership (never echoes untrusted `x-organization-id` into auth context).
// - Keeps Demo Mode strictly opt-in (`NODE_ENV !== 'production' && ALLOW_DEMO_MODE === 'true'`),
//   rejects demo headers in production, confines demo org IDs to demo fixtures,
//   and blocks demo sessions from obtaining privileged Supabase clients.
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

export const DEMO_FIXTURE_ORG_IDS = new Set<string>(ORGANIZATIONS.map((o) => o.id));

/**
 * Demo mode requires explicit opt-in (`ALLOW_DEMO_MODE=true`) AND a non-production
 * runtime (`NODE_ENV !== 'production'`). Always returns false in production.
 */
export function isDemoModeEnabled(): boolean {
  const nodeEnv = String(process.env.NODE_ENV || '').trim().toLowerCase();
  if (nodeEnv === 'production') {
    return false;
  }
  return String(process.env.ALLOW_DEMO_MODE || '').trim().toLowerCase() === 'true';
}

export function isMissingRelationError(err: any): boolean {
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
  /**
   * Request-scoped Supabase client carrying the verified user's Bearer JWT
   * so database queries execute under PostgreSQL RLS. Strictly `null` in demo mode.
   */
  userSupabaseClient?: SupabaseClient | null;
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
 * Returns a server-only privileged Supabase Admin client ONLY if:
 * 1. The calling context is NOT an isolated demo session, AND
 * 2. A valid server secret key is configured in server environment variables.
 * NEVER exposed to frontend code or returned by any API endpoint.
 */
export function getPrivilegedSupabaseAdminClient(
  authContext?: VerifiedGrimskyAuthContext | null
): SupabaseClient | null {
  if (authContext && authContext.authMode === 'ISOLATED_DEMO') {
    return null;
  }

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
 * so all database reads/writes execute under PostgreSQL RLS for that authenticated user.
 */
export function createUserScopedSupabaseClient(accessToken: string): SupabaseClient | null {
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

export interface ResolveAuthDependencies {
  verifyToken?: (token: string) => Promise<{ user: any | null; error: any | null }>;
  createScopedDb?: (token: string) => SupabaseClient | null;
}

/**
 * Factory allowing deterministic dependency injection in behavioral tests while
 * using live Supabase Auth + user-scoped RLS clients by default in runtime.
 */
export function createResolveServerAuthMiddleware(deps: ResolveAuthDependencies = {}) {
  return async function resolveServerAuthContext(
    req: GrimskyAuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) {
    try {
      const token = extractBearerToken(req);
      const demoHeader = req.headers['x-grimsky-demo-mode'] === 'true';
      const requestedOrgId = (req.headers['x-organization-id'] as string | undefined)?.trim();

      // Always initialize userSupabaseClient to null by default
      req.userSupabaseClient = null;

      // Case 1: Isolated Development Demonstration Mode (strictly opt-in, NEVER in production)
      if (demoHeader) {
        if (!isDemoModeEnabled()) {
          return res.status(401).json({
            success: false,
            code: 'DEMO_MODE_DISABLED',
            error: 'Demonstration Mode Disabled',
            message:
              'Isolated demonstration mode is disabled. In non-production development it requires explicit opt-in (ALLOW_DEMO_MODE=true), and it is permanently disabled in production.',
          });
        }

        const payload = token ? decodeJwtPayloadUnsafe(token) : null;
        const isDemoToken = !token || payload?.aud === 'demonstration';
        if (!isDemoToken) {
          return res.status(401).json({
            success: false,
            code: 'INVALID_DEMO_HEADER_COMBINATION',
            error: 'Invalid Authentication Mode',
            message: 'Live bearer tokens cannot be combined with x-grimsky-demo-mode.',
          });
        }

        if (requestedOrgId && !DEMO_FIXTURE_ORG_IDS.has(requestedOrgId)) {
          return res.status(403).json({
            success: false,
            code: 'DEMO_ORG_OUT_OF_BOUNDS',
            error: 'Forbidden (Demonstration Fixture Boundary)',
            message:
              'Demonstration sessions may only reference isolated demonstration fixture organizations.',
          });
        }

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

        req.userSupabaseClient = null;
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

      // Case 2: No Bearer token -> unauthenticated
      if (!token) {
        req.grimskyAuth = null;
        return next();
      }

      // Reject forged demonstration tokens outside explicit opt-in demo mode
      const rawClaims = decodeJwtPayloadUnsafe(token);
      if (rawClaims?.aud === 'demonstration') {
        return res.status(401).json({
          success: false,
          code: 'DEMO_TOKEN_REJECTED',
          error: 'Unauthorized',
          message: 'Demonstration tokens are not accepted for live authenticated API requests.',
        });
      }

      // Case 3: Live Supabase Auth token verification (NEVER trusts client role headers)
      let verifiedUser: any = null;
      if (deps.verifyToken) {
        const result = await deps.verifyToken(token);
        if (result.error || !result.user) {
          return res.status(401).json({
            success: false,
            error: 'Invalid or Expired Authentication Token',
            message: 'Your Supabase session is invalid or has expired. Please sign in again.',
          });
        }
        verifiedUser = result.user;
      } else {
        const { client: serverSupabase } = getSharedServerSupabaseClient();
        if (!serverSupabase) {
          return res.status(503).json({
            success: false,
            code: 'AUTH_SERVICE_UNAVAILABLE',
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
        verifiedUser = userData.user;
      }

      const aal: 'aal1' | 'aal2' | null =
        rawClaims?.aal === 'aal2' ? 'aal2' : rawClaims?.aal === 'aal1' ? 'aal1' : 'aal1';

      // Resolve profile + authorized memberships + DB permissions strictly under PostgreSQL RLS
      const scopedDb = deps.createScopedDb
        ? deps.createScopedDb(token)
        : createUserScopedSupabaseClient(token);

      if (!scopedDb) {
        return res.status(503).json({
          success: false,
          code: 'DATABASE_CLIENT_UNAVAILABLE',
          error: 'Database Authorization Client Unavailable',
          message: 'Unable to construct user-scoped Supabase client to verify organizational authorization.',
        });
      }

      req.userSupabaseClient = scopedDb;

      let schemaInitialized = true;
      let userProfileId: string | null = null;
      let fullName = verifiedUser.email || 'Authenticated User';
      let accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' = 'ACTIVE';
      let isPlatformAdmin = false;
      let isGrimskyAdvisor = false;
      let authorizedOrgIds: string[] = [];
      let resolvedOrgId = '';
      let effectiveRole: CanonicalMembershipRole = 'VIEWER';
      let permissions: string[] = [];
      const rolesFound: CanonicalMembershipRole[] = [];

      const profRes = await scopedDb
        .from('user_profiles')
        .select('id, full_name, account_status, is_platform_admin, is_grimsky_advisor')
        .eq('auth_user_id', verifiedUser.id)
        .maybeSingle();

      if (profRes.error) {
        if (isMissingRelationError(profRes.error)) {
          schemaInitialized = false;
        } else {
          // FAIL CLOSED: unexpected DB error must NEVER fall through with unverified authorization
          return res.status(503).json({
            success: false,
            code: 'AUTHORIZATION_LOOKUP_FAILED',
            error: 'Authorization Verification Failed',
            message:
              'Unable to verify user profile authorization against Supabase PostgreSQL. Failing closed for security.',
          });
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
            .select(
              'organization_id, role_id, role, status, revoked_at, access_expires_at, organizations ( id, is_active, tenants ( status ), clients ( status ) )'
            )
            .eq('user_profile_id', userProfileId)
            .eq('status', 'ACTIVE')
            .is('revoked_at', null),
          isGrimskyAdvisor
            ? scopedDb
                .from('advisor_assignments')
                .select(
                  'organization_id, status, revoked_at, organizations ( id, is_active, tenants ( status ), clients ( status ) )'
                )
                .eq('advisor_user_id', userProfileId)
                .eq('status', 'ACTIVE')
                .is('revoked_at', null)
            : Promise.resolve({ data: [], error: null }),
        ]);

        // FAIL CLOSED on membership / advisor query errors
        if (memRes.error) {
          if (isMissingRelationError(memRes.error)) {
            schemaInitialized = false;
          } else {
            return res.status(503).json({
              success: false,
              code: 'AUTHORIZATION_LOOKUP_FAILED',
              error: 'Membership Authorization Failed',
              message: 'Unable to verify organization memberships against PostgreSQL.',
            });
          }
        }
        if (advRes.error && !isMissingRelationError(advRes.error)) {
          return res.status(503).json({
            success: false,
            code: 'AUTHORIZATION_LOOKUP_FAILED',
            error: 'Advisor Authorization Failed',
            message: 'Unable to verify advisor assignments against PostgreSQL.',
          });
        }

        const memberships = Array.isArray(memRes.data) ? memRes.data : [];
        const advisorRows = Array.isArray(advRes.data) ? advRes.data : [];
        const now = new Date();

        const orgRoleMap = new Map<string, CanonicalMembershipRole>();
        const orgRoleIdMap = new Map<string, string>();
        const candidateRoleIds = new Set<string>();

        for (const m of memberships as any[]) {
          // Enforce access_expires_at across ALL roles (aligned with SQL Migration 001c)
          if (m.access_expires_at && new Date(m.access_expires_at) <= now) {
            continue;
          }

          // Enforce operational org/tenant/client checks when joined rows are present
          const org = m.organizations;
          if (org) {
            const tenantStatus = org.tenants?.status;
            const clientStatus = org.clients?.status;
            if (tenantStatus === 'ARCHIVED' || clientStatus === 'OFFBOARDED') {
              continue;
            }
            const isSuspended = tenantStatus === 'SUSPENDED' || org.is_active === false;
            if (isSuspended && m.role !== 'OWNER' && m.role !== 'ADMIN') {
              continue;
            }
          }

          orgRoleMap.set(m.organization_id, m.role);
          if (m.role_id) {
            orgRoleIdMap.set(m.organization_id, m.role_id);
            candidateRoleIds.add(m.role_id);
          }
          rolesFound.push(m.role);
        }

        for (const a of advisorRows as any[]) {
          const org = a.organizations;
          if (org) {
            const tenantStatus = org.tenants?.status;
            const clientStatus = org.clients?.status;
            if (
              org.is_active === false ||
              (tenantStatus && tenantStatus !== 'ACTIVE' && tenantStatus !== 'TRIAL') ||
              clientStatus === 'OFFBOARDED'
            ) {
              continue;
            }
          }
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
            code: 'CROSS_TENANT_ACCESS_DENIED',
            error: 'Forbidden (Cross-Tenant Access Rejected)',
            message:
              'The requested organization is outside your authorized memberships and advisor assignments.',
            policyTriggered: 'express_cross_tenant_isolation_guard',
          });
        }

        resolvedOrgId =
          requestedOrgId && (isPlatformAdmin || authorizedOrgIds.includes(requestedOrgId))
            ? requestedOrgId
            : authorizedOrgIds[0] || (isPlatformAdmin ? 'platform-administration' : '');

        if (isPlatformAdmin) {
          effectiveRole = 'OWNER';
          permissions = [...ROLE_PERMISSION_MATRIX.PLATFORM_ADMIN];
        } else if (resolvedOrgId && orgRoleMap.has(resolvedOrgId)) {
          effectiveRole = orgRoleMap.get(resolvedOrgId)!;

          // Load authoritative DB role_permissions for active membership role_id
          const activeRoleId = orgRoleIdMap.get(resolvedOrgId);
          if (activeRoleId) {
            const rolePermsRes = await scopedDb
              .from('role_permissions')
              .select('role_id, permissions ( code )')
              .eq('role_id', activeRoleId);

            if (rolePermsRes.error && !isMissingRelationError(rolePermsRes.error)) {
              return res.status(503).json({
                success: false,
                code: 'AUTHORIZATION_LOOKUP_FAILED',
                error: 'Role Permission Lookup Failed',
                message: 'Unable to load role_permissions from PostgreSQL.',
              });
            }

            const dbPerms = Array.isArray(rolePermsRes.data)
              ? (rolePermsRes.data as any[])
                  .map((rp) => rp.permissions?.code)
                  .filter((c): c is string => typeof c === 'string' && c.length > 0)
              : [];

            permissions =
              dbPerms.length > 0 ? dbPerms : ROLE_PERMISSION_MATRIX[effectiveRole] || [];
          } else {
            // Advisor assignment (no membership role_id row) uses canonical ADVISOR matrix
            permissions = ROLE_PERMISSION_MATRIX[effectiveRole] || [];
          }
        } else {
          // Zero active memberships and not platform admin -> ZERO org permissions
          effectiveRole = 'VIEWER';
          permissions = [];
        }
      } else {
        // Schema initialized, but no linked user_profiles row -> ZERO org access
        if (requestedOrgId) {
          return res.status(403).json({
            success: false,
            code: 'NO_ACTIVE_PROFILE',
            error: 'Forbidden (No Linked User Profile)',
            message: 'No active Grimsky user profile is linked to this Supabase Auth identity.',
          });
        }
      }

      // If schema is uninitialized, never echo untrusted requestedOrgId as authorized
      if (!schemaInitialized) {
        resolvedOrgId = '';
        authorizedOrgIds = [];
        permissions = [];
      }

      let authorizedAuditFirmIds: string[] = [];
      let authorizedEngagementIds: string[] = [];

      if (userProfileId && schemaInitialized) {
        // Resolve Migration 001c external assurance engagements (gracefully skipped only if 001c missing)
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
        if (firmMemRes.error && !isMissingRelationError(firmMemRes.error)) {
          return res.status(503).json({
            success: false,
            code: 'AUTHORIZATION_LOOKUP_FAILED',
            error: 'Audit Firm Authorization Failed',
            message: 'Unable to verify external audit firm memberships.',
          });
        }
        if (engMemRes.error && !isMissingRelationError(engMemRes.error)) {
          return res.status(503).json({
            success: false,
            code: 'AUTHORIZATION_LOOKUP_FAILED',
            error: 'Audit Engagement Authorization Failed',
            message: 'Unable to verify external audit engagement assignments.',
          });
        }
        if (Array.isArray(firmMemRes.data)) {
          authorizedAuditFirmIds = (firmMemRes.data as any[]).map((r) => r.audit_firm_id);
        }
        if (Array.isArray(engMemRes.data)) {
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
        organizationId: resolvedOrgId,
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
  };
}

/**
 * Primary Express authentication & authorization resolution middleware.
 */
export const resolveServerAuthContext = createResolveServerAuthMiddleware();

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
