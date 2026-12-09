// ==============================================================================
// GRIMSKY READINESS — Centralized Authenticated Organization & Session Context
// Founder & Lead Architect: Caroline Ikiriinya
//
// Manages:
// - Real Supabase Auth sessions (email/password, callback, restoration, logout,
//   session expiration handling, MFA enrollment/verification state)
// - 10-step post-authentication authorization resolution against Migration 001
// - Centralized AuthorizedOrganizationContext & workspace switching with clean
//   in-flight request cancellation and zero cross-organization data leakage
// - Explicitly isolated Development Demonstration Mode (never active during live
//   Supabase sessions and never granting live database privileges)
// ==============================================================================

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  UserPerspectiveRole,
  MembershipRole,
  JwtSession,
  Organization,
} from '../types/schema';
import {
  AuthLifecycleStatus,
  AuthorizedOrganizationContext,
  AuthorizedWorkspace,
  AuthRuntimeMode,
  GrimskyUserProfile,
  LandingDestination,
  MfaSessionState,
} from '../types/auth';
import { ORGANIZATIONS } from '../data/complianceData';
import {
  generateIsolatedDemoSession,
  fetchWithAuth,
  hydrateBrowserSupabaseClient,
  getSupabaseClient,
} from '../lib/supabaseClient';
import { resolveUserAuthorizationPipeline } from '../services/authAuthorizationService';
import {
  resolveRoleLandingDestination,
  ROLE_PERMISSION_MATRIX,
} from '../config/rbacPolicy';

const DEMO_MODE_STORAGE_KEY = 'grimsky_isolated_demo_mode';
const ACTIVE_WORKSPACE_STORAGE_KEY = 'grimsky_active_workspace_key';

interface AuthSessionContextType {
  // Enterprise Auth & IAM Context
  authMode: AuthRuntimeMode;
  lifecycleStatus: AuthLifecycleStatus;
  schemaInitialized: boolean;
  schemaMessage: string | null;
  suspensionReason: string | null;
  sessionExpiredNotice: string | null;
  supabaseUser: User | null;
  supabaseSession: Session | null;
  userProfile: GrimskyUserProfile | null;
  mfaState: MfaSessionState;
  authorizedWorkspaces: AuthorizedWorkspace[];
  activeWorkspace: AuthorizedWorkspace | null;
  authOrgContext: AuthorizedOrganizationContext | null;
  recommendedLanding: LandingDestination | null;
  workspaceGeneration: number;
  supabaseClientReady: boolean;

  // Authentication Actions
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: (reason?: string) => Promise<void>;
  refreshAuthorizationContext: () => Promise<void>;
  selectAuthorizedWorkspace: (workspaceKey: string) => void;
  enterIsolatedDemoMode: () => void;
  exitIsolatedDemoMode: () => void;

  // Backward-compatible workspace properties for existing 5 modules
  perspective: UserPerspectiveRole;
  backendRole: MembershipRole;
  session: JwtSession;
  currentOrg: Organization;
  organizations: Organization[];
  switchPerspective: (role: UserPerspectiveRole) => void;
  switchOrg: (org: Organization) => void;
  fetchApi: (endpoint: string, options?: RequestInit) => Promise<Response>;
}

const AuthSessionContext = createContext<AuthSessionContextType | undefined>(undefined);

function mapWorkspaceToPerspective(ws: AuthorizedWorkspace | null): UserPerspectiveRole {
  if (!ws) return 'STAFF';
  if (ws.userCategory === 'PLATFORM_ADMIN' || ws.userCategory === 'GRIMSKY_ADVISOR') {
    return 'ADVISOR';
  }
  if (ws.userCategory === 'EXTERNAL_AUDITOR') return 'AUDITOR';
  if (ws.userCategory === 'CLIENT_ADMIN' || ws.userCategory === 'COMPLIANCE_MANAGER') {
    return 'CLIENT';
  }
  return 'STAFF';
}

function mapCanonicalRoleToLegacyBackendRole(role?: string): MembershipRole {
  switch (role) {
    case 'OWNER':
    case 'ADMIN':
    case 'ADVISOR':
      return 'OWNER';
    case 'COMPLIANCE_MANAGER':
    case 'EDITOR':
      return 'EDITOR';
    case 'AUDITOR':
      return 'AUDITOR';
    default:
      return 'VIEWER';
  }
}

function buildDemoWorkspaces(
  orgs: Organization[],
  perspective: UserPerspectiveRole
): AuthorizedWorkspace[] {
  const roleMap: Record<UserPerspectiveRole, { role: AuthorizedWorkspace['effectiveRole']; cat: AuthorizedWorkspace['userCategory']; source: AuthorizedWorkspace['accessSource'] }> = {
    ADVISOR: { role: 'ADVISOR', cat: 'GRIMSKY_ADVISOR', source: 'ADVISOR_ASSIGNMENT' },
    CLIENT: { role: 'OWNER', cat: 'CLIENT_ADMIN', source: 'MEMBERSHIP' },
    AUDITOR: { role: 'AUDITOR', cat: 'EXTERNAL_AUDITOR', source: 'AUDITOR_ENGAGEMENT' },
    STAFF: { role: 'VIEWER', cat: 'EMPLOYEE', source: 'MEMBERSHIP' },
  };

  const mapped = roleMap[perspective];
  const list: AuthorizedWorkspace[] = orgs.map((org) => ({
    workspaceKey: `demo:${org.id}`,
    accessSource: mapped.source,
    tenantId: org.id,
    tenantKey: org.slug,
    tenantName: org.name,
    tenantStatus: 'ACTIVE',
    clientId: org.id,
    clientLegalName: org.legalName || org.name,
    organizationId: org.id,
    organizationSlug: org.slug,
    organizationName: org.name,
    organizationActive: true,
    effectiveRole: mapped.role,
    userCategory: mapped.cat,
    readOnlySuspendedException: false,
    permissions:
      perspective === 'ADVISOR'
        ? ROLE_PERMISSION_MATRIX.PLATFORM_ADMIN
        : ROLE_PERMISSION_MATRIX[mapped.role],
    moduleEntitlements:
      perspective === 'AUDITOR'
        ? ['ASSURANCE']
        : ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST'],
    scopedEngagementId: perspective === 'AUDITOR' ? 'demo-eng-soc2-2026' : null,
    scopedEngagementTitle: perspective === 'AUDITOR' ? 'SOC 2 Type II Readiness Assurance' : null,
    allowedFrameworks: perspective === 'AUDITOR' ? ['SOC2', 'ISO27001'] : undefined,
    accessExpiresAt:
      perspective === 'AUDITOR' ? new Date(Date.now() + 14 * 86400000).toISOString() : null,
  }));

  return list;
}

export const AuthSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authMode, setAuthMode] = useState<AuthRuntimeMode>(() => {
    try {
      return window.sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true'
        ? 'ISOLATED_DEMO'
        : 'LIVE_SUPABASE';
    } catch {
      return 'LIVE_SUPABASE';
    }
  });

  const [lifecycleStatus, setLifecycleStatus] = useState<AuthLifecycleStatus>('INITIALIZING');
  const [schemaInitialized, setSchemaInitialized] = useState<boolean>(false);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);
  const [suspensionReason, setSuspensionReason] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const [supabaseClientReady, setSupabaseClientReady] = useState<boolean>(() =>
    Boolean(getSupabaseClient())
  );
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<GrimskyUserProfile | null>(null);
  const [mfaState, setMfaState] = useState<MfaSessionState>({
    required: false,
    enrolled: false,
    currentLevel: null,
    nextLevel: null,
    verifiedFactorsCount: 0,
  });

  const [authorizedWorkspaces, setAuthorizedWorkspaces] = useState<AuthorizedWorkspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<AuthorizedWorkspace | null>(null);
  const [recommendedLanding, setRecommendedLanding] = useState<LandingDestination | null>(null);
  const [workspaceGeneration, setWorkspaceGeneration] = useState<number>(1);

  // Isolated Demo Mode state (strictly isolated from live Supabase sessions)
  const [demoOrganizations, setDemoOrganizations] = useState<Organization[]>(ORGANIZATIONS);
  const [demoCurrentOrg, setDemoCurrentOrg] = useState<Organization>(ORGANIZATIONS[0]);
  const [demoPerspective, setDemoPerspective] = useState<UserPerspectiveRole>('ADVISOR');
  const [demoSession, setDemoSession] = useState<JwtSession>(() =>
    generateIsolatedDemoSession('ADVISOR', ORGANIZATIONS[0].id)
  );

  // AbortController registry for cancelling stale organization requests on workspace switch
  const activeAbortRef = useRef<AbortController>(new AbortController());

  const cancelPendingOrgRequests = useCallback(() => {
    try {
      activeAbortRef.current.abort();
    } catch {
      // ignore
    }
    activeAbortRef.current = new AbortController();
  }, []);

  // Run the 10-step authorization pipeline for a live Supabase session
  const runLiveAuthorization = useCallback(async (liveSession: Session | null) => {
    const client = getSupabaseClient();
    if (!client || !liveSession) {
      setSupabaseSession(null);
      setSupabaseUser(null);
      setUserProfile(null);
      setAuthorizedWorkspaces([]);
      setActiveWorkspace(null);
      setRecommendedLanding(null);
      setLifecycleStatus('UNAUTHENTICATED');
      return;
    }

    setSupabaseSession(liveSession);
    setSupabaseUser(liveSession.user);
    setSessionExpiredNotice(null);

    // Ensure isolated demo mode is disabled whenever a real Supabase session is active
    try {
      window.sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setAuthMode('LIVE_SUPABASE');

    try {
      const result = await resolveUserAuthorizationPipeline(client, liveSession);
      setSchemaInitialized(result.schemaInitialized);
      setSchemaMessage(result.schemaMessage || null);
      setSuspensionReason(result.suspensionReason || null);
      setUserProfile(result.userProfile);
      setMfaState(result.mfaState);
      setAuthorizedWorkspaces(result.workspaces);

      // Restore previously chosen workspace if still authorized, or auto-select if single workspace
      const savedKey = window.sessionStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      const matchedSaved = savedKey
        ? result.workspaces.find((w) => w.workspaceKey === savedKey) || null
        : null;

      if (result.lifecycleStatus === 'AUTHENTICATED_READY' && result.workspaces.length === 1) {
        const chosen = result.workspaces[0];
        setActiveWorkspace(chosen);
        setRecommendedLanding(
          resolveRoleLandingDestination({
            isPlatformAdmin:
              Boolean(result.userProfile?.isPlatformAdmin) &&
              chosen.accessSource === 'PLATFORM_ADMIN',
            userCategory: chosen.userCategory,
          })
        );
        setLifecycleStatus('AUTHENTICATED_READY');
      } else if (
        result.lifecycleStatus === 'WORKSPACE_SELECTION_REQUIRED' &&
        matchedSaved
      ) {
        setActiveWorkspace(matchedSaved);
        setRecommendedLanding(
          resolveRoleLandingDestination({
            isPlatformAdmin:
              Boolean(result.userProfile?.isPlatformAdmin) &&
              matchedSaved.accessSource === 'PLATFORM_ADMIN',
            userCategory: matchedSaved.userCategory,
          })
        );
        setLifecycleStatus('AUTHENTICATED_READY');
      } else {
        setActiveWorkspace(null);
        setRecommendedLanding(result.recommendedLanding);
        setLifecycleStatus(result.lifecycleStatus);
      }
    } catch (err: any) {
      setSchemaMessage(err?.message || 'Unable to verify organizational authorization records.');
      setLifecycleStatus('MIGRATION_001_REQUIRED');
    }
  }, []);

  // Hydrate shared browser Supabase client & restore live session on mount
  useEffect(() => {
    let mounted = true;
    let authUnsubscribe: (() => void) | null = null;

    const boot = async () => {
      const client = await hydrateBrowserSupabaseClient();
      if (!mounted) return;
      if (client) {
        setSupabaseClientReady(true);
        const { data } = await client.auth.getSession();
        if (!mounted) return;

        if (data.session) {
          await runLiveAuthorization(data.session);
        } else {
          // No active Supabase session: check if explicitly in isolated demo mode
          const inDemo = window.sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
          if (inDemo) {
            setAuthMode('ISOLATED_DEMO');
            setLifecycleStatus('AUTHENTICATED_READY');
          } else {
            setAuthMode('LIVE_SUPABASE');
            setLifecycleStatus('UNAUTHENTICATED');
          }
        }

        const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
          if (!mounted) return;
          if (event === 'SIGNED_OUT') {
            cancelPendingOrgRequests();
            setSupabaseSession(null);
            setSupabaseUser(null);
            setUserProfile(null);
            setAuthorizedWorkspaces([]);
            setActiveWorkspace(null);
            setLifecycleStatus('UNAUTHENTICATED');
            return;
          }
          if (
            event === 'SIGNED_IN' ||
            event === 'TOKEN_REFRESHED' ||
            event === 'MFA_CHALLENGE_VERIFIED' ||
            event === 'USER_UPDATED'
          ) {
            void runLiveAuthorization(nextSession);
          }
        });

        authUnsubscribe = () => listener.subscription.unsubscribe();
      } else {
        const inDemo = window.sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
        setAuthMode(inDemo ? 'ISOLATED_DEMO' : 'LIVE_SUPABASE');
        setLifecycleStatus(inDemo ? 'AUTHENTICATED_READY' : 'UNAUTHENTICATED');
      }
    };

    void boot();

    return () => {
      mounted = false;
      if (authUnsubscribe) authUnsubscribe();
    };
  }, [runLiveAuthorization, cancelPendingOrgRequests]);

  // Monitor live Supabase JWT expiration cleanly
  useEffect(() => {
    if (authMode !== 'LIVE_SUPABASE' || !supabaseSession?.expires_at) return;
    const msUntilExpiry = supabaseSession.expires_at * 1000 - Date.now();
    if (msUntilExpiry <= 0) {
      setSessionExpiredNotice('Your authentication session expired. Please sign in again.');
      void runLiveAuthorization(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      const client = getSupabaseClient();
      if (!client) return;
      const { data, error } = await client.auth.refreshSession();
      if (error || !data.session) {
        setSessionExpiredNotice('Your authentication session expired. Please sign in again.');
        await client.auth.signOut();
      }
    }, Math.min(msUntilExpiry + 1500, 2147483000));

    return () => window.clearTimeout(timer);
  }, [authMode, supabaseSession?.expires_at, runLiveAuthorization]);

  // Sync demo organizations only when in Isolated Development Demonstration Mode
  useEffect(() => {
    if (authMode !== 'ISOLATED_DEMO') return;
    fetch('/api/v1/organizations', {
      headers: { 'x-grimsky-demo-mode': 'true' },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.organizations?.length) {
          setDemoOrganizations(data.organizations);
        }
      })
      .catch(() => {});
  }, [authMode]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const client = (await hydrateBrowserSupabaseClient()) || getSupabaseClient();
      if (!client) {
        return {
          ok: false,
          error:
            'Supabase Auth client is not configured. Verify VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in Settings > Secrets.',
        };
      }

      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        return {
          ok: false,
          error:
            error.message === 'Invalid login credentials'
              ? 'Invalid email or password. Verify your credentials or contact your administrator.'
              : error.message,
        };
      }

      if (data.session) {
        await runLiveAuthorization(data.session);
      }
      return { ok: true };
    },
    [runLiveAuthorization]
  );

  const signOut = useCallback(
    async (reason?: string) => {
      cancelPendingOrgRequests();
      try {
        window.sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY);
        window.sessionStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      } catch {
        // ignore
      }
      const client = getSupabaseClient();
      if (client && authMode === 'LIVE_SUPABASE') {
        await client.auth.signOut();
      }
      setAuthMode('LIVE_SUPABASE');
      setSupabaseSession(null);
      setSupabaseUser(null);
      setUserProfile(null);
      setAuthorizedWorkspaces([]);
      setActiveWorkspace(null);
      setRecommendedLanding(null);
      setSessionExpiredNotice(reason || null);
      setLifecycleStatus('UNAUTHENTICATED');
      setWorkspaceGeneration((g) => g + 1);
    },
    [authMode, cancelPendingOrgRequests]
  );

  const refreshAuthorizationContext = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) return;
    const { data } = await client.auth.getSession();
    await runLiveAuthorization(data.session);
  }, [runLiveAuthorization]);

  const selectAuthorizedWorkspace = useCallback(
    (workspaceKey: string) => {
      const target = authorizedWorkspaces.find((w) => w.workspaceKey === workspaceKey);
      if (!target) return;
      cancelPendingOrgRequests();
      try {
        window.sessionStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, workspaceKey);
      } catch {
        // ignore
      }
      setActiveWorkspace(target);
      setRecommendedLanding(
        resolveRoleLandingDestination({
          isPlatformAdmin:
            Boolean(userProfile?.isPlatformAdmin) && target.accessSource === 'PLATFORM_ADMIN',
          userCategory: target.userCategory,
        })
      );
      setLifecycleStatus('AUTHENTICATED_READY');
      setWorkspaceGeneration((g) => g + 1);
    },
    [authorizedWorkspaces, cancelPendingOrgRequests, userProfile?.isPlatformAdmin]
  );

  const enterIsolatedDemoMode = useCallback(() => {
    if (supabaseSession) return; // Never override an active live Supabase session
    cancelPendingOrgRequests();
    try {
      window.sessionStorage.setItem(DEMO_MODE_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
    setAuthMode('ISOLATED_DEMO');
    setLifecycleStatus('AUTHENTICATED_READY');
    setWorkspaceGeneration((g) => g + 1);
  }, [supabaseSession, cancelPendingOrgRequests]);

  const exitIsolatedDemoMode = useCallback(() => {
    cancelPendingOrgRequests();
    try {
      window.sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setAuthMode('LIVE_SUPABASE');
    setLifecycleStatus('UNAUTHENTICATED');
    setWorkspaceGeneration((g) => g + 1);
  }, [cancelPendingOrgRequests]);

  // Isolated Demo switching (strictly disabled in LIVE_SUPABASE mode)
  const switchPerspective = useCallback(
    (newRole: UserPerspectiveRole) => {
      if (authMode !== 'ISOLATED_DEMO') {
        return; // Role switching is strictly prohibited in live authenticated mode
      }
      cancelPendingOrgRequests();
      setDemoPerspective(newRole);
      setDemoSession(generateIsolatedDemoSession(newRole, demoCurrentOrg.id));
      setWorkspaceGeneration((g) => g + 1);
    },
    [authMode, demoCurrentOrg.id, cancelPendingOrgRequests]
  );

  const switchOrg = useCallback(
    (newOrg: Organization) => {
      cancelPendingOrgRequests();
      if (authMode === 'LIVE_SUPABASE') {
        const matched = authorizedWorkspaces.find((w) => w.organizationId === newOrg.id);
        if (matched) {
          selectAuthorizedWorkspace(matched.workspaceKey);
        }
        return;
      }
      setDemoCurrentOrg(newOrg);
      setDemoSession(generateIsolatedDemoSession(demoPerspective, newOrg.id));
      setWorkspaceGeneration((g) => g + 1);
    },
    [authMode, authorizedWorkspaces, selectAuthorizedWorkspace, demoPerspective, cancelPendingOrgRequests]
  );

  // Derive unified workspace context & backward-compatible session props
  const effectiveWorkspaces =
    authMode === 'ISOLATED_DEMO'
      ? buildDemoWorkspaces(demoOrganizations, demoPerspective)
      : authorizedWorkspaces;

  const effectiveActiveWorkspace: AuthorizedWorkspace | null =
    authMode === 'ISOLATED_DEMO'
      ? effectiveWorkspaces.find((w) => w.organizationId === demoCurrentOrg.id) ||
        effectiveWorkspaces[0] ||
        null
      : activeWorkspace;

  const effectiveOrganizations: Organization[] =
    authMode === 'ISOLATED_DEMO'
      ? demoOrganizations
      : authorizedWorkspaces
          .filter((w) => w.accessSource !== 'PLATFORM_ADMIN')
          .map((w) => ({
            id: w.organizationId,
            slug: w.organizationSlug,
            name: w.organizationName,
            legalName: w.clientLegalName,
            primaryColor: '#00205b',
            secondaryColor: '#51606C',
            industry: 'Enterprise',
            companySize: 'Enterprise',
            plan: 'ENTERPRISE_ANNUAL',
            billingStatus: 'ACTIVE',
            activeFrameworks: w.allowedFrameworks || ['SOC2', 'ISO27001'],
          }));

  const currentOrg: Organization =
    authMode === 'ISOLATED_DEMO'
      ? demoCurrentOrg
      : effectiveOrganizations.find((o) => o.id === effectiveActiveWorkspace?.organizationId) ||
        effectiveOrganizations[0] || {
          id: effectiveActiveWorkspace?.organizationId || 'platform-administration',
          slug: effectiveActiveWorkspace?.organizationSlug || 'grimsky-platform',
          name: effectiveActiveWorkspace?.organizationName || 'Grimsky Platform Administration',
          primaryColor: '#00205b',
          secondaryColor: '#51606C',
          industry: 'GRC Platform',
          companySize: 'Enterprise',
          plan: 'ENTERPRISE_ANNUAL',
          billingStatus: 'ACTIVE',
          activeFrameworks: ['SOC2', 'ISO27001', 'GDPR'],
        };

  const perspective: UserPerspectiveRole =
    authMode === 'ISOLATED_DEMO'
      ? demoPerspective
      : mapWorkspaceToPerspective(effectiveActiveWorkspace);

  const backendRole: MembershipRole =
    authMode === 'ISOLATED_DEMO'
      ? demoSession.user.backendRole
      : mapCanonicalRoleToLegacyBackendRole(effectiveActiveWorkspace?.effectiveRole);

  const liveJwtSession: JwtSession =
    authMode === 'ISOLATED_DEMO'
      ? demoSession
      : {
          token: supabaseSession?.access_token || '',
          user: {
            id: userProfile?.id || supabaseUser?.id || '',
            email: userProfile?.email || supabaseUser?.email || '',
            fullName: userProfile?.fullName || supabaseUser?.email || 'Authenticated User',
            role: perspective,
            backendRole,
            avatarUrl: userProfile?.avatarUrl || undefined,
          },
          tenantId: currentOrg.id,
          claims: {
            sub: supabaseUser?.id || '',
            aud: 'authenticated',
            role: effectiveActiveWorkspace?.effectiveRole || 'VIEWER',
            user_perspective: perspective,
            org_id: currentOrg.id,
            exp: supabaseSession?.expires_at || 0,
            iat: 0,
            iss: 'supabase-auth',
          },
        };

  const authOrgContext: AuthorizedOrganizationContext | null = effectiveActiveWorkspace
    ? {
        authMode,
        authUserId: authMode === 'ISOLATED_DEMO' ? demoSession.user.id : supabaseUser?.id || '',
        userProfileId:
          authMode === 'ISOLATED_DEMO'
            ? demoSession.user.id
            : userProfile?.id || supabaseUser?.id || '',
        email: authMode === 'ISOLATED_DEMO' ? demoSession.user.email : userProfile?.email || supabaseUser?.email || '',
        fullName:
          authMode === 'ISOLATED_DEMO'
            ? demoSession.user.fullName
            : userProfile?.fullName || supabaseUser?.email || '',
        isPlatformAdmin:
          authMode === 'ISOLATED_DEMO'
            ? demoPerspective === 'ADVISOR'
            : Boolean(userProfile?.isPlatformAdmin),
        isGrimskyAdvisor:
          authMode === 'ISOLATED_DEMO'
            ? demoPerspective === 'ADVISOR'
            : Boolean(userProfile?.isGrimskyAdvisor),
        accountStatus: authMode === 'ISOLATED_DEMO' ? 'ACTIVE' : userProfile?.accountStatus || 'ACTIVE',
        activeTenantId: effectiveActiveWorkspace.tenantId,
        activeClientId: effectiveActiveWorkspace.clientId,
        activeOrganizationId: effectiveActiveWorkspace.organizationId,
        activeOrganizationalUnitId: effectiveActiveWorkspace.organizationalUnitId,
        effectiveRole: effectiveActiveWorkspace.effectiveRole,
        userCategory: effectiveActiveWorkspace.userCategory,
        authorizedPermissions: effectiveActiveWorkspace.permissions,
        moduleEntitlements: effectiveActiveWorkspace.moduleEntitlements,
        activeEngagementId: effectiveActiveWorkspace.scopedEngagementId,
        allowedFrameworks: effectiveActiveWorkspace.allowedFrameworks,
        readOnlyMode:
          effectiveActiveWorkspace.readOnlySuspendedException ||
          effectiveActiveWorkspace.effectiveRole === 'VIEWER' ||
          effectiveActiveWorkspace.effectiveRole === 'AUDITOR',
      }
    : null;

  const fetchApi = useCallback(
    async (endpoint: string, options: RequestInit = {}) => {
      const mergedOptions: RequestInit = {
        ...options,
        signal: options.signal || activeAbortRef.current.signal,
      };
      return fetchWithAuth(endpoint, liveJwtSession, mergedOptions, authMode);
    },
    [liveJwtSession, authMode]
  );

  return (
    <AuthSessionContext.Provider
      value={{
        authMode,
        lifecycleStatus,
        schemaInitialized,
        schemaMessage,
        suspensionReason,
        sessionExpiredNotice,
        supabaseUser,
        supabaseSession,
        userProfile,
        mfaState,
        authorizedWorkspaces: effectiveWorkspaces,
        activeWorkspace: effectiveActiveWorkspace,
        authOrgContext,
        recommendedLanding,
        workspaceGeneration,
        supabaseClientReady,
        signInWithPassword,
        signOut,
        refreshAuthorizationContext,
        selectAuthorizedWorkspace,
        enterIsolatedDemoMode,
        exitIsolatedDemoMode,
        perspective,
        backendRole,
        session: liveJwtSession,
        currentOrg,
        organizations: effectiveOrganizations.length > 0 ? effectiveOrganizations : [currentOrg],
        switchPerspective,
        switchOrg,
        fetchApi,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
};

export const useAuthSession = () => {
  const context = useContext(AuthSessionContext);
  if (!context) {
    throw new Error('useAuthSession must be used within an AuthSessionProvider');
  }
  return context;
};
