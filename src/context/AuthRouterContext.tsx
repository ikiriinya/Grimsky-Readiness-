// ==============================================================================
// GRIMSKY READINESS — Lightweight History API SPA Router (Approved Auth Routes)
// Founder & Lead Architect: Caroline Ikiriinya
//
// Manages all 12 dedicated authentication routes + primary platform shell (`/`)
// without external router dependencies, enforcing strict internal redirect
// allowlisting to prevent open redirects.
// ==============================================================================

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthRoutePath } from '../types/auth';
import { sanitizeInternalRedirectPath } from '../config/rbacPolicy';

interface RouterContextValue {
  pathname: AuthRoutePath;
  rawSearch: string;
  searchParams: URLSearchParams;
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | undefined>(undefined);

function getSafeLocationSnapshot(): { pathname: AuthRoutePath; rawSearch: string } {
  if (typeof window === 'undefined') {
    return { pathname: '/', rawSearch: '' };
  }
  const safePath = sanitizeInternalRedirectPath(window.location.pathname);
  return {
    pathname: safePath,
    rawSearch: window.location.search || '',
  };
}

export const AuthRouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loc, setLoc] = useState(getSafeLocationSnapshot);

  useEffect(() => {
    const onPopState = () => {
      setLoc(getSafeLocationSnapshot());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((target: string, options?: { replace?: boolean }) => {
    if (typeof window === 'undefined') return;
    const [pathPart, queryPart] = target.split('?');
    const safePath = sanitizeInternalRedirectPath(pathPart);
    const fullUrl = queryPart ? `${safePath}?${queryPart}` : safePath;

    if (options?.replace) {
      window.history.replaceState({}, '', fullUrl);
    } else {
      window.history.pushState({}, '', fullUrl);
    }
    setLoc({
      pathname: safePath,
      rawSearch: queryPart ? `?${queryPart}` : '',
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const searchParams = new URLSearchParams(loc.rawSearch);

  return (
    <RouterContext.Provider
      value={{
        pathname: loc.pathname,
        rawSearch: loc.rawSearch,
        searchParams,
        navigate,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
};

export function useAuthRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useAuthRouter must be used inside AuthRouterProvider');
  }
  return ctx;
}
