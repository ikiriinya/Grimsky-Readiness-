// ==============================================================================
// GRIMSKY READINESS — Server-Side Identity & Access Management (IAM) Routes
// Founder & Lead Architect: Caroline Ikiriinya
//
// Security & Persistence Guarantees:
// - All administrative mutations enforce verified req.grimskyAuth + RBAC + MFA.
// - Never trusts client role headers or user-editable metadata.
// - Strictly separates `LIVE_SUPABASE` (SupabaseIamRepository against PostgreSQL)
//   from `ISOLATED_DEMO` (DemoIamRepository in-memory fixtures).
// - NEVER silently falls back to in-memory arrays for `LIVE_SUPABASE` requests;
//   returns HTTP 503 (`DATABASE_NOT_INITIALIZED`) when Migrations 001/001b are
//   not yet applied.
// - Persists invitation records in `public.user_invitations` FIRST before any
//   Supabase Auth Admin API call, tracks delivery status/attempts/errors, and
//   honestly reports `EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED` when a target
//   email is already registered in Supabase Auth.
// - Demo sessions NEVER invoke Supabase Auth Admin APIs.
// ==============================================================================

import { Router, Response } from 'express';
import { z } from 'zod';
import {
  GrimskyAuthenticatedRequest,
  getPrivilegedSupabaseAdminClient,
  isDemoModeEnabled,
  requireAuthenticated,
  requirePermission,
} from '../middleware/authMiddleware';
import { getSharedServerSupabaseClient } from './supabaseConnectionService';
import {
  DemoIamRepository,
  IamRepository,
  InviteEmailDispatcher,
  LivePersistenceUnavailableError,
  SupabaseIamRepository,
  sendLivePersistenceUnavailable,
} from '../repositories/repositoryContracts';

const AccessRequestSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  workEmail: z.string().trim().email('A valid work email address is required').max(255),
  organizationName: z.string().trim().min(2, 'Organization name is required').max(160),
  industry: z.string().trim().min(2).max(100),
  jurisdiction: z.string().trim().min(2).max(100),
  targetFrameworks: z.array(z.string().trim().min(2).max(40)).min(1, 'Select at least one framework').max(12),
  notes: z.string().trim().max(1500).optional().default(''),
});

const CreateInvitationSchema = z.object({
  targetEmail: z.string().trim().email('Valid email required').max(255),
  organizationId: z.string().trim().min(1),
  organizationName: z.string().trim().min(1).max(160),
  proposedRole: z.enum([
    'OWNER',
    'ADMIN',
    'COMPLIANCE_MANAGER',
    'INTERNAL_AUDITOR',
    'EDITOR',
    'VIEWER',
    'ADVISOR',
    'AUDITOR',
  ]),
  scopedEngagementId: z.string().trim().optional().nullable(),
  scopedEngagementTitle: z.string().trim().max(200).optional().nullable(),
  allowedFrameworks: z.array(z.string().trim()).optional(),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

const ChangeRoleSchema = z.object({
  newRole: z.enum([
    'OWNER',
    'ADMIN',
    'COMPLIANCE_MANAGER',
    'INTERNAL_AUDITOR',
    'EDITOR',
    'VIEWER',
    'AUDITOR',
  ]),
});

const UpdateStatusSchema = z.object({
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
  reason: z.string().trim().min(3).max(500).optional(),
});

export interface IamRouterOptions {
  demoRepo?: IamRepository;
  liveRepoFactory?: (req: GrimskyAuthenticatedRequest) => IamRepository | null;
  inviteDispatcherFactory?: (req: GrimskyAuthenticatedRequest) => InviteEmailDispatcher | null;
}

export function createIamRouter(options: IamRouterOptions = {}): Router {
  const router = Router();
  const demoRepo: IamRepository = options.demoRepo || new DemoIamRepository();

  function resolveRepository(req: GrimskyAuthenticatedRequest): IamRepository | null {
    const auth = req.grimskyAuth;
    if (auth?.authMode === 'ISOLATED_DEMO') {
      return demoRepo;
    }
    if (options.liveRepoFactory) {
      return options.liveRepoFactory(req);
    }
    if (!req.userSupabaseClient) {
      return null;
    }
    return new SupabaseIamRepository(req.userSupabaseClient);
  }

  function resolveInviteDispatcher(req: GrimskyAuthenticatedRequest): InviteEmailDispatcher | null {
    const auth = req.grimskyAuth;
    // STRICT ISOLATION: Demo sessions must NEVER receive a live Supabase Auth Admin dispatcher
    if (!auth || auth.authMode === 'ISOLATED_DEMO') {
      return null;
    }
    if (options.inviteDispatcherFactory) {
      return options.inviteDispatcherFactory(req);
    }
    const admin = getPrivilegedSupabaseAdminClient(auth);
    if (!admin) return null;
    return {
      inviteUserByEmail: async (email, opts) => {
        const { error } = await admin.auth.admin.inviteUserByEmail(email, opts);
        return { error: error ? { message: error.message } : null };
      },
    };
  }

  function handleRepoError(res: Response, err: unknown) {
    if (err instanceof LivePersistenceUnavailableError) {
      return sendLivePersistenceUnavailable(res, err);
    }
    const msg = err instanceof Error ? err.message : 'Unexpected IAM repository error.';
    return res.status(500).json({
      success: false,
      error: 'IAM Operation Failed',
      message: msg,
    });
  }

  // ---------------------------------------------------------------------------
  // 1. PUBLIC PROSPECTIVE CLIENT ACCESS REQUEST (NEVER AUTO-GRANTS ACCESS)
  // ---------------------------------------------------------------------------
  router.post('/auth/request-access', async (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = AccessRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid access request details',
        details: parsed.error.flatten(),
      });
    }

    const isDemo = req.grimskyAuth?.authMode === 'ISOLATED_DEMO' && isDemoModeEnabled();
    try {
      let repo: IamRepository;
      if (isDemo) {
        repo = demoRepo;
      } else {
        const { client: serverSupabase } = getSharedServerSupabaseClient();
        if (!serverSupabase) {
          return sendLivePersistenceUnavailable(
            res,
            new LivePersistenceUnavailableError({
              code: 'REPOSITORY_NOT_CONFIGURED',
              domain: 'access_requests',
              message: 'Supabase client is not configured to persist prospective access requests.',
              requiredMigrations: [
                '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
              ],
            })
          );
        }
        repo = new SupabaseIamRepository(serverSupabase);
      }

      const record = await repo.submitAccessRequest(parsed.data);
      return res.status(201).json({
        success: true,
        requestId: record.id,
        persistenceMode: isDemo ? 'ISOLATED_DEMO' : 'LIVE_SUPABASE',
        message:
          'Your access request has been received for Grimsky Platform Administration review. Approved clients receive an email invitation once onboarding is authorized.',
        autoProvisioned: false,
      });
    } catch (err) {
      return handleRepoError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. SERVER-VERIFIED AUTH CONTEXT INSPECTION
  // ---------------------------------------------------------------------------
  router.get('/auth/context', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    return res.json({
      success: true,
      context: {
        authMode: auth.authMode,
        authUserId: auth.authUserId,
        userProfileId: auth.userProfileId,
        email: auth.email,
        fullName: auth.fullName,
        accountStatus: auth.accountStatus,
        isPlatformAdmin: auth.isPlatformAdmin,
        isGrimskyAdvisor: auth.isGrimskyAdvisor,
        aal: auth.aal,
        mfaRequired: auth.mfaRequired,
        mfaSatisfied: auth.mfaSatisfied,
        organizationId: auth.organizationId,
        authorizedOrganizationIds: auth.authorizedOrganizationIds,
        effectiveRole: auth.effectiveRole,
        userCategory: auth.userCategory,
        permissions: auth.permissions,
        schemaInitialized: auth.schemaInitialized,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // 3. IAM WORKSPACE OVERVIEW (PLATFORM ADMIN OR CLIENT ADMIN)
  // ---------------------------------------------------------------------------
  router.get(
    '/iam/overview',
    requirePermission('membership.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'iam_overview',
            message: 'User-scoped Supabase client unavailable for live IAM query.',
            requiredMigrations: [
              '20261209024800_001_organizational_identity.sql',
              '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
            ],
          })
        );
      }

      try {
        const overview = await repo.getOverview(auth);
        const adminClientAvailable = Boolean(getPrivilegedSupabaseAdminClient(auth));
        return res.json({
          success: true,
          authMode: auth.authMode,
          schemaInitialized: auth.schemaInitialized,
          adminInviteServiceConfigured: adminClientAvailable,
          callerIsPlatformAdmin: auth.isPlatformAdmin,
          callerRole: auth.effectiveRole,
          ...overview,
        });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 4. ISSUE INVITATION (PERSIST TO DB FIRST, THEN HONEST DELIVERY TRACKING)
  // ---------------------------------------------------------------------------
  router.post(
    '/iam/invitations',
    requirePermission('invitation.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const parsed = CreateInvitationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          success: false,
          error: 'Invalid invitation parameters',
          details: parsed.error.flatten(),
        });
      }

      const data = parsed.data;
      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'user_invitations',
            message: 'User-scoped Supabase client unavailable for live invitation persistence.',
            requiredMigrations: [
              '20261209024800_001_organizational_identity.sql',
              '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
            ],
          })
        );
      }

      // Anti-privilege-escalation checks
      if (data.proposedRole === 'ADVISOR' && !auth.isPlatformAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden (Platform Administrator Required)',
          message: 'Only Grimsky Platform Administrators can invite and assign Grimsky Advisors.',
        });
      }

      if (data.proposedRole === 'OWNER' && !auth.isPlatformAdmin && auth.effectiveRole !== 'OWNER') {
        return res.status(403).json({
          success: false,
          error: 'Forbidden (Owner Protection)',
          message: 'Only an active Organization Owner or Platform Administrator can invite another Owner.',
        });
      }

      if (data.proposedRole === 'AUDITOR') {
        if (!data.scopedEngagementId || !data.allowedFrameworks || data.allowedFrameworks.length === 0) {
          return res.status(400).json({
            success: false,
            error: 'Auditor Scope Required',
            message:
              'External auditors must be invited with an explicit authorized engagement scope, allowed frameworks, and expiration window.',
          });
        }
      }

      // Cross-tenant check for non-platform admins
      if (
        !auth.isPlatformAdmin &&
        !auth.authorizedOrganizationIds.includes(data.organizationId) &&
        auth.organizationId !== data.organizationId
      ) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden (Cross-Tenant Invitation Blocked)',
          message: 'You cannot issue invitations for an organization outside your authorized scope.',
        });
      }

      try {
        const dispatcher = resolveInviteDispatcher(req);
        const result = await repo.createInvitation(auth, data, dispatcher);
        return res.status(201).json({
          success: true,
          invitation: result.invitation,
          emailDispatchStatus: result.emailDispatchStatus,
          deliveryWarning: result.deliveryWarning,
        });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  router.post(
    '/iam/invitations/:id/resend',
    requirePermission('invitation.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'user_invitations',
            message: 'User-scoped Supabase client unavailable.',
            requiredMigrations: [
              '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
            ],
          })
        );
      }

      try {
        const dispatcher = resolveInviteDispatcher(req);
        const result = await repo.resendInvitation(auth, req.params.id, dispatcher);
        if (!result) {
          return res.status(404).json({ success: false, error: 'Invitation not found' });
        }
        return res.json({
          success: true,
          invitation: result.invitation,
          emailDispatchStatus: result.emailDispatchStatus,
          deliveryWarning: result.deliveryWarning,
        });
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Cannot resend invitation')) {
          return res.status(400).json({ success: false, error: err.message });
        }
        return handleRepoError(res, err);
      }
    }
  );

  router.post(
    '/iam/invitations/:id/revoke',
    requirePermission('invitation.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'user_invitations',
            message: 'User-scoped Supabase client unavailable.',
            requiredMigrations: [
              '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
            ],
          })
        );
      }

      try {
        const inv = await repo.revokeInvitation(auth, req.params.id);
        if (!inv) {
          return res.status(404).json({ success: false, error: 'Invitation not found' });
        }
        return res.json({ success: true, invitation: inv });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 5. CHANGE MEMBERSHIP ROLE (OWNER & LAST-OWNER PROTECTION ENFORCED)
  // ---------------------------------------------------------------------------
  router.post(
    '/iam/memberships/:id/role',
    requirePermission('membership.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const parsed = ChangeRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: 'Invalid target role.' });
      }

      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'organization_memberships',
            message: 'User-scoped Supabase client unavailable.',
            requiredMigrations: ['20261209024800_001_organizational_identity.sql'],
          })
        );
      }

      try {
        const result = await repo.changeMembershipRole(auth, req.params.id, parsed.data.newRole);
        if (!result.ok) {
          return res.status(result.status).json({
            success: false,
            error: result.error,
            message: result.message,
          });
        }
        return res.json({ success: true, membership: result.membership });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 6. SUSPEND / REACTIVATE USER ACCOUNT
  // ---------------------------------------------------------------------------
  router.post(
    '/iam/users/:id/status',
    requirePermission('membership.manage', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const parsed = UpdateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: 'Invalid status payload.' });
      }

      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'user_profiles',
            message: 'User-scoped Supabase client unavailable.',
            requiredMigrations: ['20261209024800_001_organizational_identity.sql'],
          })
        );
      }

      try {
        const result = await repo.updateUserStatus(
          auth,
          req.params.id,
          parsed.data.accountStatus,
          parsed.data.reason
        );
        if (!result.ok) {
          return res.status(result.status).json({
            success: false,
            error: result.error,
            message: result.message,
          });
        }
        return res.json({ success: true, user: result.user });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  router.get(
    '/iam/security-events',
    requirePermission('audit_logs.read', { requireMfa: true }),
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const repo = resolveRepository(req);
      if (!repo) {
        return sendLivePersistenceUnavailable(
          res,
          new LivePersistenceUnavailableError({
            code: 'REPOSITORY_NOT_CONFIGURED',
            domain: 'auth_security_events',
            message: 'User-scoped Supabase client unavailable.',
            requiredMigrations: [
              '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
            ],
          })
        );
      }

      try {
        const events = await repo.listSecurityEvents(auth);
        return res.json({ success: true, events });
      } catch (err) {
        return handleRepoError(res, err);
      }
    }
  );

  return router;
}
