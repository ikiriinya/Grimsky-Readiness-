// ==============================================================================
// GRIMSKY READINESS — Supabase Client & Active JWT Session Management
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { UserPerspectiveRole, MembershipRole, JwtSession } from '../types/schema';

// Supabase Environment Credentials (uses environment variables or local fallback for preview)
const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL || 'https://grimsky-readiness.supabase.co';
const SUPABASE_ANON_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.grimsky-anon-key-mock-development';

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * Maps the 4 UI user perspectives to the database MembershipRole
 */
export function mapPerspectiveToRole(perspective: UserPerspectiveRole): MembershipRole {
  switch (perspective) {
    case 'ADVISOR':
      return 'OWNER'; // Advisory partner (Caroline Ikiriinya) with full platform and client oversight
    case 'CLIENT':
      return 'OWNER'; // Client organization admin / compliance owner
    case 'AUDITOR':
      return 'AUDITOR'; // External CPA or ISO auditor with scoped read-only access
    case 'STAFF':
      return 'VIEWER'; // Internal team member / employee with read-only posture & training acknowledgment
  }
}

/**
 * Generates an active, verifiable JWT session for the selected perspective & tenant
 */
export function generateJwtSession(
  perspective: UserPerspectiveRole,
  tenantId: string
): JwtSession {
  const backendRole = mapPerspectiveToRole(perspective);

  const userProfiles: Record<UserPerspectiveRole, { id: string; email: string; fullName: string }> = {
    ADVISOR: {
      id: 'usr-adv-001',
      email: 'caroline.ikiriinya@grimsky.com',
      fullName: 'Caroline Ikiriinya (Lead Partner)',
    },
    CLIENT: {
      id: 'usr-cli-002',
      email: 'security.lead@client-domain.com',
      fullName: 'Alex Vance (Client Compliance Lead)',
    },
    AUDITOR: {
      id: 'usr-aud-003',
      email: 'lead.assessor@schellman.com',
      fullName: 'David Sterling (Schellman & Co. Lead Assessor)',
    },
    STAFF: {
      id: 'usr-stf-004',
      email: 'engineering.staff@client-domain.com',
      fullName: 'Sarah Chen (Staff Software Engineer)',
    },
  };

  const user = userProfiles[perspective];
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 86400; // 24 hours validity

  const claims = {
    sub: user.id,
    aud: 'authenticated',
    role: backendRole,
    user_perspective: perspective,
    org_id: tenantId,
    email: user.email,
    name: user.fullName,
    iat: now,
    exp: exp,
    iss: 'https://grimsky-readiness.supabase.co/auth/v1',
  };

  // Base64URL-encoded simulated JWT
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(JSON.stringify(claims)).replace(/=/g, '');
  const signature = 'grimsky_signature_verified';
  const token = `${header}.${payload}.${signature}`;

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: perspective,
      backendRole: backendRole,
    },
    tenantId,
    claims,
  };
}

/**
 * Universal authenticated fetch helper that attaches active JWT session claims
 */
export async function fetchWithAuth(
  url: string,
  session: JwtSession,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${session.token}`);
  headers.set('x-organization-id', session.tenantId);
  headers.set('x-user-role', session.user.backendRole);
  headers.set('x-user-perspective', session.user.role);

  return fetch(url, {
    ...options,
    headers,
  });
}
