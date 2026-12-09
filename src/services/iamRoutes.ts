// ==============================================================================
// GRIMSKY READINESS — Server-Side Identity & Access Management (IAM) Routes
// Founder & Lead Architect: Caroline Ikiriinya
//
// Security Guarantees:
// - All administrative mutations enforce verified req.grimskyAuth + RBAC + MFA.
// - Never trusts client role headers or user-editable metadata.
// - Enforces Owner protection, Last-Owner protection, and anti-escalation rules.
// - Keeps privileged Supabase Admin credentials strictly server-side.
// - Never stores passwords, bearer tokens, or credentials in security logs.
// - Honestly reports live DB readiness vs isolated preview state (never pretends
//   uninitialized Migration 001 tables are operational).
// ==============================================================================

import { Router, Response } from 'express';
import { z } from 'zod';
import {
  GrimskyAuthenticatedRequest,
  getPrivilegedSupabaseAdminClient,
  requireAuthenticated,
  requirePermission,
} from '../middleware/authMiddleware';
import {
  AccessRequestRecord,
  AuthSecurityEventRecord,
  CanonicalMembershipRole,
  UserInvitationRecord,
} from '../types/auth';
import { ORGANIZATIONS } from '../data/complianceData';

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
    'EDITOR',
    'VIEWER',
    'AUDITOR',
  ]),
});

const UpdateStatusSchema = z.object({
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
  reason: z.string().trim().min(3).max(500).optional(),
});

interface IamDirectoryUser {
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  jobTitle: string;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  mfaEnrolled: boolean;
  aalLevel: 'aal1' | 'aal2';
  lastActiveAt: string;
}

interface IamMembershipRecord {
  id: string;
  organizationId: string;
  organizationName: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: CanonicalMembershipRole;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'REVOKED';
  scopedEngagementTitle?: string | null;
  accessExpiresAt?: string | null;
}

interface IamAdvisorAssignment {
  id: string;
  advisorUserId: string;
  advisorName: string;
  advisorEmail: string;
  organizationId: string;
  organizationName: string;
  assignmentRole: 'LEAD_ADVISOR' | 'SUPPORTING_ADVISOR' | 'METHODOLOGY_REVIEWER';
  status: 'ACTIVE' | 'PAUSED' | 'REVOKED';
  assignedAt: string;
}

export function createIamRouter(): Router {
  const router = Router();

  // Isolated preview & server runtime IAM state (clearly separated from live DB state)
  const directoryUsers: IamDirectoryUser[] = [
    {
      id: 'prof-preview-001',
      authUserId: 'preview-pending-migration-001',
      email: 'caroline.ikiriinya@grimsky-preview.invalid',
      fullName: 'Caroline Ikiriinya',
      jobTitle: 'Founder & Lead Readiness Architect',
      accountStatus: 'ACTIVE',
      isPlatformAdmin: true,
      isGrimskyAdvisor: true,
      mfaEnrolled: true,
      aalLevel: 'aal2',
      lastActiveAt: new Date().toISOString(),
    },
    {
      id: 'prof-preview-002',
      authUserId: 'preview-pending-migration-002',
      email: 'alex.vance@client-preview.invalid',
      fullName: 'Alex Vance',
      jobTitle: 'VP of Security & Compliance',
      accountStatus: 'ACTIVE',
      isPlatformAdmin: false,
      isGrimskyAdvisor: false,
      mfaEnrolled: true,
      aalLevel: 'aal2',
      lastActiveAt: new Date(Date.now() - 3600000).toISOString(),
    },
    {
      id: 'prof-preview-003',
      authUserId: 'preview-pending-migration-003',
      email: 'priya.nair@client-preview.invalid',
      fullName: 'Priya Nair',
      jobTitle: 'Compliance Manager',
      accountStatus: 'ACTIVE',
      isPlatformAdmin: false,
      isGrimskyAdvisor: false,
      mfaEnrolled: false,
      aalLevel: 'aal1',
      lastActiveAt: new Date(Date.now() - 7200000).toISOString(),
    },
    {
      id: 'prof-preview-004',
      authUserId: 'preview-pending-migration-004',
      email: 'david.sterling@assurance-preview.invalid',
      fullName: 'David Sterling',
      jobTitle: 'External Lead Assessor (CPA)',
      accountStatus: 'ACTIVE',
      isPlatformAdmin: false,
      isGrimskyAdvisor: false,
      mfaEnrolled: true,
      aalLevel: 'aal2',
      lastActiveAt: new Date(Date.now() - 14400000).toISOString(),
    },
  ];

  const memberships: IamMembershipRecord[] = [
    {
      id: 'mem-preview-001',
      organizationId: ORGANIZATIONS[0].id,
      organizationName: ORGANIZATIONS[0].name,
      userId: 'prof-preview-002',
      userName: 'Alex Vance',
      userEmail: 'alex.vance@client-preview.invalid',
      role: 'OWNER',
      status: 'ACTIVE',
    },
    {
      id: 'mem-preview-002',
      organizationId: ORGANIZATIONS[0].id,
      organizationName: ORGANIZATIONS[0].name,
      userId: 'prof-preview-003',
      userName: 'Priya Nair',
      userEmail: 'priya.nair@client-preview.invalid',
      role: 'COMPLIANCE_MANAGER',
      status: 'ACTIVE',
    },
    {
      id: 'mem-preview-003',
      organizationId: ORGANIZATIONS[0].id,
      organizationName: ORGANIZATIONS[0].name,
      userId: 'prof-preview-004',
      userName: 'David Sterling',
      userEmail: 'david.sterling@assurance-preview.invalid',
      role: 'AUDITOR',
      status: 'ACTIVE',
      scopedEngagementTitle: 'FY2026 SOC 2 Type II Readiness Assurance',
      accessExpiresAt: new Date(Date.now() + 21 * 86400000).toISOString(),
    },
  ];

  const advisorAssignments: IamAdvisorAssignment[] = [
    {
      id: 'adv-preview-001',
      advisorUserId: 'prof-preview-001',
      advisorName: 'Caroline Ikiriinya',
      advisorEmail: 'caroline.ikiriinya@grimsky-preview.invalid',
      organizationId: ORGANIZATIONS[0].id,
      organizationName: ORGANIZATIONS[0].name,
      assignmentRole: 'LEAD_ADVISOR',
      status: 'ACTIVE',
      assignedAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    },
  ];

  const invitations: UserInvitationRecord[] = [
    {
      id: 'inv-preview-001',
      targetEmail: 'security.engineer@client-preview.invalid',
      tenantId: ORGANIZATIONS[0].id,
      organizationId: ORGANIZATIONS[0].id,
      organizationName: ORGANIZATIONS[0].name,
      proposedRole: 'EDITOR',
      invitedByUserId: 'prof-preview-002',
      invitedByName: 'Alex Vance',
      status: 'PENDING',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 6 * 86400000).toISOString(),
    },
  ];

  const accessRequests: AccessRequestRecord[] = [];

  const securityEvents: AuthSecurityEventRecord[] = [
    {
      id: 'sec-evt-001',
      eventType: 'ADVISOR_ASSIGNED',
      actorEmail: 'caroline.ikiriinya@grimsky-preview.invalid',
      actorRole: 'PLATFORM_ADMIN',
      targetSummary: `${ORGANIZATIONS[0].name} · Lead Advisor Assignment`,
      organizationId: ORGANIZATIONS[0].id,
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      outcome: 'SUCCESS',
      details: 'Formal platform-approved advisor assignment verified against advisor eligibility policy.',
    },
    {
      id: 'sec-evt-002',
      eventType: 'USER_INVITED',
      actorEmail: 'alex.vance@client-preview.invalid',
      actorRole: 'OWNER',
      targetSummary: 'security.engineer@client-preview.invalid (EDITOR)',
      organizationId: ORGANIZATIONS[0].id,
      timestamp: new Date(Date.now() - 86400000).toISOString(),
      outcome: 'SUCCESS',
      details: 'Invitation issued for organization workspace; membership deferred until authenticated email verification.',
    },
  ];

  const appendSecurityEvent = (evt: Omit<AuthSecurityEventRecord, 'id' | 'timestamp'>) => {
    securityEvents.unshift({
      ...evt,
      id: `sec-evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    });
    if (securityEvents.length > 200) {
      securityEvents.length = 200;
    }
  };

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

    const data = parsed.data;
    const record: AccessRequestRecord = {
      id: `req-${Date.now()}`,
      fullName: data.fullName,
      workEmail: data.workEmail.toLowerCase(),
      organizationName: data.organizationName,
      industry: data.industry,
      jurisdiction: data.jurisdiction,
      targetFrameworks: data.targetFrameworks,
      notes: data.notes,
      status: 'SUBMITTED',
      createdAt: new Date().toISOString(),
    };

    accessRequests.unshift(record);
    appendSecurityEvent({
      eventType: 'ACCESS_REQUEST_SUBMITTED',
      actorEmail: record.workEmail,
      actorRole: 'PROSPECTIVE_CLIENT',
      targetSummary: `${record.organizationName} (${record.jurisdiction})`,
      outcome: 'PENDING',
      details:
        'Prospective client onboarding request submitted for Grimsky Platform Administration review. No workspace or account was automatically provisioned.',
    });

    return res.status(201).json({
      success: true,
      requestId: record.id,
      message:
        'Your access request has been received for Grimsky Platform Administration review. Approved clients receive an email invitation once onboarding is authorized.',
      autoProvisioned: false,
    });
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
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const adminClientAvailable = Boolean(getPrivilegedSupabaseAdminClient());

      // Client Admins see strictly their authorized organization scope
      const scopedMemberships = auth.isPlatformAdmin
        ? memberships
        : memberships.filter((m) => m.organizationId === auth.organizationId);

      const scopedInvitations = auth.isPlatformAdmin
        ? invitations
        : invitations.filter((i) => i.organizationId === auth.organizationId);

      const scopedAdvisors = auth.isPlatformAdmin
        ? advisorAssignments
        : advisorAssignments.filter((a) => a.organizationId === auth.organizationId);

      const scopedEvents = auth.isPlatformAdmin
        ? securityEvents
        : securityEvents.filter((e) => !e.organizationId || e.organizationId === auth.organizationId);

      return res.json({
        success: true,
        authMode: auth.authMode,
        schemaInitialized: auth.schemaInitialized,
        adminInviteServiceConfigured: adminClientAvailable,
        callerIsPlatformAdmin: auth.isPlatformAdmin,
        callerRole: auth.effectiveRole,
        users: auth.isPlatformAdmin
          ? directoryUsers
          : directoryUsers.filter((u) => scopedMemberships.some((m) => m.userId === u.id)),
        memberships: scopedMemberships,
        invitations: scopedInvitations,
        advisorAssignments: scopedAdvisors,
        accessRequests: auth.isPlatformAdmin ? accessRequests : [],
        securityEvents: scopedEvents,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // 4. ISSUE INVITATION (SERVER-SIDE AUTHORIZED INVITATION WORKFLOW)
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

      // Anti-privilege-escalation checks
      if (data.proposedRole === 'ADVISOR' && !auth.isPlatformAdmin) {
        appendSecurityEvent({
          eventType: 'USER_INVITED',
          actorEmail: auth.email,
          actorRole: auth.effectiveRole,
          targetSummary: `${data.targetEmail} (ADVISOR blocked)`,
          organizationId: data.organizationId,
          outcome: 'BLOCKED',
          details: 'Blocked attempt by non-platform-admin to invite a Grimsky Advisor.',
        });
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

      let emailDispatchStatus: 'SENT_VIA_SUPABASE_AUTH' | 'QUEUED_PENDING_ADMIN_KEY' =
        'QUEUED_PENDING_ADMIN_KEY';

      // When running live with server-only SUPABASE_SECRET_KEY configured, trigger Supabase Admin invite
      const supabaseAdmin = getPrivilegedSupabaseAdminClient();
      if (auth.authMode === 'LIVE_SUPABASE' && supabaseAdmin) {
        const appOrigin = (process.env.APP_URL || '').replace(/\/$/, '');
        const redirectTo = appOrigin ? `${appOrigin}/accept-invitation` : undefined;
        const { error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
          data.targetEmail.toLowerCase(),
          {
            redirectTo,
          }
        );
        if (inviteErr && !inviteErr.message.toLowerCase().includes('already been registered')) {
          return res.status(502).json({
            success: false,
            error: 'Supabase Invitation Delivery Failed',
            message: inviteErr.message,
          });
        }
        emailDispatchStatus = 'SENT_VIA_SUPABASE_AUTH';
      }

      const inv: UserInvitationRecord = {
        id: `inv-${Date.now()}`,
        targetEmail: data.targetEmail.toLowerCase(),
        tenantId: data.organizationId,
        organizationId: data.organizationId,
        organizationName: data.organizationName,
        proposedRole: data.proposedRole,
        invitedByUserId: auth.userProfileId || auth.authUserId,
        invitedByName: auth.fullName,
        scopedEngagementId: data.proposedRole === 'AUDITOR' ? data.scopedEngagementId : null,
        scopedEngagementTitle: data.proposedRole === 'AUDITOR' ? data.scopedEngagementTitle : null,
        allowedFrameworks: data.proposedRole === 'AUDITOR' ? data.allowedFrameworks : undefined,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + data.expiresInDays * 86400000).toISOString(),
      };

      invitations.unshift(inv);
      appendSecurityEvent({
        eventType: 'USER_INVITED',
        actorEmail: auth.email,
        actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        targetSummary: `${inv.targetEmail} → ${inv.organizationName} (${inv.proposedRole})`,
        organizationId: inv.organizationId,
        outcome: 'SUCCESS',
        details: `Invitation recorded (${emailDispatchStatus}). Active membership will not be granted until authenticated verification.`,
      });

      return res.status(201).json({
        success: true,
        invitation: inv,
        emailDispatchStatus,
      });
    }
  );

  router.post(
    '/iam/invitations/:id/resend',
    requirePermission('invitation.manage', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const inv = invitations.find((i) => i.id === req.params.id);
      if (!inv) return res.status(404).json({ success: false, error: 'Invitation not found' });
      if (inv.status !== 'PENDING') {
        return res.status(400).json({
          success: false,
          error: `Cannot resend invitation with status ${inv.status}.`,
        });
      }
      inv.expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
      appendSecurityEvent({
        eventType: 'USER_INVITED',
        actorEmail: auth.email,
        actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        targetSummary: `Resent invitation to ${inv.targetEmail}`,
        organizationId: inv.organizationId,
        outcome: 'SUCCESS',
        details: 'Invitation expiration extended by 7 days.',
      });
      return res.json({ success: true, invitation: inv });
    }
  );

  router.post(
    '/iam/invitations/:id/revoke',
    requirePermission('invitation.manage', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const inv = invitations.find((i) => i.id === req.params.id);
      if (!inv) return res.status(404).json({ success: false, error: 'Invitation not found' });
      inv.status = 'REVOKED';
      inv.revokedAt = new Date().toISOString();
      appendSecurityEvent({
        eventType: 'INVITATION_REVOKED',
        actorEmail: auth.email,
        actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        targetSummary: `${inv.targetEmail} (${inv.proposedRole})`,
        organizationId: inv.organizationId,
        outcome: 'SUCCESS',
        details: 'Pending invitation revoked before acceptance.',
      });
      return res.json({ success: true, invitation: inv });
    }
  );

  // ---------------------------------------------------------------------------
  // 5. CHANGE MEMBERSHIP ROLE (OWNER & LAST-OWNER PROTECTION ENFORCED)
  // ---------------------------------------------------------------------------
  router.post(
    '/iam/memberships/:id/role',
    requirePermission('membership.manage', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const parsed = ChangeRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: 'Invalid target role.' });
      }

      const mem = memberships.find((m) => m.id === req.params.id);
      if (!mem) return res.status(404).json({ success: false, error: 'Membership not found.' });

      const newRole = parsed.data.newRole;

      // Owner Protection: non-owner cannot promote to OWNER or modify an existing OWNER
      if (
        (mem.role === 'OWNER' || newRole === 'OWNER') &&
        !auth.isPlatformAdmin &&
        auth.effectiveRole !== 'OWNER'
      ) {
        appendSecurityEvent({
          eventType: 'ROLE_CHANGED',
          actorEmail: auth.email,
          actorRole: auth.effectiveRole,
          targetSummary: `${mem.userEmail}: ${mem.role} → ${newRole}`,
          organizationId: mem.organizationId,
          outcome: 'BLOCKED',
          details: 'Blocked unauthorized attempt to assign or modify an OWNER membership.',
        });
        return res.status(403).json({
          success: false,
          error: 'Forbidden (Owner Protection)',
          message:
            'Only an active Organization Owner or Platform Administrator may assign or modify OWNER memberships.',
        });
      }

      // Last-Owner Protection: prevent leaving an organization with zero active owners
      if (mem.role === 'OWNER' && newRole !== 'OWNER') {
        const otherActiveOwners = memberships.filter(
          (m) =>
            m.organizationId === mem.organizationId &&
            m.id !== mem.id &&
            m.role === 'OWNER' &&
            m.status === 'ACTIVE'
        );
        if (otherActiveOwners.length === 0) {
          return res.status(409).json({
            success: false,
            error: 'Last-Owner Protection',
            message:
              'Cannot demote the last active Organization Owner. Transfer ownership to another active member first.',
          });
        }
      }

      const prevRole = mem.role;
      mem.role = newRole;
      appendSecurityEvent({
        eventType: 'ROLE_CHANGED',
        actorEmail: auth.email,
        actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        targetSummary: `${mem.userEmail}: ${prevRole} → ${newRole}`,
        organizationId: mem.organizationId,
        outcome: 'SUCCESS',
        details: `Organization membership role updated from ${prevRole} to ${newRole}.`,
      });

      return res.json({ success: true, membership: mem });
    }
  );

  // ---------------------------------------------------------------------------
  // 6. SUSPEND / REACTIVATE USER ACCOUNT
  // ---------------------------------------------------------------------------
  router.post(
    '/iam/users/:id/status',
    requirePermission('membership.manage', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const parsed = UpdateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: 'Invalid status payload.' });
      }

      const target = directoryUsers.find((u) => u.id === req.params.id);
      if (!target) return res.status(404).json({ success: false, error: 'User not found.' });

      if (target.isPlatformAdmin && !auth.isPlatformAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden',
          message: 'Client administrators cannot suspend or modify Platform Administrator accounts.',
        });
      }

      if (target.isPlatformAdmin && parsed.data.accountStatus !== 'ACTIVE') {
        const otherAdmins = directoryUsers.filter(
          (u) => u.isPlatformAdmin && u.id !== target.id && u.accountStatus === 'ACTIVE'
        );
        if (otherAdmins.length === 0) {
          return res.status(409).json({
            success: false,
            error: 'Last Platform Administrator Protection',
            message: 'Cannot suspend the last active Grimsky Platform Administrator.',
          });
        }
      }

      const prevStatus = target.accountStatus;
      target.accountStatus = parsed.data.accountStatus;

      appendSecurityEvent({
        eventType: parsed.data.accountStatus === 'ACTIVE' ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_SUSPENDED',
        actorEmail: auth.email,
        actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        targetSummary: `${target.email}: ${prevStatus} → ${target.accountStatus}`,
        outcome: 'SUCCESS',
        details: parsed.data.reason || `Account status changed to ${target.accountStatus}.`,
      });

      return res.json({ success: true, user: target });
    }
  );

  router.get(
    '/iam/security-events',
    requirePermission('membership.manage', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      const events = auth.isPlatformAdmin
        ? securityEvents
        : securityEvents.filter((e) => !e.organizationId || e.organizationId === auth.organizationId);
      return res.json({ success: true, events });
    }
  );

  return router;
}
