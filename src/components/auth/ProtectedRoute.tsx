// ==============================================================================
// GRIMSKY READINESS — Protected Route & Permission Guard Component
// Founder & Lead Architect: Caroline Ikiriinya
//
// Enforces route authorization strictly from trusted AuthSessionContext records
// (never relies solely on hidden sidebar items).
// ==============================================================================

import React from 'react';
import { PrimaryNavSection } from '../../types/gre';
import { useAuthSession } from '../../context/AuthSessionContext';
import { evaluateRouteAuthorization, resolveRoleLandingDestination } from '../../config/rbacPolicy';
import { AccessDeniedPage } from './MfaAndGatewayPages';

interface ProtectedRouteProps {
  section: PrimaryNavSection;
  subView: string;
  onNavigateAuthorized: (section: PrimaryNavSection, subView: string) => void;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  section,
  subView,
  onNavigateAuthorized,
  children,
}) => {
  const { authOrgContext, activeWorkspace } = useAuthSession();

  if (!authOrgContext) {
    return (
      <AccessDeniedPage
        reason="An active authorized organization context is required to view this workspace."
        requiredPermission="authenticated"
      />
    );
  }

  const check = evaluateRouteAuthorization({
    section,
    subView,
    isPlatformAdmin: authOrgContext.isPlatformAdmin,
    userCategory: authOrgContext.userCategory,
    permissions: authOrgContext.authorizedPermissions,
    moduleEntitlements: authOrgContext.moduleEntitlements,
  });

  if (!check.allowed) {
    const landing = resolveRoleLandingDestination({
      isPlatformAdmin: authOrgContext.isPlatformAdmin,
      userCategory: authOrgContext.userCategory,
    });
    return (
      <AccessDeniedPage
        reason={check.reason}
        requiredPermission={check.requiredPermission}
        onReturnAuthorized={() => onNavigateAuthorized(landing.section, landing.subView)}
      />
    );
  }

  return (
    <>
      {activeWorkspace?.readOnlySuspendedException && (
        <div
          role="status"
          className="mb-5 p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center justify-between gap-4"
        >
          <span>
            <strong>Read-Only Governance Mode:</strong> This tenant is currently suspended. All operational modifications are blocked by policy until reactivated by Grimsky Platform Administration.
          </span>
        </div>
      )}
      {children}
    </>
  );
};
