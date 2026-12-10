// ==============================================================================
// GRIMSKY READINESS — Behavioral Verification Suite (Critical Remediation)
// Founder & Lead Architect: Caroline Ikiriinya
//
// Executes REAL runtime code paths (not string assertions):
// 1. All 10 GRE Acceptance Tests (Tests A–J)
// 2. GRE Live-Mode Non-Leakage (buildEmptyLiveAssessment -> Insufficient data)
// 3. Demo-Mode Explicit Opt-In, Production Rejection, Org Confinement & Admin Isolation
// 4. Live Auth Middleware Fail-Closed DB Errors, Universal access_expires_at,
//    Zero Org Fallback & DB-Loaded role_permissions
// 5. Client Auth Authorization Pipeline Fail-Closed & Universal access_expires_at
// 6. Live-Mode Non-Fallback (HTTP 503 DATABASE_NOT_INITIALIZED / REPOSITORY_NOT_CONFIGURED)
// 7. IAM Invitation DB-First Persistence & Honest Delivery Status Tracking
// ==============================================================================

import assert from 'assert';
import { runGreAcceptanceTests } from '../src/engine/greAcceptanceTests';
import { DEFAULT_METHODOLOGY_CONFIG, evaluateGramAssessment } from '../src/engine/gramScoringEngine';
import { buildEmptyLiveAssessment } from '../src/context/GramAssessmentContext';
import {
  createResolveServerAuthMiddleware,
  getPrivilegedSupabaseAdminClient,
  isDemoModeEnabled,
  GrimskyAuthenticatedRequest,
} from '../src/middleware/authMiddleware';
import { resolveUserAuthorizationPipeline } from '../src/services/authAuthorizationService';
import {
  DemoIamRepository,
  LivePersistenceUnavailableError,
  SupabaseAssessmentAssemblyRepository,
  SupabaseIamRepository,
  SupabaseOrganizationRepository,
  guardLiveSupabaseNotConfigured,
} from '../src/repositories/repositoryContracts';
import { ORGANIZATIONS } from '../src/data/complianceData';

function createMockRes() {
  const state: { statusCode: number; body: any } = { statusCode: 200, body: null };
  const res: any = {
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: any) {
      state.body = payload;
      return res;
    },
  };
  return { res, state };
}

function makeFakeJwt(claims: Record<string, any>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${body}.sig`;
}

function createFakeSupabaseClient(handlers: Record<string, (op: string, payload?: any) => any>): any {
  return {
    from(table: string) {
      let currentOp = 'select';
      let currentPayload: any = undefined;
      const chain: any = {
        select() {
          if (currentOp === 'select') currentOp = 'select';
          return chain;
        },
        insert(p: any) {
          currentOp = 'insert';
          currentPayload = p;
          return chain;
        },
        update(p: any) {
          currentOp = 'update';
          currentPayload = p;
          return chain;
        },
        eq() { return chain; },
        in() { return chain; },
        is() { return chain; },
        order() { return chain; },
        limit() { return chain; },
        maybeSingle: async () => handlers[table]?.(currentOp, currentPayload) ?? { data: null, error: null },
        single: async () => handlers[table]?.(currentOp, currentPayload) ?? { data: null, error: null },
        then(resolve: any, reject: any) {
          return Promise.resolve(handlers[table]?.(currentOp, currentPayload) ?? { data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: 'aal2', nextLevel: 'aal2' },
          error: null,
        }),
        listFactors: async () => ({
          data: { totp: [{ id: 'f1', status: 'verified' }] },
          error: null,
        }),
      },
    },
  };
}

async function runAll() {
  let passedChecks = 0;
  const check = (name: string, fn: () => void | Promise<void>) =>
    Promise.resolve()
      .then(fn)
      .then(() => {
        passedChecks += 1;
        console.log(`  [PASS] ${name}`);
      });

  console.log('\n=== 1. GRE ACCEPTANCE TESTS (A–J) ===');
  const greResults = runGreAcceptanceTests();
  assert.strictEqual(greResults.length, 10, 'Expected exactly 10 GRE acceptance tests');
  for (const r of greResults) {
    assert.strictEqual(r.passed, true, `GRE ${r.testId} (${r.name}) failed: ${r.details}`);
    passedChecks += 1;
    console.log(`  [PASS] ${r.testId}: ${r.name}`);
  }

  console.log('\n=== 2. GRE LIVE-MODE NON-LEAKAGE ===');
  await check('Empty live assessment produces Insufficient assessment data (never ACME demo score)', () => {
    const emptyLive = buildEmptyLiveAssessment('org-live-uuid', 'Live Tenant Corp', 'live-tenant');
    const evalLive = evaluateGramAssessment(emptyLive, DEFAULT_METHODOLOGY_CONFIG, 'ENTERPRISE');
    assert.strictEqual(evalLive.griScore, null);
    assert.strictEqual(evalLive.isInsufficientData, true);
    assert.strictEqual(evalLive.maturityTier, 'Insufficient assessment data');
  });

  console.log('\n=== 3. DEMO MODE HARDENING ===');
  const origNodeEnv = process.env.NODE_ENV;
  const origAllowDemo = process.env.ALLOW_DEMO_MODE;

  await check('Demo mode disabled when ALLOW_DEMO_MODE is unset', async () => {
    delete process.env.ALLOW_DEMO_MODE;
    process.env.NODE_ENV = 'development';
    assert.strictEqual(isDemoModeEnabled(), false);

    const mw = createResolveServerAuthMiddleware();
    const req: any = { headers: { 'x-grimsky-demo-mode': 'true' } };
    const { res, state } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(state.statusCode, 401);
    assert.strictEqual(state.body.code, 'DEMO_MODE_DISABLED');
  });

  await check('Demo mode strictly rejected in production even if ALLOW_DEMO_MODE=true', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ALLOW_DEMO_MODE = 'true';
    assert.strictEqual(isDemoModeEnabled(), false);

    const mw = createResolveServerAuthMiddleware();
    const req: any = { headers: { 'x-grimsky-demo-mode': 'true' } };
    const { res, state } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(state.statusCode, 401);
    assert.strictEqual(state.body.code, 'DEMO_MODE_DISABLED');
  });

  await check('Demo mode rejects non-fixture x-organization-id with HTTP 403', async () => {
    process.env.NODE_ENV = 'development';
    process.env.ALLOW_DEMO_MODE = 'true';
    assert.strictEqual(isDemoModeEnabled(), true);

    const mw = createResolveServerAuthMiddleware();
    const req: any = {
      headers: {
        'x-grimsky-demo-mode': 'true',
        'x-organization-id': 'org-live-customer-999',
      },
    };
    const { res, state } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(state.statusCode, 403);
    assert.strictEqual(state.body.code, 'DEMO_ORG_OUT_OF_BOUNDS');
  });

  await check('Demo session gets userSupabaseClient=null and cannot obtain privileged admin client', async () => {
    process.env.NODE_ENV = 'development';
    process.env.ALLOW_DEMO_MODE = 'true';
    const mw = createResolveServerAuthMiddleware();
    const req: any = {
      headers: {
        'x-grimsky-demo-mode': 'true',
        'x-organization-id': ORGANIZATIONS[0].id,
      },
    };
    const { res } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.strictEqual(req.grimskyAuth.authMode, 'ISOLATED_DEMO');
    assert.strictEqual(req.userSupabaseClient, null);
    assert.strictEqual(getPrivilegedSupabaseAdminClient(req.grimskyAuth), null);
  });

  // Restore env
  if (origNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = origNodeEnv;
  if (origAllowDemo === undefined) delete process.env.ALLOW_DEMO_MODE;
  else process.env.ALLOW_DEMO_MODE = origAllowDemo;

  console.log('\n=== 4. LIVE AUTH FAIL-CLOSED & UNIVERSAL access_expires_at ===');
  const validLiveToken = makeFakeJwt({ sub: 'auth-u1', aud: 'authenticated', aal: 'aal2' });

  await check('Unexpected DB error on user_profiles fails closed with HTTP 503', async () => {
    const mw = createResolveServerAuthMiddleware({
      verifyToken: async () => ({ user: { id: 'auth-u1', email: 'u@corp.com' }, error: null }),
      createScopedDb: () =>
        createFakeSupabaseClient({
          user_profiles: () => ({ data: null, error: { code: '57P01', message: 'connection terminated' } }),
        }),
    });
    const req: any = { headers: { authorization: `Bearer ${validLiveToken}` } };
    const { res, state } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, false);
    assert.strictEqual(state.statusCode, 503);
    assert.strictEqual(state.body.code, 'AUTHORIZATION_LOOKUP_FAILED');
  });

  await check('Expired OWNER membership (access_expires_at in past) yields ZERO org access', async () => {
    const mw = createResolveServerAuthMiddleware({
      verifyToken: async () => ({ user: { id: 'auth-u1', email: 'expired.owner@corp.com' }, error: null }),
      createScopedDb: () =>
        createFakeSupabaseClient({
          user_profiles: () => ({
            data: {
              id: 'prof-1',
              full_name: 'Expired Owner',
              account_status: 'ACTIVE',
              is_platform_admin: false,
              is_grimsky_advisor: false,
            },
            error: null,
          }),
          organization_memberships: () => ({
            data: [
              {
                organization_id: 'org-1',
                role_id: 'role-owner',
                role: 'OWNER',
                status: 'ACTIVE',
                revoked_at: null,
                access_expires_at: new Date(Date.now() - 60000).toISOString(),
              },
            ],
            error: null,
          }),
          audit_firm_memberships: () => ({ data: [], error: null }),
          audit_engagement_members: () => ({ data: [], error: null }),
        }),
    });
    const req: any = { headers: { authorization: `Bearer ${validLiveToken}` } };
    const { res } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.deepStrictEqual(req.grimskyAuth.authorizedOrganizationIds, []);
    assert.strictEqual(req.grimskyAuth.organizationId, '');
    assert.deepStrictEqual(req.grimskyAuth.permissions, []);
  });

  await check('Uninitialized schema (42P01) never echoes untrusted x-organization-id', async () => {
    const mw = createResolveServerAuthMiddleware({
      verifyToken: async () => ({ user: { id: 'auth-u1', email: 'u@corp.com' }, error: null }),
      createScopedDb: () =>
        createFakeSupabaseClient({
          user_profiles: () => ({ data: null, error: { code: '42P01', message: 'relation "public.user_profiles" does not exist' } }),
        }),
    });
    const req: any = {
      headers: {
        authorization: `Bearer ${validLiveToken}`,
        'x-organization-id': 'org-forged-123',
      },
    };
    const { res } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.strictEqual(req.grimskyAuth.schemaInitialized, false);
    assert.strictEqual(req.grimskyAuth.organizationId, '');
    assert.deepStrictEqual(req.grimskyAuth.authorizedOrganizationIds, []);
    assert.deepStrictEqual(req.grimskyAuth.permissions, []);
  });

  await check('Active live membership loads permissions directly from DB role_permissions', async () => {
    const mw = createResolveServerAuthMiddleware({
      verifyToken: async () => ({ user: { id: 'auth-u2', email: 'ia@corp.com' }, error: null }),
      createScopedDb: () =>
        createFakeSupabaseClient({
          user_profiles: () => ({
            data: {
              id: 'prof-ia',
              full_name: 'Internal Auditor',
              account_status: 'ACTIVE',
              is_platform_admin: false,
              is_grimsky_advisor: false,
            },
            error: null,
          }),
          organization_memberships: () => ({
            data: [
              {
                organization_id: 'org-live-1',
                role_id: 'role-ia',
                role: 'INTERNAL_AUDITOR',
                status: 'ACTIVE',
                revoked_at: null,
                access_expires_at: null,
                organizations: { id: 'org-live-1', is_active: true, tenants: { status: 'ACTIVE' }, clients: { status: 'ACTIVE' } },
              },
            ],
            error: null,
          }),
          role_permissions: () => ({
            data: [
              { role_id: 'role-ia', permissions: { code: 'internal_audit.test' } },
              { role_id: 'role-ia', permissions: { code: 'controls.read' } },
            ],
            error: null,
          }),
          audit_firm_memberships: () => ({ data: [], error: null }),
          audit_engagement_members: () => ({ data: [], error: null }),
        }),
    });
    const req: any = {
      headers: {
        authorization: `Bearer ${validLiveToken}`,
        'x-organization-id': 'org-live-1',
      },
    };
    const { res } = createMockRes();
    let nextCalled = false;
    await mw(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.strictEqual(req.grimskyAuth.effectiveRole, 'INTERNAL_AUDITOR');
    assert.deepStrictEqual(req.grimskyAuth.permissions, ['internal_audit.test', 'controls.read']);
    assert.strictEqual(req.grimskyAuth.permissions.includes('controls.write'), false);
  });

  await check('Client authAuthorizationService fails closed on DB error & blocks expired EDITOR role', async () => {
    const fakeSession: any = {
      user: { id: 'auth-u3', email: 'ed@corp.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
    };

    // Fail-closed test on memberships query error
    const errClient = createFakeSupabaseClient({
      user_profiles: () => ({
        data: {
          id: 'prof-3',
          auth_user_id: 'auth-u3',
          email: 'ed@corp.com',
          full_name: 'Editor',
          account_status: 'ACTIVE',
          is_grimsky_advisor: false,
          is_platform_admin: false,
          mfa_enabled: false,
        },
        error: null,
      }),
      organization_memberships: () => ({
        data: null,
        error: { code: '50000', message: 'unexpected db timeout' },
      }),
    });
    let threw = false;
    try {
      await resolveUserAuthorizationPipeline(errClient, fakeSession);
    } catch (e: any) {
      threw = e.message.includes('Unable to verify organization memberships');
    }
    assert.strictEqual(threw, true, 'Expected resolveUserAuthorizationPipeline to fail closed');

    // Expired EDITOR role must yield 0 workspaces
    const expClient = createFakeSupabaseClient({
      user_profiles: () => ({
        data: {
          id: 'prof-3',
          auth_user_id: 'auth-u3',
          email: 'ed@corp.com',
          full_name: 'Expired Editor',
          account_status: 'ACTIVE',
          is_grimsky_advisor: false,
          is_platform_admin: false,
          mfa_enabled: false,
        },
        error: null,
      }),
      organization_memberships: () => ({
        data: [
          {
            id: 'm1',
            organization_id: 'org-1',
            role_id: 'r-ed',
            role: 'EDITOR',
            status: 'ACTIVE',
            revoked_at: null,
            access_expires_at: new Date(Date.now() - 5000).toISOString(),
            organizations: {
              id: 'org-1',
              slug: 'org-1',
              name: 'Org 1',
              is_active: true,
              client_id: 'c1',
              tenant_id: 't1',
              clients: { id: 'c1', legal_name: 'Client 1', status: 'ACTIVE' },
              tenants: { id: 't1', tenant_key: 't1', display_name: 'T1', status: 'ACTIVE' },
            },
          },
        ],
        error: null,
      }),
      role_permissions: () => ({ data: [], error: null }),
      module_entitlements: () => ({ data: [], error: null }),
    });
    const resExp = await resolveUserAuthorizationPipeline(expClient, fakeSession);
    assert.strictEqual(resExp.workspaces.length, 0);
  });

  console.log('\n=== 5. LIVE-MODE NON-FALLBACK (HTTP 503) ===');
  await check('guardLiveSupabaseNotConfigured halts LIVE_SUPABASE with HTTP 503', () => {
    const req: any = {
      grimskyAuth: { authMode: 'LIVE_SUPABASE', schemaInitialized: false },
    };
    const { res, state } = createMockRes();
    const blocked = guardLiveSupabaseNotConfigured(req as GrimskyAuthenticatedRequest, res, {
      domain: 'organization_controls',
      requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
    });
    assert.strictEqual(blocked, true);
    assert.strictEqual(state.statusCode, 503);
    assert.strictEqual(state.body.code, 'DATABASE_NOT_INITIALIZED');
  });

  await check('SupabaseOrganizationRepository throws 503 DATABASE_NOT_INITIALIZED on 42P01', async () => {
    const db = createFakeSupabaseClient({
      organizations: () => ({ data: null, error: { code: '42P01', message: 'relation "public.organizations" does not exist' } }),
    });
    const repo = new SupabaseOrganizationRepository(db);
    let caught: any = null;
    try {
      await repo.listAuthorizedOrganizations({ isPlatformAdmin: true, authorizedOrganizationIds: [] } as any);
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof LivePersistenceUnavailableError);
    assert.strictEqual(caught.statusCode, 503);
    assert.strictEqual(caught.code, 'DATABASE_NOT_INITIALIZED');
  });

  await check('SupabaseAssessmentAssemblyRepository throws 503 DATABASE_NOT_INITIALIZED on 42P01', async () => {
    const db = createFakeSupabaseClient({
      assessment_instances: () => ({ data: null, error: { code: '42P01', message: 'does not exist' } }),
    });
    const repo = new SupabaseAssessmentAssemblyRepository(db);
    let caught: any = null;
    try {
      await repo.loadAssessmentInputs('org-1');
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof LivePersistenceUnavailableError);
    assert.strictEqual(caught.code, 'DATABASE_NOT_INITIALIZED');
  });

  console.log('\n=== 6. IAM PERSISTENCE & HONEST DELIVERY TRACKING ===');
  const fakeAdminAuth: any = {
    authMode: 'LIVE_SUPABASE',
    authenticated: true,
    authUserId: 'auth-admin',
    userProfileId: 'prof-admin',
    email: 'admin@corp.com',
    fullName: 'Org Owner',
    isPlatformAdmin: false,
    effectiveRole: 'OWNER',
    organizationId: 'org-live-1',
    authorizedOrganizationIds: ['org-live-1'],
  };

  await check('SupabaseIamRepository NEVER calls Admin API if public.user_invitations is missing (42P01)', async () => {
    let dispatcherCalls = 0;
    const db = createFakeSupabaseClient({
      organizations: () => ({ data: { id: 'org-live-1', tenant_id: 'ten-1', name: 'Live Org' }, error: null }),
      user_invitations: () => ({ data: null, error: { code: '42P01', message: 'relation "public.user_invitations" does not exist' } }),
    });
    const repo = new SupabaseIamRepository(db);
    let caught: any = null;
    try {
      await repo.createInvitation(
        fakeAdminAuth,
        {
          targetEmail: 'new.user@corp.com',
          organizationId: 'org-live-1',
          organizationName: 'Live Org',
          proposedRole: 'EDITOR',
          expiresInDays: 7,
        },
        {
          inviteUserByEmail: async () => {
            dispatcherCalls += 1;
            return { error: null };
          },
        }
      );
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof LivePersistenceUnavailableError);
    assert.strictEqual(dispatcherCalls, 0, 'Admin API must NEVER be invoked when DB insert fails');
  });

  await check('SupabaseIamRepository records EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED honestly', async () => {
    const recordedUpdates: any[] = [];
    const db = createFakeSupabaseClient({
      organizations: () => ({ data: { id: 'org-live-1', tenant_id: 'ten-1', name: 'Live Org' }, error: null }),
      user_invitations: (op, payload) => {
        if (op === 'insert') {
          return {
            data: {
              id: 'inv-uuid-1',
              tenant_id: 'ten-1',
              organization_id: 'org-live-1',
              target_email: payload.target_email,
              proposed_role: payload.proposed_role,
              invited_by_user_id: payload.invited_by_user_id,
              status: 'PENDING',
              delivery_status: payload.delivery_status,
              delivery_attempts: 0,
              expires_at: payload.expires_at,
              created_at: new Date().toISOString(),
            },
            error: null,
          };
        }
        if (op === 'update') {
          recordedUpdates.push(payload);
          return { data: null, error: null };
        }
        return { data: null, error: null };
      },
      auth_security_events: () => ({ data: null, error: null }),
    });
    const repo = new SupabaseIamRepository(db);
    const out = await repo.createInvitation(
      fakeAdminAuth,
      {
        targetEmail: 'existing.user@corp.com',
        organizationId: 'org-live-1',
        organizationName: 'Live Org',
        proposedRole: 'EDITOR',
        expiresInDays: 7,
      },
      {
        inviteUserByEmail: async () => ({
          error: { message: 'A user with this email address has already been registered' },
        }),
      }
    );
    assert.strictEqual(out.emailDispatchStatus, 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED');
    assert.strictEqual(out.invitation.deliveryStatus, 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED');
    assert.strictEqual(out.invitation.deliveryAttempts, 1);
    assert.strictEqual(recordedUpdates[0].delivery_status, 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED');
  });

  await check('DemoIamRepository NEVER invokes live email dispatcher', async () => {
    let dispatcherCalls = 0;
    const demoRepo = new DemoIamRepository();
    const out = await demoRepo.createInvitation(
      { ...fakeAdminAuth, authMode: 'ISOLATED_DEMO' },
      {
        targetEmail: 'demo.invite@example.invalid',
        organizationId: ORGANIZATIONS[0].id,
        organizationName: ORGANIZATIONS[0].name,
        proposedRole: 'EDITOR',
        expiresInDays: 7,
      },
      {
        inviteUserByEmail: async () => {
          dispatcherCalls += 1;
          return { error: null };
        },
      }
    );
    assert.strictEqual(dispatcherCalls, 0);
    assert.strictEqual(out.emailDispatchStatus, 'DEMO_SIMULATED_ONLY');
  });

  console.log(`\nALL ${passedChecks} BEHAVIORAL VERIFICATION CHECKS PASSED!\n`);
}

runAll().catch((err) => {
  console.error('\nBEHAVIORAL VERIFICATION FAILED:', err);
  process.exit(1);
});
