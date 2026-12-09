// ==============================================================================
// GRIMSKY READINESS — Shared Frontend Supabase Client & Demonstration Auth Helper
// Founder & Lead Architect: Caroline Ikiriinya
//
// Design Rules:
// - Never hardcodes fake Supabase URLs or mock API keys as live credentials.
// - Never accepts or exposes secret / service_role keys in frontend code.
// - Separates Demonstration Mode (prototype role-switching JWT) from real
//   Supabase client initialization.
// ==============================================================================

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { UserPerspectiveRole, MembershipRole, JwtSession } from '../types/schema';

let browserSupabaseClient: SupabaseClient | null = null;
let configuredProjectHost: string | null = null;

function isSafeBrowserPublishableKey(rawKey?: string): boolean {
  const key = (rawKey || '').trim();
  if (!key || key.includes('mock-development') || key.startsWith('sb_secret_')) {
    return false;
  }
  if (key.startsWith('sb_publishable_')) {
    return key.length >= 24;
  }
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload?.role === 'service_role') {
        return false;
      }
      return payload?.role === 'anon' || payload?.iss === 'supabase';
    } catch {
      return false;
    }
  }
  return false;
}

function isSafeHttpsSupabaseUrl(rawUrl?: string): boolean {
  try {
    const parsed = new URL((rawUrl || '').trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    );
  } catch {
    return false;
  }
}

/**
 * Initializes the shared browser @supabase/supabase-js client strictly from
 * verified public config (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY).
 * Returns null if unconfigured or if an unsafe secret key is detected.
 */
export function initializeBrowserSupabaseClient(
  url?: string,
  publishableKey?: string
): SupabaseClient | null {
  if (!isSafeHttpsSupabaseUrl(url) || !isSafeBrowserPublishableKey(publishableKey)) {
    return null;
  }
  const parsed = new URL(url!.trim());
  const normalizedUrl = `${parsed.protocol}//${parsed.host}`;

  if (!browserSupabaseClient || configuredProjectHost !== parsed.host) {
    browserSupabaseClient = createClient(normalizedUrl, publishableKey!.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    configuredProjectHost = parsed.host;
  }

  return browserSupabaseClient;
}

// Optional immediate initialization only if explicit public Vite build-time vars exist
const buildTimeUrl = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const buildTimePublishableKey = (
  (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (import.meta as any).env?.VITE_SUPABASE_ANON_KEY
) as string | undefined;

export const supabase: SupabaseClient | null = initializeBrowserSupabaseClient(
  buildTimeUrl,
  buildTimePublishableKey
);

/**
 * Returns the active browser Supabase client if initialized, or null when in
 * Demonstration Mode / unconfigured state.
 */
export function getSupabaseClient(): SupabaseClient | null {
  return browserSupabaseClient;
}

let hydrationPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Hydrates the single shared browser Supabase client using the server's validated public
 * connection config (never exposes secret keys, service-role keys, DB passwords, or Gemini API keys).
 */
export async function hydrateBrowserSupabaseClient(): Promise<SupabaseClient | null> {
  if (browserSupabaseClient) return browserSupabaseClient;
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    try {
      const response = await fetch('/api/v1/system/supabase-public-config');
      if (!response.ok) return null;
      const payload = await response.json();
      if (!payload?.configured || !payload?.url || !payload?.publishableKey) {
        return null;
      }
      return initializeBrowserSupabaseClient(payload.url, payload.publishableKey);
    } catch {
      return null;
    } finally {
      hydrationPromise = null;
    }
  })();

  return hydrationPromise;
}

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
 * Generates a Demonstration Mode prototype JWT session for the selected perspective & tenant.
 * Clearly tagged as demonstration mode (not a live Supabase Auth token).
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
  const exp = now + 86400;

  const claims = {
    sub: user.id,
    aud: 'demonstration',
    role: backendRole,
    user_perspective: perspective,
    org_id: tenantId,
    email: user.email,
    name: user.fullName,
    iat: now,
    exp: exp,
    iss: configuredProjectHost
      ? `https://${configuredProjectHost}/auth/v1`
      : 'grimsky-readiness-demonstration-mode',
  };

  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(JSON.stringify(claims)).replace(/=/g, '');
  const signature = 'grimsky_demonstration_signature';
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
 * Universal authenticated fetch helper that attaches active session headers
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
