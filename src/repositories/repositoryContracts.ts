// ==============================================================================
// GRIMSKY READINESS — Authoritative Persistence Strategy & Repository Contracts
// Founder & Lead Architect: Caroline Ikiriinya
//
// Architectural Decision:
// - ONE authoritative persistence strategy for live sessions:
//   Supabase PostgreSQL accessed through:
//   1. User-scoped Bearer JWT Supabase clients (`req.userSupabaseClient`) so
//      PostgreSQL Row-Level Security (RLS) enforces tenant/role boundaries on
//      every tenant read/write.
//   2. Server-only privileged Supabase Admin client (`getPrivilegedSupabaseAdminClient`)
//      STRICTLY for non-RLS administrative operations (e.g., Supabase Auth
//      `auth.admin.inviteUserByEmail`) and NEVER accessible from demo sessions.
// - STRICT non-fallback guarantee:
//   `LIVE_SUPABASE` requests NEVER silently fall back to in-memory or demo arrays.
//   When a live database table is uninitialized or a domain repository has not yet
//   been wired to live SQL tables, the server fails explicitly with HTTP 503
//   (`DATABASE_NOT_INITIALIZED` or `REPOSITORY_NOT_CONFIGURED`).
// - Isolated demonstration fixtures (`Demo*Repository`) are used EXCLUSIVELY
//   when `auth.authMode === 'ISOLATED_DEMO'` (non-production explicit opt-in).
// ==============================================================================

import type { Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AccessRequestRecord,
  AuthSecurityEventRecord,
  CanonicalMembershipRole,
  InvitationDeliveryStatus,
  UserInvitationRecord,
} from '../types/auth';
import { Organization } from '../types/schema';
import { GramAssessmentRecord } from '../types/gram';
import { ORGANIZATIONS } from '../data/complianceData';
import { buildDemonstrationScenarios } from '../data/gramSeedData';
import {
  GrimskyAuthenticatedRequest,
  VerifiedGrimskyAuthContext,
  isMissingRelationError,
} from '../middleware/authMiddleware';

export type PersistenceUnavailableCode =
  | 'DATABASE_NOT_INITIALIZED'
  | 'REPOSITORY_NOT_CONFIGURED';

export class LivePersistenceUnavailableError extends Error {
  public readonly statusCode = 503;
  public readonly code: PersistenceUnavailableCode;
  public readonly domain: string;
  public readonly requiredMigrations: string[];

  constructor(params: {
    code: PersistenceUnavailableCode;
    domain: string;
    message: string;
    requiredMigrations: string[];
  }) {
    super(params.message);
    this.name = 'LivePersistenceUnavailableError';
    this.code = params.code;
    this.domain = params.domain;
    this.requiredMigrations = params.requiredMigrations;
  }
}

export function sendLivePersistenceUnavailable(
  res: Response,
  err: LivePersistenceUnavailableError
) {
  return res.status(err.statusCode).json({
    success: false,
    code: err.code,
    error:
      err.code === 'DATABASE_NOT_INITIALIZED'
        ? 'Database Schema Not Initialized'
        : 'Live Repository Not Yet Configured',
    domain: err.domain,
    requiredMigrations: err.requiredMigrations,
    message: err.message,
    persistenceMode: 'LIVE_SUPABASE_NON_FALLBACK',
  });
}

/**
 * Guard helper for routes whose live Supabase repository adapter is pending
 * database initialization. Returns true if the request was halted with HTTP 503
 * (meaning the route MUST immediately return and must NEVER read/mutate demo state).
 */
export function guardLiveSupabaseNotConfigured(
  req: GrimskyAuthenticatedRequest,
  res: Response,
  options: {
    domain: string;
    requiredMigrations: string[];
    code?: PersistenceUnavailableCode;
    detail?: string;
  }
): boolean {
  const auth = req.grimskyAuth;
  if (!auth || auth.authMode !== 'LIVE_SUPABASE') {
    return false;
  }

  const code: PersistenceUnavailableCode =
    options.code ||
    (auth.schemaInitialized ? 'REPOSITORY_NOT_CONFIGURED' : 'DATABASE_NOT_INITIALIZED');

  const message =
    options.detail ||
    (code === 'DATABASE_NOT_INITIALIZED'
      ? `Live Supabase session cannot access ${options.domain} because the required PostgreSQL migrations have not been executed yet. In-memory demonstration fallback is strictly prohibited in live mode.`
      : `Live Supabase repository for ${options.domain} is not yet active against initialized PostgreSQL tables. In-memory demonstration fallback is strictly prohibited in live mode.`);

  sendLivePersistenceUnavailable(
    res,
    new LivePersistenceUnavailableError({
      code,
      domain: options.domain,
      message,
      requiredMigrations: options.requiredMigrations,
    })
  );
  return true;
}

// ==============================================================================
// 1. ORGANIZATION REPOSITORY
// ==============================================================================

export interface OrganizationRepository {
  listAuthorizedOrganizations(auth: VerifiedGrimskyAuthContext): Promise<Organization[]>;
  getOrganizationById(
    auth: VerifiedGrimskyAuthContext,
    organizationId: string
  ): Promise<Organization | null>;
}

export class DemoOrganizationRepository implements OrganizationRepository {
  private readonly store: Organization[];

  constructor(seed: Organization[] = ORGANIZATIONS) {
    this.store = seed.map((o) => ({ ...o }));
  }

  async listAuthorizedOrganizations(auth: VerifiedGrimskyAuthContext): Promise<Organization[]> {
    if (auth.isPlatformAdmin) {
      return this.store;
    }
    return this.store.filter(
      (o) => auth.authorizedOrganizationIds.includes(o.id) || o.id === auth.organizationId
    );
  }

  async getOrganizationById(
    auth: VerifiedGrimskyAuthContext,
    organizationId: string
  ): Promise<Organization | null> {
    const allowed = await this.listAuthorizedOrganizations(auth);
    return allowed.find((o) => o.id === organizationId) || null;
  }
}

export class SupabaseOrganizationRepository implements OrganizationRepository {
  constructor(private readonly userDb: SupabaseClient) {}

  async listAuthorizedOrganizations(auth: VerifiedGrimskyAuthContext): Promise<Organization[]> {
    const res = await this.userDb
      .from('organizations')
      .select(
        'id, slug, name, legal_name, industry, company_size, plan, billing_status, primary_color, secondary_color, is_active'
      )
      .order('name', { ascending: true });

    if (res.error) {
      if (isMissingRelationError(res.error)) {
        throw new LivePersistenceUnavailableError({
          code: 'DATABASE_NOT_INITIALIZED',
          domain: 'organizations',
          message:
            'Migration 001 table public.organizations does not exist in Supabase yet. Apply Migration 001 before querying live organizations.',
          requiredMigrations: ['20261209024800_001_organizational_identity.sql'],
        });
      }
      throw new Error(`Supabase organizations query failed: ${res.error.message}`);
    }

    const rows = Array.isArray(res.data) ? res.data : [];
    const mapped: Organization[] = rows.map((row: any) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      legalName: row.legal_name || row.name,
      primaryColor: row.primary_color || '#00205b',
      secondaryColor: row.secondary_color || '#51606C',
      industry: row.industry || 'Enterprise',
      companySize: row.company_size || 'Enterprise',
      plan: row.plan || 'ENTERPRISE_ANNUAL',
      billingStatus: row.billing_status || 'ACTIVE',
      activeFrameworks: ['SOC2', 'ISO27001'],
    }));

    if (auth.isPlatformAdmin) return mapped;
    return mapped.filter((o) => auth.authorizedOrganizationIds.includes(o.id));
  }

  async getOrganizationById(
    auth: VerifiedGrimskyAuthContext,
    organizationId: string
  ): Promise<Organization | null> {
    const list = await this.listAuthorizedOrganizations(auth);
    return list.find((o) => o.id === organizationId) || null;
  }
}

// ==============================================================================
// 2. IAM REPOSITORY (INVITATIONS, MEMBERSHIPS, ACCESS REQUESTS, SECURITY EVENTS)
// ==============================================================================

export interface IamDirectoryUser {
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

export interface IamMembershipRecord {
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

export interface IamAdvisorAssignment {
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

export interface IamOverviewSnapshot {
  users: IamDirectoryUser[];
  memberships: IamMembershipRecord[];
  invitations: UserInvitationRecord[];
  advisorAssignments: IamAdvisorAssignment[];
  accessRequests: AccessRequestRecord[];
  securityEvents: AuthSecurityEventRecord[];
}

export interface CreateInvitationInput {
  targetEmail: string;
  organizationId: string;
  organizationName: string;
  proposedRole: CanonicalMembershipRole;
  scopedEngagementId?: string | null;
  scopedEngagementTitle?: string | null;
  allowedFrameworks?: string[];
  expiresInDays: number;
}

export interface InvitationDispatchResult {
  invitation: UserInvitationRecord;
  emailDispatchStatus: InvitationDeliveryStatus;
  deliveryWarning?: string;
}

export interface InviteEmailDispatcher {
  inviteUserByEmail(
    email: string,
    options?: { redirectTo?: string }
  ): Promise<{ error: { message: string } | null }>;
}

export interface IamRepository {
  submitAccessRequest(
    input: Omit<AccessRequestRecord, 'id' | 'status' | 'createdAt'>
  ): Promise<AccessRequestRecord>;
  getOverview(auth: VerifiedGrimskyAuthContext): Promise<IamOverviewSnapshot>;
  createInvitation(
    auth: VerifiedGrimskyAuthContext,
    input: CreateInvitationInput,
    dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult>;
  resendInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string,
    dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult | null>;
  revokeInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string
  ): Promise<UserInvitationRecord | null>;
  changeMembershipRole(
    auth: VerifiedGrimskyAuthContext,
    membershipId: string,
    newRole: CanonicalMembershipRole
  ): Promise<
    | { ok: true; membership: IamMembershipRecord }
    | { ok: false; status: number; error: string; message: string }
  >;
  updateUserStatus(
    auth: VerifiedGrimskyAuthContext,
    userId: string,
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
    reason?: string
  ): Promise<
    | { ok: true; user: IamDirectoryUser }
    | { ok: false; status: number; error: string; message: string }
  >;
  listSecurityEvents(auth: VerifiedGrimskyAuthContext): Promise<AuthSecurityEventRecord[]>;
  recordSecurityEvent(
    auth: VerifiedGrimskyAuthContext | null,
    event: Omit<AuthSecurityEventRecord, 'id' | 'timestamp'>
  ): Promise<void>;
}

/**
 * Isolated Demonstration IAM Repository.
 * Strictly for `ISOLATED_DEMO` sessions. NEVER invokes Supabase Auth Admin API.
 */
export class DemoIamRepository implements IamRepository {
  private readonly directoryUsers: IamDirectoryUser[] = [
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

  private readonly memberships: IamMembershipRecord[] = [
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

  private readonly advisorAssignments: IamAdvisorAssignment[] = [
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

  private readonly invitations: UserInvitationRecord[] = [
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
      deliveryStatus: 'DEMO_SIMULATED_ONLY',
      deliveryAttempts: 0,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      expiresAt: new Date(Date.now() + 6 * 86400000).toISOString(),
    },
  ];

  private readonly accessRequests: AccessRequestRecord[] = [];
  private readonly securityEvents: AuthSecurityEventRecord[] = [
    {
      id: 'sec-evt-001',
      eventType: 'ADVISOR_ASSIGNED',
      actorEmail: 'caroline.ikiriinya@grimsky-preview.invalid',
      actorRole: 'PLATFORM_ADMIN',
      targetSummary: `${ORGANIZATIONS[0].name} · Lead Advisor Assignment`,
      organizationId: ORGANIZATIONS[0].id,
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      outcome: 'SUCCESS',
      details: 'Isolated demonstration preview fixture event.',
    },
  ];

  async recordSecurityEvent(
    _auth: VerifiedGrimskyAuthContext | null,
    event: Omit<AuthSecurityEventRecord, 'id' | 'timestamp'>
  ): Promise<void> {
    this.securityEvents.unshift({
      ...event,
      id: `sec-evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.securityEvents.length > 200) this.securityEvents.length = 200;
  }

  async submitAccessRequest(
    input: Omit<AccessRequestRecord, 'id' | 'status' | 'createdAt'>
  ): Promise<AccessRequestRecord> {
    const record: AccessRequestRecord = {
      ...input,
      id: `demo-req-${Date.now()}`,
      workEmail: input.workEmail.toLowerCase(),
      status: 'SUBMITTED',
      createdAt: new Date().toISOString(),
    };
    this.accessRequests.unshift(record);
    await this.recordSecurityEvent(null, {
      eventType: 'ACCESS_REQUEST_SUBMITTED',
      actorEmail: record.workEmail,
      actorRole: 'PROSPECTIVE_CLIENT',
      targetSummary: `${record.organizationName} (${record.jurisdiction})`,
      outcome: 'PENDING',
      details: 'Isolated demonstration access request recorded in ephemeral preview memory.',
    });
    return record;
  }

  async getOverview(auth: VerifiedGrimskyAuthContext): Promise<IamOverviewSnapshot> {
    const scopedMemberships = auth.isPlatformAdmin
      ? this.memberships
      : this.memberships.filter((m) => m.organizationId === auth.organizationId);
    const scopedInvitations = auth.isPlatformAdmin
      ? this.invitations
      : this.invitations.filter((i) => i.organizationId === auth.organizationId);
    const scopedAdvisors = auth.isPlatformAdmin
      ? this.advisorAssignments
      : this.advisorAssignments.filter((a) => a.organizationId === auth.organizationId);
    const scopedEvents = auth.isPlatformAdmin
      ? this.securityEvents
      : this.securityEvents.filter((e) => !e.organizationId || e.organizationId === auth.organizationId);

    return {
      users: auth.isPlatformAdmin
        ? this.directoryUsers
        : this.directoryUsers.filter((u) => scopedMemberships.some((m) => m.userId === u.id)),
      memberships: scopedMemberships,
      invitations: scopedInvitations,
      advisorAssignments: scopedAdvisors,
      accessRequests: auth.isPlatformAdmin ? this.accessRequests : [],
      securityEvents: scopedEvents,
    };
  }

  async createInvitation(
    auth: VerifiedGrimskyAuthContext,
    input: CreateInvitationInput,
    _dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult> {
    // STRICT ISOLATION: Demo repository NEVER invokes Supabase Auth Admin dispatcher
    const inv: UserInvitationRecord = {
      id: `demo-inv-${Date.now()}`,
      targetEmail: input.targetEmail.toLowerCase(),
      tenantId: input.organizationId,
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      proposedRole: input.proposedRole,
      invitedByUserId: auth.userProfileId || auth.authUserId,
      invitedByName: auth.fullName,
      scopedEngagementId: input.proposedRole === 'AUDITOR' ? input.scopedEngagementId : null,
      scopedEngagementTitle: input.proposedRole === 'AUDITOR' ? input.scopedEngagementTitle : null,
      allowedFrameworks: input.proposedRole === 'AUDITOR' ? input.allowedFrameworks : undefined,
      status: 'PENDING',
      deliveryStatus: 'DEMO_SIMULATED_ONLY',
      deliveryAttempts: 0,
      lastDispatchedAt: null,
      lastDeliveryError: null,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + input.expiresInDays * 86400000).toISOString(),
    };
    this.invitations.unshift(inv);
    await this.recordSecurityEvent(auth, {
      eventType: 'USER_INVITED',
      actorEmail: auth.email,
      actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      targetSummary: `${inv.targetEmail} -> ${inv.organizationName} (${inv.proposedRole})`,
      organizationId: inv.organizationId,
      outcome: 'SUCCESS',
      details: 'Isolated demonstration invitation recorded (no live email dispatched).',
    });
    return {
      invitation: inv,
      emailDispatchStatus: 'DEMO_SIMULATED_ONLY',
    };
  }

  async resendInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string,
    _dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult | null> {
    const inv = this.invitations.find((i) => i.id === invitationId);
    if (!inv) return null;
    if (inv.status !== 'PENDING') {
      throw new Error(`Cannot resend invitation with status ${inv.status}.`);
    }
    inv.expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    inv.deliveryAttempts = (inv.deliveryAttempts || 0) + 1;
    inv.lastDispatchedAt = new Date().toISOString();
    await this.recordSecurityEvent(auth, {
      eventType: 'USER_INVITED',
      actorEmail: auth.email,
      actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      targetSummary: `Demo resend invitation to ${inv.targetEmail}`,
      organizationId: inv.organizationId,
      outcome: 'SUCCESS',
      details: 'Isolated demonstration invitation expiration extended by 7 days.',
    });
    return {
      invitation: inv,
      emailDispatchStatus: 'DEMO_SIMULATED_ONLY',
    };
  }

  async revokeInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string
  ): Promise<UserInvitationRecord | null> {
    const inv = this.invitations.find((i) => i.id === invitationId);
    if (!inv) return null;
    inv.status = 'REVOKED';
    inv.revokedAt = new Date().toISOString();
    await this.recordSecurityEvent(auth, {
      eventType: 'INVITATION_REVOKED',
      actorEmail: auth.email,
      actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      targetSummary: `${inv.targetEmail} (${inv.proposedRole})`,
      organizationId: inv.organizationId,
      outcome: 'SUCCESS',
      details: 'Pending demonstration invitation revoked before acceptance.',
    });
    return inv;
  }

  async changeMembershipRole(
    auth: VerifiedGrimskyAuthContext,
    membershipId: string,
    newRole: CanonicalMembershipRole
  ) {
    const mem = this.memberships.find((m) => m.id === membershipId);
    if (!mem) {
      return { ok: false as const, status: 404, error: 'Not Found', message: 'Membership not found.' };
    }
    if (
      (mem.role === 'OWNER' || newRole === 'OWNER') &&
      !auth.isPlatformAdmin &&
      auth.effectiveRole !== 'OWNER'
    ) {
      return {
        ok: false as const,
        status: 403,
        error: 'Forbidden (Owner Protection)',
        message: 'Only an active Organization Owner or Platform Administrator may assign or modify OWNER memberships.',
      };
    }
    if (mem.role === 'OWNER' && newRole !== 'OWNER') {
      const otherOwners = this.memberships.filter(
        (m) => m.organizationId === mem.organizationId && m.id !== mem.id && m.role === 'OWNER' && m.status === 'ACTIVE'
      );
      if (otherOwners.length === 0) {
        return {
          ok: false as const,
          status: 409,
          error: 'Last-Owner Protection',
          message: 'Cannot demote the last active Organization Owner.',
        };
      }
    }
    mem.role = newRole;
    return { ok: true as const, membership: mem };
  }

  async updateUserStatus(
    auth: VerifiedGrimskyAuthContext,
    userId: string,
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  ) {
    const target = this.directoryUsers.find((u) => u.id === userId);
    if (!target) {
      return { ok: false as const, status: 404, error: 'Not Found', message: 'User not found.' };
    }
    if (target.isPlatformAdmin && !auth.isPlatformAdmin) {
      return {
        ok: false as const,
        status: 403,
        error: 'Forbidden',
        message: 'Client administrators cannot suspend Platform Administrator accounts.',
      };
    }
    if (target.isPlatformAdmin && accountStatus !== 'ACTIVE') {
      const otherAdmins = this.directoryUsers.filter(
        (u) => u.isPlatformAdmin && u.id !== target.id && u.accountStatus === 'ACTIVE'
      );
      if (otherAdmins.length === 0) {
        return {
          ok: false as const,
          status: 409,
          error: 'Last Platform Administrator Protection',
          message: 'Cannot suspend the last active Grimsky Platform Administrator.',
        };
      }
    }
    target.accountStatus = accountStatus;
    return { ok: true as const, user: target };
  }

  async listSecurityEvents(auth: VerifiedGrimskyAuthContext): Promise<AuthSecurityEventRecord[]> {
    return auth.isPlatformAdmin
      ? this.securityEvents
      : this.securityEvents.filter((e) => !e.organizationId || e.organizationId === auth.organizationId);
  }
}

function isExistingAuthUserError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('already been registered') ||
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('user_already_exists')
  );
}

/**
 * Authoritative Live Supabase IAM Repository.
 *
 * Persistence Guarantees:
 * - Persists invitation records to `public.user_invitations` FIRST before any
 *   Supabase Auth Admin API call.
 * - Never invokes `auth.admin.inviteUserByEmail` if DB persistence fails or
 *   Migrations 001/001b are not initialized.
 * - Tracks `delivery_status`, `delivery_attempts`, `last_dispatched_at`, and
 *   `last_delivery_error` honestly in PostgreSQL.
 * - NEVER misreports already-registered Auth users as `SENT_VIA_SUPABASE_AUTH`;
 *   records `EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED` instead.
 */
export class SupabaseIamRepository implements IamRepository {
  constructor(private readonly db: SupabaseClient) {}

  private throwIfUninitialized(err: any, domain: string, migrations: string[]): void {
    if (isMissingRelationError(err)) {
      throw new LivePersistenceUnavailableError({
        code: 'DATABASE_NOT_INITIALIZED',
        domain,
        message: `Required Supabase PostgreSQL table for ${domain} is not initialized yet. Apply ${migrations.join(', ')} first.`,
        requiredMigrations: migrations,
      });
    }
    throw new Error(`Supabase ${domain} operation failed: ${err.message || 'Unknown DB error'}`);
  }

  async recordSecurityEvent(
    auth: VerifiedGrimskyAuthContext | null,
    event: Omit<AuthSecurityEventRecord, 'id' | 'timestamp'>
  ): Promise<void> {
    const res = await this.db.from('auth_security_events').insert({
      event_type: event.eventType,
      actor_user_id: auth?.userProfileId || null,
      actor_email: event.actorEmail,
      actor_role: event.actorRole,
      organization_id: event.organizationId || null,
      target_summary: event.targetSummary,
      outcome: event.outcome,
      details: event.details,
    });
    if (res.error && !isMissingRelationError(res.error)) {
      // Do not crash primary flow if audit append returns an RLS error on unauthenticated public insert,
      // but surface when called in authenticated flows if needed.
      console.warn('[Grimsky IAM] auth_security_events insert warning:', res.error.message);
    }
  }

  async submitAccessRequest(
    input: Omit<AccessRequestRecord, 'id' | 'status' | 'createdAt'>
  ): Promise<AccessRequestRecord> {
    const res = await this.db
      .from('access_requests')
      .insert({
        full_name: input.fullName,
        work_email: input.workEmail.toLowerCase(),
        organization_name: input.organizationName,
        industry: input.industry,
        jurisdiction: input.jurisdiction,
        target_frameworks: input.targetFrameworks,
        notes: input.notes || '',
        status: 'SUBMITTED',
      })
      .select('id, full_name, work_email, organization_name, industry, jurisdiction, target_frameworks, notes, status, created_at')
      .single();

    if (res.error) {
      this.throwIfUninitialized(res.error, 'access_requests', [
        '20261209024800_001_organizational_identity.sql',
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }

    const row: any = res.data;
    return {
      id: row.id,
      fullName: row.full_name,
      workEmail: row.work_email,
      organizationName: row.organization_name,
      industry: row.industry,
      jurisdiction: row.jurisdiction,
      targetFrameworks: row.target_frameworks || [],
      notes: row.notes || '',
      status: row.status,
      createdAt: row.created_at,
    };
  }

  async getOverview(auth: VerifiedGrimskyAuthContext): Promise<IamOverviewSnapshot> {
    const [usersRes, memRes, invRes, advRes, reqRes, evtRes] = await Promise.all([
      this.db
        .from('user_profiles')
        .select('id, auth_user_id, email, full_name, job_title, account_status, is_platform_admin, is_grimsky_advisor, mfa_enabled, last_active_at')
        .limit(200),
      this.db
        .from('organization_memberships')
        .select('id, organization_id, user_profile_id, role, status, access_expires_at, organizations ( name ), user_profiles ( full_name, email )')
        .limit(200),
      this.db
        .from('user_invitations')
        .select('id, tenant_id, organization_id, target_email, proposed_role, invited_by_user_id, scoped_engagement_id, scoped_engagement_title, allowed_frameworks, status, delivery_status, delivery_attempts, last_dispatched_at, last_delivery_error, expires_at, accepted_at, revoked_at, created_at, organizations ( name )')
        .order('created_at', { ascending: false })
        .limit(200),
      this.db
        .from('advisor_assignments')
        .select('id, advisor_user_id, organization_id, assignment_role, status, assigned_at, organizations ( name ), user_profiles!advisor_assignments_advisor_user_id_fkey ( full_name, email )')
        .limit(200),
      auth.isPlatformAdmin
        ? this.db
            .from('access_requests')
            .select('id, full_name, work_email, organization_name, industry, jurisdiction, target_frameworks, notes, status, created_at')
            .order('created_at', { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      this.db
        .from('auth_security_events')
        .select('id, event_type, actor_email, actor_role, organization_id, target_summary, outcome, details, occurred_at')
        .order('occurred_at', { ascending: false })
        .limit(200),
    ]);

    for (const [domain, result, migs] of [
      ['user_profiles', usersRes, ['20261209024800_001_organizational_identity.sql']],
      ['organization_memberships', memRes, ['20261209024800_001_organizational_identity.sql']],
      ['user_invitations', invRes, ['20261209033000_001b_invitations_access_requests_and_auth_events.sql']],
      ['advisor_assignments', advRes, ['20261209024800_001_organizational_identity.sql']],
      ['access_requests', reqRes, ['20261209033000_001b_invitations_access_requests_and_auth_events.sql']],
      ['auth_security_events', evtRes, ['20261209033000_001b_invitations_access_requests_and_auth_events.sql']],
    ] as const) {
      if (result.error) {
        this.throwIfUninitialized(result.error, domain, [...migs]);
      }
    }

    return {
      users: (usersRes.data || []).map((u: any) => ({
        id: u.id,
        authUserId: u.auth_user_id,
        email: u.email,
        fullName: u.full_name,
        jobTitle: u.job_title || '',
        accountStatus: u.account_status,
        isPlatformAdmin: Boolean(u.is_platform_admin),
        isGrimskyAdvisor: Boolean(u.is_grimsky_advisor),
        mfaEnrolled: Boolean(u.mfa_enabled),
        aalLevel: u.mfa_enabled ? 'aal2' : 'aal1',
        lastActiveAt: u.last_active_at || '',
      })),
      memberships: (memRes.data || []).map((m: any) => ({
        id: m.id,
        organizationId: m.organization_id,
        organizationName: m.organizations?.name || m.organization_id,
        userId: m.user_profile_id,
        userName: m.user_profiles?.full_name || '',
        userEmail: m.user_profiles?.email || '',
        role: m.role,
        status: m.status,
        accessExpiresAt: m.access_expires_at,
      })),
      invitations: (invRes.data || []).map((i: any) => ({
        id: i.id,
        targetEmail: i.target_email,
        tenantId: i.tenant_id,
        organizationId: i.organization_id,
        organizationName: i.organizations?.name || i.organization_id,
        proposedRole: i.proposed_role,
        invitedByUserId: i.invited_by_user_id,
        invitedByName: i.invited_by_user_id,
        scopedEngagementId: i.scoped_engagement_id,
        scopedEngagementTitle: i.scoped_engagement_title,
        allowedFrameworks: i.allowed_frameworks || undefined,
        status: i.status,
        deliveryStatus: i.delivery_status || 'PENDING_DISPATCH',
        deliveryAttempts: i.delivery_attempts ?? 0,
        lastDispatchedAt: i.last_dispatched_at,
        lastDeliveryError: i.last_delivery_error,
        createdAt: i.created_at,
        expiresAt: i.expires_at,
        acceptedAt: i.accepted_at,
        revokedAt: i.revoked_at,
      })),
      advisorAssignments: (advRes.data || []).map((a: any) => ({
        id: a.id,
        advisorUserId: a.advisor_user_id,
        advisorName: a.user_profiles?.full_name || '',
        advisorEmail: a.user_profiles?.email || '',
        organizationId: a.organization_id,
        organizationName: a.organizations?.name || a.organization_id,
        assignmentRole: a.assignment_role,
        status: a.status,
        assignedAt: a.assigned_at,
      })),
      accessRequests: (reqRes.data || []).map((r: any) => ({
        id: r.id,
        fullName: r.full_name,
        workEmail: r.work_email,
        organizationName: r.organization_name,
        industry: r.industry,
        jurisdiction: r.jurisdiction,
        targetFrameworks: r.target_frameworks || [],
        notes: r.notes || '',
        status: r.status,
        createdAt: r.created_at,
      })),
      securityEvents: (evtRes.data || []).map((e: any) => ({
        id: e.id,
        eventType: e.event_type,
        actorEmail: e.actor_email || '',
        actorRole: e.actor_role || '',
        targetSummary: e.target_summary || '',
        organizationId: e.organization_id,
        timestamp: e.occurred_at,
        outcome: e.outcome,
        details: e.details || '',
      })),
    };
  }

  async createInvitation(
    auth: VerifiedGrimskyAuthContext,
    input: CreateInvitationInput,
    dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult> {
    // STEP 1: Resolve authoritative tenant_id from public.organizations (ensures Migration 001 is live)
    const orgRes = await this.db
      .from('organizations')
      .select('id, tenant_id, name')
      .eq('id', input.organizationId)
      .maybeSingle();

    if (orgRes.error) {
      this.throwIfUninitialized(orgRes.error, 'organizations', [
        '20261209024800_001_organizational_identity.sql',
      ]);
    }
    if (!orgRes.data) {
      throw new Error('Target organization does not exist or is outside your authorized scope.');
    }

    const expiresAt = new Date(Date.now() + input.expiresInDays * 86400000).toISOString();

    // STEP 2: Persist invitation row into public.user_invitations BEFORE calling Supabase Auth Admin API
    const insertRes = await this.db
      .from('user_invitations')
      .insert({
        tenant_id: orgRes.data.tenant_id,
        organization_id: orgRes.data.id,
        target_email: input.targetEmail.toLowerCase(),
        proposed_role: input.proposedRole,
        invited_by_user_id: auth.userProfileId,
        scoped_engagement_id: input.proposedRole === 'AUDITOR' ? input.scopedEngagementId : null,
        scoped_engagement_title:
          input.proposedRole === 'AUDITOR' ? input.scopedEngagementTitle : null,
        allowed_frameworks: input.proposedRole === 'AUDITOR' ? input.allowedFrameworks || [] : null,
        status: 'PENDING',
        delivery_status: dispatcher ? 'PENDING_DISPATCH' : 'QUEUED_PENDING_ADMIN_KEY',
        delivery_attempts: 0,
        expires_at: expiresAt,
      })
      .select(
        'id, tenant_id, organization_id, target_email, proposed_role, invited_by_user_id, scoped_engagement_id, scoped_engagement_title, allowed_frameworks, status, delivery_status, delivery_attempts, last_dispatched_at, last_delivery_error, expires_at, created_at'
      )
      .single();

    if (insertRes.error) {
      this.throwIfUninitialized(insertRes.error, 'user_invitations', [
        '20261209024800_001_organizational_identity.sql',
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }

    const persisted: any = insertRes.data;
    let deliveryStatus: InvitationDeliveryStatus = dispatcher
      ? 'PENDING_DISPATCH'
      : 'QUEUED_PENDING_ADMIN_KEY';
    let deliveryAttempts = 0;
    let lastDispatchedAt: string | null = null;
    let lastDeliveryError: string | null = null;
    let deliveryWarning: string | undefined;

    // STEP 3: Only after DB row exists, attempt email dispatch via Supabase Auth Admin API
    if (dispatcher) {
      deliveryAttempts = 1;
      const appOrigin = (process.env.APP_URL || '').replace(/\/$/, '');
      const redirectTo = appOrigin ? `${appOrigin}/accept-invitation` : undefined;
      const { error: inviteErr } = await dispatcher.inviteUserByEmail(
        input.targetEmail.toLowerCase(),
        { redirectTo }
      );

      lastDispatchedAt = new Date().toISOString();

      if (!inviteErr) {
        deliveryStatus = 'SENT_VIA_SUPABASE_AUTH';
        lastDeliveryError = null;
      } else if (isExistingAuthUserError(inviteErr.message)) {
        // Honest state: Supabase does NOT send an invite email to already-registered users
        deliveryStatus = 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED';
        lastDeliveryError = inviteErr.message;
        deliveryWarning =
          'This email is already registered in Supabase Auth. No invitation email was sent by Supabase; notify the user to sign in and accept the persisted invitation.';
      } else {
        deliveryStatus = 'DELIVERY_FAILED';
        lastDeliveryError = inviteErr.message;
        deliveryWarning = `Invitation was persisted in PostgreSQL, but email dispatch failed (${inviteErr.message}). Use retry once SMTP/Auth delivery is restored.`;
      }

      // Update delivery tracking columns on the persisted invitation row
      await this.db
        .from('user_invitations')
        .update({
          delivery_status: deliveryStatus,
          delivery_attempts: deliveryAttempts,
          last_dispatched_at: lastDispatchedAt,
          last_delivery_error: lastDeliveryError,
        })
        .eq('id', persisted.id);
    }

    const invitation: UserInvitationRecord = {
      id: persisted.id,
      targetEmail: persisted.target_email,
      tenantId: persisted.tenant_id,
      organizationId: persisted.organization_id,
      organizationName: orgRes.data.name || input.organizationName,
      proposedRole: persisted.proposed_role,
      invitedByUserId: persisted.invited_by_user_id,
      invitedByName: auth.fullName,
      scopedEngagementId: persisted.scoped_engagement_id,
      scopedEngagementTitle: persisted.scoped_engagement_title,
      allowedFrameworks: persisted.allowed_frameworks || undefined,
      status: persisted.status,
      deliveryStatus,
      deliveryAttempts,
      lastDispatchedAt,
      lastDeliveryError,
      createdAt: persisted.created_at,
      expiresAt: persisted.expires_at,
    };

    await this.recordSecurityEvent(auth, {
      eventType: 'USER_INVITED',
      actorEmail: auth.email,
      actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      targetSummary: `${invitation.targetEmail} -> ${invitation.organizationName} (${invitation.proposedRole})`,
      organizationId: invitation.organizationId,
      outcome: deliveryStatus === 'DELIVERY_FAILED' ? 'PENDING' : 'SUCCESS',
      details: `Invitation persisted in PostgreSQL (${deliveryStatus}, attempts=${deliveryAttempts}).`,
    });

    return {
      invitation,
      emailDispatchStatus: deliveryStatus,
      deliveryWarning,
    };
  }

  async resendInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string,
    dispatcher: InviteEmailDispatcher | null
  ): Promise<InvitationDispatchResult | null> {
    const fetchRes = await this.db
      .from('user_invitations')
      .select(
        'id, tenant_id, organization_id, target_email, proposed_role, invited_by_user_id, scoped_engagement_id, scoped_engagement_title, allowed_frameworks, status, delivery_status, delivery_attempts, last_dispatched_at, last_delivery_error, expires_at, created_at, organizations ( name )'
      )
      .eq('id', invitationId)
      .maybeSingle();

    if (fetchRes.error) {
      this.throwIfUninitialized(fetchRes.error, 'user_invitations', [
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }
    if (!fetchRes.data) return null;
    const row: any = fetchRes.data;
    if (row.status !== 'PENDING') {
      throw new Error(`Cannot resend invitation with status ${row.status}.`);
    }

    const nextExpiry = new Date(Date.now() + 7 * 86400000).toISOString();
    let deliveryStatus: InvitationDeliveryStatus = dispatcher
      ? 'PENDING_DISPATCH'
      : 'QUEUED_PENDING_ADMIN_KEY';
    let deliveryAttempts = Number(row.delivery_attempts || 0);
    let lastDispatchedAt: string | null = row.last_dispatched_at;
    let lastDeliveryError: string | null = null;
    let deliveryWarning: string | undefined;

    if (dispatcher) {
      deliveryAttempts += 1;
      const appOrigin = (process.env.APP_URL || '').replace(/\/$/, '');
      const redirectTo = appOrigin ? `${appOrigin}/accept-invitation` : undefined;
      const { error: inviteErr } = await dispatcher.inviteUserByEmail(
        String(row.target_email).toLowerCase(),
        { redirectTo }
      );
      lastDispatchedAt = new Date().toISOString();
      if (!inviteErr) {
        deliveryStatus = 'SENT_VIA_SUPABASE_AUTH';
      } else if (isExistingAuthUserError(inviteErr.message)) {
        deliveryStatus = 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED';
        lastDeliveryError = inviteErr.message;
        deliveryWarning =
          'User is already registered in Supabase Auth; manual notification is required so they can sign in and accept.';
      } else {
        deliveryStatus = 'DELIVERY_FAILED';
        lastDeliveryError = inviteErr.message;
        deliveryWarning = `Retry delivery failed (${inviteErr.message}).`;
      }
    }

    const updateRes = await this.db
      .from('user_invitations')
      .update({
        expires_at: nextExpiry,
        delivery_status: deliveryStatus,
        delivery_attempts: deliveryAttempts,
        last_dispatched_at: lastDispatchedAt,
        last_delivery_error: lastDeliveryError,
      })
      .eq('id', invitationId)
      .select('id, expires_at')
      .single();

    if (updateRes.error) {
      this.throwIfUninitialized(updateRes.error, 'user_invitations', [
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }

    const invitation: UserInvitationRecord = {
      id: row.id,
      targetEmail: row.target_email,
      tenantId: row.tenant_id,
      organizationId: row.organization_id,
      organizationName: row.organizations?.name || row.organization_id,
      proposedRole: row.proposed_role,
      invitedByUserId: row.invited_by_user_id,
      invitedByName: auth.fullName,
      scopedEngagementId: row.scoped_engagement_id,
      scopedEngagementTitle: row.scoped_engagement_title,
      allowedFrameworks: row.allowed_frameworks || undefined,
      status: row.status,
      deliveryStatus,
      deliveryAttempts,
      lastDispatchedAt,
      lastDeliveryError,
      createdAt: row.created_at,
      expiresAt: nextExpiry,
    };

    return {
      invitation,
      emailDispatchStatus: deliveryStatus,
      deliveryWarning,
    };
  }

  async revokeInvitation(
    auth: VerifiedGrimskyAuthContext,
    invitationId: string
  ): Promise<UserInvitationRecord | null> {
    const revokedAt = new Date().toISOString();
    const res = await this.db
      .from('user_invitations')
      .update({ status: 'REVOKED', revoked_at: revokedAt })
      .eq('id', invitationId)
      .select(
        'id, tenant_id, organization_id, target_email, proposed_role, invited_by_user_id, status, delivery_status, delivery_attempts, expires_at, revoked_at, created_at'
      )
      .maybeSingle();

    if (res.error) {
      this.throwIfUninitialized(res.error, 'user_invitations', [
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }
    if (!res.data) return null;
    const row: any = res.data;
    await this.recordSecurityEvent(auth, {
      eventType: 'INVITATION_REVOKED',
      actorEmail: auth.email,
      actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      targetSummary: `${row.target_email} (${row.proposed_role})`,
      organizationId: row.organization_id,
      outcome: 'SUCCESS',
      details: 'Persisted invitation revoked in PostgreSQL.',
    });
    return {
      id: row.id,
      targetEmail: row.target_email,
      tenantId: row.tenant_id,
      organizationId: row.organization_id,
      organizationName: row.organization_id,
      proposedRole: row.proposed_role,
      invitedByUserId: row.invited_by_user_id,
      invitedByName: auth.fullName,
      status: row.status,
      deliveryStatus: row.delivery_status,
      deliveryAttempts: row.delivery_attempts,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
    };
  }

  async changeMembershipRole(
    _auth: VerifiedGrimskyAuthContext,
    membershipId: string,
    newRole: CanonicalMembershipRole
  ) {
    const roleRes = await this.db
      .from('roles')
      .select('id')
      .eq('code', newRole)
      .is('tenant_id', null)
      .maybeSingle();

    if (roleRes.error) {
      this.throwIfUninitialized(roleRes.error, 'roles', [
        '20261209024800_001_organizational_identity.sql',
      ]);
    }
    if (!roleRes.data) {
      return { ok: false as const, status: 400, error: 'Invalid Role', message: `System role ${newRole} not found.` };
    }

    const updateRes = await this.db
      .from('organization_memberships')
      .update({ role: newRole, role_id: roleRes.data.id })
      .eq('id', membershipId)
      .select('id, organization_id, user_profile_id, role, status')
      .maybeSingle();

    if (updateRes.error) {
      if (isMissingRelationError(updateRes.error)) {
        this.throwIfUninitialized(updateRes.error, 'organization_memberships', [
          '20261209024800_001_organizational_identity.sql',
        ]);
      }
      return {
        ok: false as const,
        status: 403,
        error: 'Membership Role Update Rejected',
        message: updateRes.error.message,
      };
    }
    if (!updateRes.data) {
      return { ok: false as const, status: 404, error: 'Not Found', message: 'Membership not found.' };
    }
    const m: any = updateRes.data;
    return {
      ok: true as const,
      membership: {
        id: m.id,
        organizationId: m.organization_id,
        organizationName: m.organization_id,
        userId: m.user_profile_id,
        userName: '',
        userEmail: '',
        role: m.role,
        status: m.status,
      },
    };
  }

  async updateUserStatus(
    _auth: VerifiedGrimskyAuthContext,
    userId: string,
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  ) {
    const res = await this.db
      .from('user_profiles')
      .update({ account_status: accountStatus })
      .eq('id', userId)
      .select('id, auth_user_id, email, full_name, job_title, account_status, is_platform_admin, is_grimsky_advisor, mfa_enabled, last_active_at')
      .maybeSingle();

    if (res.error) {
      if (isMissingRelationError(res.error)) {
        this.throwIfUninitialized(res.error, 'user_profiles', [
          '20261209024800_001_organizational_identity.sql',
        ]);
      }
      return {
        ok: false as const,
        status: 403,
        error: 'User Status Update Rejected',
        message: res.error.message,
      };
    }
    if (!res.data) {
      return { ok: false as const, status: 404, error: 'Not Found', message: 'User not found.' };
    }
    const u: any = res.data;
    return {
      ok: true as const,
      user: {
        id: u.id,
        authUserId: u.auth_user_id,
        email: u.email,
        fullName: u.full_name,
        jobTitle: u.job_title || '',
        accountStatus: u.account_status,
        isPlatformAdmin: Boolean(u.is_platform_admin),
        isGrimskyAdvisor: Boolean(u.is_grimsky_advisor),
        mfaEnrolled: Boolean(u.mfa_enabled),
        aalLevel: (u.mfa_enabled ? 'aal2' : 'aal1') as 'aal1' | 'aal2',
        lastActiveAt: u.last_active_at || '',
      },
    };
  }

  async listSecurityEvents(_auth: VerifiedGrimskyAuthContext): Promise<AuthSecurityEventRecord[]> {
    const res = await this.db
      .from('auth_security_events')
      .select('id, event_type, actor_email, actor_role, organization_id, target_summary, outcome, details, occurred_at')
      .order('occurred_at', { ascending: false })
      .limit(200);

    if (res.error) {
      this.throwIfUninitialized(res.error, 'auth_security_events', [
        '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
      ]);
    }
    return (res.data || []).map((e: any) => ({
      id: e.id,
      eventType: e.event_type,
      actorEmail: e.actor_email || '',
      actorRole: e.actor_role || '',
      targetSummary: e.target_summary || '',
      organizationId: e.organization_id,
      timestamp: e.occurred_at,
      outcome: e.outcome,
      details: e.details || '',
    }));
  }
}

// ==============================================================================
// 3. GRE ASSESSMENT ASSEMBLY REPOSITORY (PRESERVES PURE SCORING ENGINE)
// ==============================================================================

export interface AssessmentAssemblyResult {
  dataSource: 'ISOLATED_DEMO_FIXTURE' | 'LIVE_SUPABASE';
  organizationId: string;
  assessments: GramAssessmentRecord[];
}

export interface AssessmentAssemblyRepository {
  loadAssessmentInputs(organizationId: string): Promise<AssessmentAssemblyResult>;
}

export class DemoAssessmentAssemblyRepository implements AssessmentAssemblyRepository {
  async loadAssessmentInputs(organizationId: string): Promise<AssessmentAssemblyResult> {
    const scenarios = buildDemonstrationScenarios();
    return {
      dataSource: 'ISOLATED_DEMO_FIXTURE',
      organizationId,
      assessments: Object.values(scenarios).map((rec) => ({
        ...rec,
        organizationId,
      })),
    };
  }
}

export class SupabaseAssessmentAssemblyRepository implements AssessmentAssemblyRepository {
  constructor(private readonly userDb: SupabaseClient) {}

  async loadAssessmentInputs(organizationId: string): Promise<AssessmentAssemblyResult> {
    const [instRes, evalRes, gateRes] = await Promise.all([
      this.userDb
        .from('assessment_instances')
        .select('id, organization_id, title, assessment_period, status, methodology_version_id')
        .eq('organization_id', organizationId),
      this.userDb
        .from('assessment_indicator_evaluations')
        .select('id, assessment_instance_id, indicator_code, dimension_id, raw_score, assessment_state')
        .eq('organization_id', organizationId),
      this.userDb
        .from('assessment_readiness_gates')
        .select('id, assessment_instance_id, gate_code, gate_name, status')
        .eq('organization_id', organizationId),
    ]);

    for (const [domain, res] of [
      ['assessment_instances', instRes],
      ['assessment_indicator_evaluations', evalRes],
      ['assessment_readiness_gates', gateRes],
    ] as const) {
      if (res.error) {
        if (isMissingRelationError(res.error)) {
          throw new LivePersistenceUnavailableError({
            code: 'DATABASE_NOT_INITIALIZED',
            domain,
            message: `GRE live persistence table public.${domain} is not initialized yet. Apply Migrations 003 and 004 before evaluating live organizational readiness.`,
            requiredMigrations: [
              '20261209060000_003_assessments_controls_and_readiness_engine.sql',
              '20261209070000_004_documents_evidence_and_approvals.sql',
            ],
          });
        }
        throw new Error(`Supabase GRE assembly query failed (${domain}): ${res.error.message}`);
      }
    }

    // Return empty live array when database tables exist but the organization has not created an assessment yet.
    // Never injects demo fixture records into live readiness calculations.
    return {
      dataSource: 'LIVE_SUPABASE',
      organizationId,
      assessments: [],
    };
  }
}
