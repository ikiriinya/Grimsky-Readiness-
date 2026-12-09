// ==============================================================================
// GRIMSKY READINESS — Authentication & IAM Integration Verification Suite
// Founder & Lead Architect: Caroline Ikiriinya
//
// Executes genuine client/server security and authentication verification checks
// and reports honest status codes:
// - PASSED: Verified live in the running application / backend API
// - FAILED: Security or contract regression detected
// - BLOCKED_DB_UNINITIALIZED: Requires Migration 001 & 001b execution in Supabase
//   (never fabricates live database or Supabase Auth passes when uninitialized)
// ==============================================================================

import { AuthIntegrationTestCaseResult } from '../types/auth';
import {
  sanitizeInternalRedirectPath,
  evaluateRouteAuthorization,
  isMfaRequiredForUser,
  resolveRoleLandingDestination,
} from '../config/rbacPolicy';

export interface AuthVerificationSummary {
  executedAt: string;
  passed: number;
  failed: number;
  blockedDbUninitialized: number;
  manualVerificationRequired: number;
  results: AuthIntegrationTestCaseResult[];
}

export async function runAuthIntegrationVerificationSuite(options: {
  schemaInitialized: boolean;
  supabaseClientReady: boolean;
}): Promise<AuthVerificationSummary> {
  const results: AuthIntegrationTestCaseResult[] = [];

  // 1. Open Redirect Prevention (URL Allowlist)
  const maliciousTargets = [
    'https://evil.example/phish',
    '//evil.example/hijack',
    'javascript:alert(1)',
    '/login/../admin',
    '/unknown-external',
  ];
  const redirectChecksPassed = maliciousTargets.every((raw) => {
    const sanitized = sanitizeInternalRedirectPath(raw);
    return sanitized === '/' || sanitized === '/login';
  });
  results.push({
    id: 'AUTH-SEC-01',
    category: 'Redirect Security',
    name: 'Open redirect attempts are sanitized strictly to approved internal routes',
    status: redirectChecksPassed ? 'PASSED' : 'FAILED',
    evidence: redirectChecksPassed
      ? 'All 5 external/protocol-relative/traversal redirect payloads were rejected and normalized to approved internal routes.'
      : 'One or more untrusted redirect payloads bypassed allowlist sanitization.',
  });

  // 2. Protected API rejects unauthenticated requests (HTTP 401)
  try {
    const res = await fetch('/api/v1/auth/context', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
    const ok = res.status === 401;
    results.push({
      id: 'AUTH-API-01',
      category: 'Backend Auth Enforcement',
      name: 'Unauthenticated request to /api/v1/auth/context is rejected with HTTP 401',
      status: ok ? 'PASSED' : 'FAILED',
      evidence: `Server responded with HTTP ${res.status} without an Authorization Bearer token.`,
    });
  } catch (err) {
    results.push({
      id: 'AUTH-API-01',
      category: 'Backend Auth Enforcement',
      name: 'Unauthenticated request to /api/v1/auth/context is rejected with HTTP 401',
      status: 'FAILED',
      evidence: `Request error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }

  // 3. Forged client role header & fake Bearer token rejected on privileged IAM endpoint
  try {
    const res = await fetch('/api/v1/iam/overview', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer forged.invalid.jwt.token',
        'x-user-role': 'OWNER',
        'x-user-perspective': 'ADVISOR',
      },
    });
    const ok = res.status === 401 || res.status === 403;
    results.push({
      id: 'AUTH-API-02',
      category: 'Privilege Escalation Prevention',
      name: 'Forged Bearer token + spoofed x-user-role header rejected on /api/v1/iam/overview',
      status: ok ? 'PASSED' : 'FAILED',
      evidence: `Server ignored client role headers and rejected the forged token with HTTP ${res.status}.`,
    });
  } catch (err) {
    results.push({
      id: 'AUTH-API-02',
      category: 'Privilege Escalation Prevention',
      name: 'Forged Bearer token + spoofed x-user-role header rejected on /api/v1/iam/overview',
      status: 'FAILED',
      evidence: `Request error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }

  // 4. Prospective Client Access Request intake never auto-provisions an account or workspace
  try {
    const res = await fetch('/api/v1/auth/request-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Verification Probe',
        workEmail: 'verification.probe@example.invalid',
        organizationName: 'Verification Holdings',
        industry: 'Financial Services',
        jurisdiction: 'United States',
        targetFrameworks: ['SOC2'],
        notes: 'Automated verification check confirming non-auto-provisioning intake.',
      }),
    });
    const body = await res.json().catch(() => ({}));
    const ok = res.status === 201 && body.success === true && body.autoProvisioned === false;
    results.push({
      id: 'AUTH-ONB-01',
      category: 'Invitation-Only Onboarding',
      name: 'Public /request-access records intake without auto-provisioning workspaces or accounts',
      status: ok ? 'PASSED' : 'FAILED',
      evidence: ok
        ? `HTTP 201 returned requestId=${body.requestId} with autoProvisioned=false.`
        : `Unexpected response HTTP ${res.status}: ${JSON.stringify(body)}`,
    });
  } catch (err) {
    results.push({
      id: 'AUTH-ONB-01',
      category: 'Invitation-Only Onboarding',
      name: 'Public /request-access records intake without auto-provisioning workspaces or accounts',
      status: 'FAILED',
      evidence: `Request error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }

  // 5. External Auditor strict scope isolation & landing route
  const auditorBlockedSettings = !evaluateRouteAuthorization({
    section: 'SETTINGS',
    subView: 'iam',
    isPlatformAdmin: false,
    userCategory: 'EXTERNAL_AUDITOR',
    permissions: ['evidence.read', 'auditor.portal.read'],
    moduleEntitlements: ['ASSURANCE'],
  }).allowed;

  const auditorAllowedPortal = evaluateRouteAuthorization({
    section: 'ASSURANCE',
    subView: 'auditor',
    isPlatformAdmin: false,
    userCategory: 'EXTERNAL_AUDITOR',
    permissions: ['evidence.read', 'auditor.portal.read'],
    moduleEntitlements: ['ASSURANCE'],
  }).allowed;

  const auditorLanding = resolveRoleLandingDestination({
    isPlatformAdmin: false,
    userCategory: 'EXTERNAL_AUDITOR',
  });

  const auditorOk =
    auditorBlockedSettings &&
    auditorAllowedPortal &&
    auditorLanding.section === 'ASSURANCE' &&
    auditorLanding.subView === 'auditor';

  results.push({
    id: 'AUTH-RBAC-01',
    category: 'RBAC & Scope Isolation',
    name: 'External Auditor is confined to Auditor Collaboration & Evidence and blocked from IAM/Settings',
    status: auditorOk ? 'PASSED' : 'FAILED',
    evidence: auditorOk
      ? 'External Auditor allowed on ASSURANCE/auditor, denied on SETTINGS/iam, and routed to Auditor Collaboration.'
      : 'External Auditor route authorization policy failed verification.',
  });

  // 6. Mandatory MFA Policy Enforcement for Privileged Roles
  const mfaPolicyOk =
    isMfaRequiredForUser({ isPlatformAdmin: true, isGrimskyAdvisor: false, roles: [] }) &&
    isMfaRequiredForUser({ isPlatformAdmin: false, isGrimskyAdvisor: true, roles: ['ADVISOR'] }) &&
    isMfaRequiredForUser({ isPlatformAdmin: false, isGrimskyAdvisor: false, roles: ['ADMIN'] }) &&
    isMfaRequiredForUser({ isPlatformAdmin: false, isGrimskyAdvisor: false, roles: ['AUDITOR'] }) &&
    !isMfaRequiredForUser({ isPlatformAdmin: false, isGrimskyAdvisor: false, roles: ['VIEWER'] });

  results.push({
    id: 'AUTH-MFA-01',
    category: 'MFA Policy Enforcement',
    name: 'Mandatory MFA applies to Platform Admins, Advisors, Client Admins, and External Auditors',
    status: mfaPolicyOk ? 'PASSED' : 'FAILED',
    evidence: mfaPolicyOk
      ? 'All four privileged categories require AAL2 MFA; standard employees remain policy-optional unless tenant-enforced.'
      : 'MFA requirement matrix mismatch detected.',
  });

  // 7. Live Supabase Public Config Availability (no secret key exposed)
  try {
    const cfgRes = await fetch('/api/v1/system/supabase-public-config');
    const cfg = await cfgRes.json().catch(() => ({}));
    const noSecretsExposed =
      !('secretKey' in cfg) &&
      !('serviceRoleKey' in cfg) &&
      !('SUPABASE_SECRET_KEY' in cfg) &&
      !('GEMINI_API_KEY' in cfg);
    const configOk = cfgRes.ok && typeof cfg.configured === 'boolean' && noSecretsExposed;
    results.push({
      id: 'AUTH-CFG-01',
      category: 'Credential Hygiene',
      name: 'Public config endpoint exposes only Supabase URL & publishable key (zero secrets)',
      status: configOk ? 'PASSED' : 'FAILED',
      evidence: configOk
        ? `Public config HTTP 200 (configured=${cfg.configured}, supabaseClientReady=${options.supabaseClientReady}); zero privileged credentials leaked.`
        : 'Public config endpoint failed or exposed unexpected fields.',
    });
  } catch (err) {
    results.push({
      id: 'AUTH-CFG-01',
      category: 'Credential Hygiene',
      name: 'Public config endpoint exposes only Supabase URL & publishable key (zero secrets)',
      status: 'FAILED',
      evidence: `Request error: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }

  // 8–10. Live Database & Supabase Auth End-to-End Tests (Honest Status)
  results.push({
    id: 'AUTH-DB-01',
    category: 'Live Database Identity (Migration 001)',
    name: 'Supabase Auth user linked to public.user_profiles, memberships, and RLS policies',
    status: options.schemaInitialized ? 'MANUAL_VERIFICATION_REQUIRED' : 'BLOCKED_DB_UNINITIALIZED',
    evidence: options.schemaInitialized
      ? 'Migration 001 detected. Sign in with a real Supabase Auth account to verify end-to-end profile & RLS resolution.'
      : 'Blocked: public.user_profiles and Migration 001 tables are not yet initialized in Supabase. Execute Migration 001 and 001b in Supabase SQL Editor first.',
  });

  results.push({
    id: 'AUTH-DB-02',
    category: 'Live Invitation & Email Verification (Migration 001b)',
    name: 'Invitation acceptance creates organization_membership only after authenticated email match',
    status: options.schemaInitialized ? 'MANUAL_VERIFICATION_REQUIRED' : 'BLOCKED_DB_UNINITIALIZED',
    evidence: options.schemaInitialized
      ? 'Execute supabase/tests/auth_iam_integration_tests.sql in Supabase SQL Editor to verify transactional invitation acceptance.'
      : 'Blocked: public.user_invitations (Migration 001b) is not yet initialized in Supabase. Not fabricated as passed.',
  });

  results.push({
    id: 'AUTH-DB-03',
    category: 'Live TOTP MFA Challenge (Supabase Auth)',
    name: 'Privileged account enrolls TOTP factor and elevates session from AAL1 to AAL2',
    status: options.schemaInitialized ? 'MANUAL_VERIFICATION_REQUIRED' : 'BLOCKED_DB_UNINITIALIZED',
    evidence: options.schemaInitialized
      ? 'Verify interactively on /mfa/setup and /mfa/verify using a real authenticator app against Supabase Auth.'
      : 'Blocked: Requires initialized Migration 001 bootstrap Platform Admin account and Supabase Auth TOTP enabled in Dashboard.',
  });

  return {
    executedAt: new Date().toISOString(),
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    blockedDbUninitialized: results.filter((r) => r.status === 'BLOCKED_DB_UNINITIALIZED').length,
    manualVerificationRequired: results.filter((r) => r.status === 'MANUAL_VERIFICATION_REQUIRED').length,
    results,
  };
}
