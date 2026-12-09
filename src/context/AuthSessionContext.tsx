// ==============================================================================
// GRIMSKY READINESS — Active JWT Session Context & Multi-Role View Switcher
// Founder & Lead Architect: Caroline Ikiriinya
// Roles: Advisor, Client, Auditor, Staff
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  UserPerspectiveRole,
  MembershipRole,
  JwtSession,
  Organization,
} from '../types/schema';
import { ORGANIZATIONS } from '../data/complianceData';
import {
  generateJwtSession,
  fetchWithAuth,
  hydrateBrowserSupabaseClient,
  getSupabaseClient,
} from '../lib/supabaseClient';

interface AuthSessionContextType {
  perspective: UserPerspectiveRole;
  backendRole: MembershipRole;
  session: JwtSession;
  currentOrg: Organization;
  organizations: Organization[];
  supabaseClientReady: boolean;
  switchPerspective: (role: UserPerspectiveRole) => void;
  switchOrg: (org: Organization) => void;
  fetchApi: (endpoint: string, options?: RequestInit) => Promise<Response>;
}

const AuthSessionContext = createContext<AuthSessionContextType | undefined>(undefined);

export const AuthSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [organizations, setOrganizations] = useState<Organization[]>(ORGANIZATIONS);
  const [currentOrg, setCurrentOrg] = useState<Organization>(ORGANIZATIONS[0]);
  const [perspective, setPerspective] = useState<UserPerspectiveRole>('ADVISOR');
  const [supabaseClientReady, setSupabaseClientReady] = useState<boolean>(() =>
    Boolean(getSupabaseClient())
  );
  const [session, setSession] = useState<JwtSession>(() =>
    generateJwtSession('ADVISOR', ORGANIZATIONS[0].id)
  );

  // When switching perspective or org, regenerate the active JWT session
  const switchPerspective = useCallback(
    (newRole: UserPerspectiveRole) => {
      setPerspective(newRole);
      setSession(generateJwtSession(newRole, currentOrg.id));
    },
    [currentOrg.id]
  );

  const switchOrg = useCallback(
    (newOrg: Organization) => {
      setCurrentOrg(newOrg);
      setSession(generateJwtSession(perspective, newOrg.id));
    },
    [perspective]
  );

  // Synchronized authenticated fetch
  const fetchApi = useCallback(
    async (endpoint: string, options?: RequestInit) => {
      return fetchWithAuth(endpoint, session, options);
    },
    [session]
  );

  // Hydrate the single shared browser Supabase client safely from server public config
  // (only public URL + publishable key; never exposes secrets or alters Demonstration Mode)
  useEffect(() => {
    let mounted = true;
    hydrateBrowserSupabaseClient().then((client) => {
      if (mounted && client) {
        setSupabaseClientReady(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Optionally sync organizations from server on mount
  useEffect(() => {
    fetch('/api/v1/organizations')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.organizations?.length) {
          setOrganizations(data.organizations);
        }
      })
      .catch((err) => console.warn('Could not sync orgs from server:', err));
  }, []);

  return (
    <AuthSessionContext.Provider
      value={{
        perspective,
        backendRole: session.user.backendRole,
        session,
        currentOrg,
        organizations,
        supabaseClientReady,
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
