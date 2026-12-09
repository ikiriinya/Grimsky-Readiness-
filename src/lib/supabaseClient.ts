// ==============================================================================
// GRIMSKY READINESS — Shared Browser Supabase Auth Client & Isolated Demo Helper
// Founder & Lead Architect: Caroline Ikiriinya
//
// Security Design Rules:
// - Single shared @supabase/supabase-js browser client (PKCE flow, auto-refresh).
// - Never hardcodes fake Supabase URLs or mock API keys as live credentials.
// - Strictly blocks service_role / sb_secret_ keys in browser code.
// - Live authenticated API calls send ONLY the real Supabase Bearer access token
//   and selected workspace ID hint (authorization is resolved server-side from
//   verified tokens and database records, never client role headers).
// - Demonstration authentication is strictly isolated to explicit development
//   preview mode and tagged `aud: 'demonstration'`.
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
 * Initializes the single shared browser @supabase/supabase-js client strictly from
 * verified public config (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY).
 * Uses PKCE flow for secure email callbacks, invitations, and password recovery.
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
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'grimsky-readiness-auth',
      },
    });
    configuredProjectHost = parsed.host;
  }

  return browserSupabaseClient;
}

// Optional immediate initialization if explicit public Vite build-time vars exist
const buildTimeUrl = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const buildTimePublishableKey = (
  (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (import.meta as any).env?.VITE_SUPABASE_ANON_KEY
) as string | undefined;

export const supabase: SupabaseClient | null = initializeBrowserSupabaseClient(
  buildTimeUrl,
  buildTimePublishableKey
);

export function getSupabaseClient(): SupabaseClient | null {
  return browserSupabaseClient;
}

export function getConfiguredSupabaseHost(): string | null {
  return configuredProjectHost;
}

let hydrationPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Safely hydrates the single shared browser Supabase client from the server's
 * public config endpoint (returns ONLY public HTTPS URL + publishable key).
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
 * Isolated Development Demonstration Mode helper ONLY.
 * Never used when a live Supabase session is active.
 */
export function mapPerspectiveToRole(perspective: UserPerspectiveRole): MembershipRole {
  switch (perspective) {
    case 'ADVISOR':
      return 'OWNER';
    case 'CLIENT':
      return 'OWNER';
    case 'AUDITOR':
      return 'AUDITOR';
    case 'STAFF':
      return 'VIEWER';
  }
}

export function generateIsolatedDemoSession(
  perspective: UserPerspectiveRole,
  tenantId: string
): JwtSession {
  const backendRole = mapPerspectiveToRole(perspective);

  const userProfiles: Record<UserPerspectiveRole, { id: string; email: string; fullName: string }> = {
    ADVISOR: {
      id: 'demo-adv-001',
      email: 'advisor.preview@grimsky-demo.invalid',
      fullName: 'Caroline Ikiriinya (Demo Advisor Preview)',
    },
    CLIENT: {
      id: 'demo-cli-002',
      email: 'client.admin@grimsky-demo.invalid',
      fullName: 'Alex Vance (Demo Client Admin)',
    },
    AUDITOR: {
      id: 'demo-aud-003',
      email: 'auditor.preview@grimsky-demo.invalid',
      fullName: 'David Sterling (Demo External Auditor)',
    },
    STAFF: {
      id: 'demo-stf-004',
      email: 'staff.preview@grimsky-demo.invalid',
      fullName: 'Sarah Chen (Demo Staff Viewer)',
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
    iss: 'grimsky-readiness-isolated-demo-mode',
  };

  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(JSON.stringify(claims)).replace(/=/g, '');
  const signature = 'isolated_demo_non_live';
  const token = `${header}.${payload}.${signature}`;

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: perspective,
      backendRole,
    },
    tenantId,
    claims,
  };
}

// Legacy alias kept for compatibility with isolated demo utilities
export const generateJwtSession = generateIsolatedDemoSession;

/**
 * Authenticated fetch helper:
 * - In LIVE_SUPABASE mode: sends ONLY the real Supabase Bearer access token and
 *   active organization ID hint (never sends client-claimed role headers).
 * - In ISOLATED_DEMO mode: marks request explicitly with `x-grimsky-demo-mode: true`.
 */
export async function fetchWithAuth(
  url: string,
  session: JwtSession,
  options: RequestInit = {},
  authMode: 'LIVE_SUPABASE' | 'ISOLATED_DEMO' = 'LIVE_SUPABASE'
): Promise<Response> {
  const headers = new Headers(options.headers || {});
  if (session.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }
  if (session.tenantId) {
    headers.set('x-organization-id', session.tenantId);
  }

  if (authMode === 'ISOLATED_DEMO') {
    headers.set('x-grimsky-demo-mode', 'true');
    headers.set('x-user-role', session.user.backendRole);
    headers.set('x-user-perspective', session.user.role);
  }

  return fetch(url, {
    ...options,
    headers,
  });
}
