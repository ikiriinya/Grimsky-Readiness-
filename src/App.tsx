/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// ==============================================================================
// GRIMSKY READINESS — Unified Modular GRC Platform Shell
// Founder & Lead Architect: Caroline Ikiriinya
//
// Powered by the central Grimsky Readiness Engine (GRE) across five integrated
// client-facing modules (Assess, Risk, Govern, Assurance, Trust), Unified Action
// Center, Reports & Analytics, Advisor Console, Auditor Portal, and Settings.
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, LogOut } from 'lucide-react';
import { AppSidebar } from './components/AppSidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { GrimskyAssessModule } from './components/modules/GrimskyAssessModule';
import { GrimskyRiskModule } from './components/modules/GrimskyRiskModule';
import { GrimskyGovernModule } from './components/modules/GrimskyGovernModule';
import { GrimskyAssuranceModule } from './components/modules/GrimskyAssuranceModule';
import { GrimskyTrustModule } from './components/modules/GrimskyTrustModule';
import { ActionCenterView } from './components/modules/ActionCenterView';
import { ReportsAnalyticsView } from './components/modules/ReportsAnalyticsView';
import { AdvisorConsoleView } from './components/modules/AdvisorConsoleView';
import { AuditorPortalWorkspace } from './components/AuditorPortalWorkspace';
import { MethodologyTransparencyView } from './components/gram/MethodologyTransparencyView';
import { BillingView } from './components/BillingView';
import { SchemaStudio } from './components/SchemaStudio';
import { ApiTesterView } from './components/ApiTesterView';
import { BackendConnectionStatusView } from './components/BackendConnectionStatusView';
import { ArchitectureGovernanceView } from './components/ArchitectureGovernanceView';
import { IamWorkspaceView } from './components/IamWorkspaceView';
import { RbacGuardModal } from './components/RbacGuardModal';
import { LoginPage } from './components/auth/LoginPage';
import {
  AuthCallbackPage,
  AcceptInvitationPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  VerifyEmailPage,
  RequestAccessPage,
} from './components/auth/AuthFlowPages';
import {
  MfaSetupPage,
  MfaVerifyPage,
  SelectWorkspacePage,
  AccessDeniedPage,
  AccountSuspendedPage,
} from './components/auth/MfaAndGatewayPages';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { useAuthSession } from './context/AuthSessionContext';
import { useAuthRouter } from './context/AuthRouterContext';
import { useGramAssessment } from './context/GramAssessmentContext';
import { Control, EvidenceItem, TelemetryCheck } from './types/schema';
import { GramDimensionId } from './types/gram';
import { PrimaryNavSection } from './types/gre';

export default function App() {
  const {
    authMode,
    lifecycleStatus,
    recommendedLanding,
    workspaceGeneration,
    activeWorkspace,
    exitIsolatedDemoMode,
    perspective,
    backendRole,
    currentOrg,
    switchPerspective,
    fetchApi,
  } = useAuthSession();

  const { pathname, navigate } = useAuthRouter();
  const { unifiedActions, evaluation, reinitializeForOrganization } = useGramAssessment();

  const [activeSection, setActiveSection] = useState<PrimaryNavSection>('OVERVIEW');
  const [activeSubView, setActiveSubView] = useState<string>('overview');
  const [selectedDimensionId, setSelectedDimensionId] = useState<GramDimensionId>(
    'CONTROL_IMPLEMENTATION'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Operational API Data State (cleared on workspace change to prevent cross-org leakage)
  const [controls, setControls] = useState<Control[]>([]);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryCheck[]>([]);
  const [preselectedControlCode, setPreselectedControlCode] = useState<string | undefined>();

  // Track last applied landing workspace key so role-based landing fires once per workspace activation
  const lastLandedWorkspaceRef = useRef<string | null>(null);

  // Apply role-based landing destination when authenticated workspace initializes or changes
  useEffect(() => {
    if (lifecycleStatus !== 'AUTHENTICATED_READY' || !recommendedLanding) return;
    const key = `${activeWorkspace?.workspaceKey || currentOrg.id}:${perspective}:${workspaceGeneration}`;
    if (lastLandedWorkspaceRef.current !== key) {
      lastLandedWorkspaceRef.current = key;
      setActiveSection(recommendedLanding.section);
      setActiveSubView(recommendedLanding.subView);
    }
  }, [lifecycleStatus, recommendedLanding, activeWorkspace?.workspaceKey, currentOrg.id, perspective, workspaceGeneration]);

  // Clean workspace reinitialization & AbortController-protected operational fetch
  useEffect(() => {
    if (lifecycleStatus !== 'AUTHENTICATED_READY') {
      setControls([]);
      setEvidence([]);
      setTelemetry([]);
      return;
    }

    const controller = new AbortController();
    // Immediately clear stale organization arrays before loading next workspace
    setControls([]);
    setEvidence([]);
    setTelemetry([]);
    reinitializeForOrganization(currentOrg.id, currentOrg.name, currentOrg.slug);

    const loadWorkspaceData = async () => {
      try {
        const [ctrlRes, evRes, telRes] = await Promise.all([
          fetchApi('/api/v1/controls', { signal: controller.signal }),
          fetchApi('/api/v1/evidence', { signal: controller.signal }),
          fetchApi('/api/v1/telemetry', { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;

        const [ctrlData, evData, telData] = await Promise.all([
          ctrlRes.json().catch(() => ({})),
          evRes.json().catch(() => ({})),
          telRes.json().catch(() => ({})),
        ]);
        if (controller.signal.aborted) return;

        if (ctrlData.success && ctrlData.controls) setControls(ctrlData.controls);
        if (evData.success && evData.evidence) setEvidence(evData.evidence);
        if (telData.success && telData.checks) setTelemetry(telData.checks);
      } catch {
        // Ignore aborted fetches cleanly during workspace switches
      }
    };

    void loadWorkspaceData();
    return () => controller.abort();
  }, [lifecycleStatus, currentOrg.id, currentOrg.name, currentOrg.slug, perspective, workspaceGeneration, fetchApi, reinitializeForOrganization]);

  // RBAC Guard Modal State
  const [rbacModalOpen, setRbacModalOpen] = useState(false);
  const [guardAction, setGuardAction] = useState('');
  const [guardRequiredRole, setGuardRequiredRole] = useState<'OWNER' | 'EDITOR'>('OWNER');
  const [guardPolicy, setGuardPolicy] = useState('');

  const triggerRbacGuard = (
    action: string,
    requiredRole: 'OWNER' | 'EDITOR',
    policy: string
  ) => {
    setGuardAction(action);
    setGuardRequiredRole(requiredRole);
    setGuardPolicy(policy);
    setRbacModalOpen(true);
  };

  const handleNavigate = (section: PrimaryNavSection, subView: string = 'overview') => {
    setPreselectedControlCode(undefined);
    setActiveSection(section);
    setActiveSubView(subView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDimension = (dimensionId: GramDimensionId) => {
    setSelectedDimensionId(dimensionId);
    setActiveSection('ASSESS');
    setActiveSubView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateToEvidence = (controlCode: string) => {
    setPreselectedControlCode(controlCode);
    setActiveSection('ASSURANCE');
    setActiveSubView('evidence');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------------------------------------------------------------------------
  // 1. DEDICATED AUTHENTICATION & ACCESS GATEWAY ROUTES (All 12 Routes)
  // ---------------------------------------------------------------------------
  if (pathname === '/login') return <LoginPage />;
  if (pathname === '/accept-invitation') return <AcceptInvitationPage />;
  if (pathname === '/auth/callback') return <AuthCallbackPage />;
  if (pathname === '/forgot-password') return <ForgotPasswordPage />;
  if (pathname === '/reset-password') return <ResetPasswordPage />;
  if (pathname === '/verify-email') return <VerifyEmailPage />;
  if (pathname === '/mfa/setup') return <MfaSetupPage />;
  if (pathname === '/mfa/verify') return <MfaVerifyPage />;
  if (pathname === '/select-workspace') return <SelectWorkspacePage />;
  if (pathname === '/request-access') return <RequestAccessPage />;
  if (pathname === '/access-denied') {
    return (
      <AccessDeniedPage
        onReturnAuthorized={() => {
          navigate('/', { replace: true });
        }}
      />
    );
  }
  if (pathname === '/account-suspended') return <AccountSuspendedPage />;

  // ---------------------------------------------------------------------------
  // 2. LIFECYCLE ENFORCEMENT GATE FOR PRIMARY PLATFORM SHELL (`/`)
  // ---------------------------------------------------------------------------
  if (lifecycleStatus === 'INITIALIZING') {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-sm w-full text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#00205b] text-white mx-auto flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-slate-900">Verifying Grimsky Session</div>
          <p className="text-xs text-slate-500">
            Restoring Supabase Auth identity and checking workspace authorization...
          </p>
        </div>
      </div>
    );
  }

  if (lifecycleStatus === 'UNAUTHENTICATED') return <LoginPage />;
  if (lifecycleStatus === 'EMAIL_UNVERIFIED') return <VerifyEmailPage />;
  if (
    lifecycleStatus === 'ACCOUNT_SUSPENDED' ||
    lifecycleStatus === 'TENANT_SUSPENDED_BLOCKED' ||
    lifecycleStatus === 'MIGRATION_001_REQUIRED'
  ) {
    return <AccountSuspendedPage />;
  }
  if (lifecycleStatus === 'MFA_SETUP_REQUIRED') return <MfaSetupPage />;
  if (lifecycleStatus === 'MFA_VERIFICATION_REQUIRED') return <MfaVerifyPage />;
  if (lifecycleStatus === 'WORKSPACE_SELECTION_REQUIRED') return <SelectWorkspacePage />;

  // ---------------------------------------------------------------------------
  // 3. AUTHENTICATED & AUTHORIZED GRIMSKY READINESS PLATFORM SHELL
  // ---------------------------------------------------------------------------
  const openActionsCount = unifiedActions.filter((a) => a.status !== 'COMPLETED').length;
  const failedGatesCount = evaluation.criticalBlockers.filter((g) => g.status === 'FAILED').length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex font-sans text-slate-900">
      {/* Unified Primary Sidebar Navigation */}
      <AppSidebar
        activeSection={activeSection}
        activeSubView={activeSubView}
        onNavigate={handleNavigate}
        openActionsCount={openActionsCount}
        failedGatesCount={failedGatesCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {authMode === 'ISOLATED_DEMO' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <span>
              <strong>Isolated Development Preview:</strong> Non-live preview mode active while Migration 001 is pending initialization. No live Supabase database privileges are granted.
            </span>
            <button
              onClick={() => {
                exitIsolatedDemoMode();
                navigate('/login', { replace: true });
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#00205b] hover:underline shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit Preview / Sign In
            </button>
          </div>
        )}

        <TopBar
          activeSection={activeSection}
          activeSubView={activeSubView}
          onNavigate={handleNavigate}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <ProtectedRoute
            section={activeSection}
            subView={activeSubView}
            onNavigateAuthorized={handleNavigate}
          >
            {activeSection === 'OVERVIEW' && (
              <DashboardView
                controls={controls}
                evidence={evidence}
                telemetry={telemetry}
                onNavigateModule={handleNavigate}
                onOpenDimension={handleOpenDimension}
              />
            )}

            {activeSection === 'ASSESS' && (
              <GrimskyAssessModule
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                onNavigateModule={handleNavigate}
                selectedDimensionId={selectedDimensionId}
                onSelectDimension={setSelectedDimensionId}
                onAttemptRestrictedAction={triggerRbacGuard}
                onNavigateToEvidence={handleNavigateToEvidence}
                controls={controls}
                evidence={evidence}
                telemetry={telemetry}
              />
            )}

            {activeSection === 'RISK' && (
              <GrimskyRiskModule
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                onNavigateModule={handleNavigate}
              />
            )}

            {activeSection === 'GOVERN' && (
              <GrimskyGovernModule
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                onNavigateModule={handleNavigate}
              />
            )}

            {activeSection === 'ASSURANCE' && (
              <GrimskyAssuranceModule
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                onNavigateModule={handleNavigate}
                controls={controls}
                preselectedControlCode={preselectedControlCode}
                onAttemptRestrictedAction={triggerRbacGuard}
              />
            )}

            {activeSection === 'TRUST' && (
              <GrimskyTrustModule
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
              />
            )}

            {activeSection === 'ACTION_CENTER' && <ActionCenterView />}

            {activeSection === 'REPORTS' && (
              <ReportsAnalyticsView
                controls={controls}
                evidence={evidence}
                telemetry={telemetry}
                onNavigateModule={handleNavigate}
              />
            )}

            {activeSection === 'ADVISOR_CONSOLE' && (
              <AdvisorConsoleView
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                onNavigateModule={handleNavigate}
                onAttemptRestrictedAction={triggerRbacGuard}
              />
            )}

            {activeSection === 'AUDITOR_PORTAL' && (
              <AuditorPortalWorkspace
                subView={activeSubView}
                onChangeSubView={setActiveSubView}
                controls={controls}
              />
            )}

            {activeSection === 'SETTINGS' && (
              <div className="space-y-6">
                {activeSubView === 'iam' && <IamWorkspaceView />}
                {(activeSubView === 'backend-infrastructure' ||
                  activeSubView === 'backend-connection' ||
                  activeSubView === 'overview') && (
                  <BackendConnectionStatusView onAttemptRestrictedAction={triggerRbacGuard} />
                )}
                {activeSubView === 'architecture-governance' && <ArchitectureGovernanceView />}
                {activeSubView === 'how-calculated' && <MethodologyTransparencyView />}
                {activeSubView === 'billing' && (
                  <BillingView
                    onAttemptRestrictedAction={triggerRbacGuard}
                    onPlanUpdated={() => {}}
                  />
                )}
                {activeSubView === 'schema-studio' && <SchemaStudio />}
                {activeSubView === 'api-lab' && <ApiTesterView />}
              </div>
            )}
          </ProtectedRoute>
        </main>

        {/* Clean Corporate Footer */}
        <footer className="bg-white border-t border-slate-200 mt-10 py-5 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
          <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              <strong className="text-[#00205b]">Grimsky Readiness</strong> · Central Readiness Engine & Integrated Modular GRC Platform
            </div>
            <div>
              Founded by <strong className="text-slate-800">Caroline Ikiriinya</strong>
            </div>
          </div>
        </footer>
      </div>

      {/* RBAC Guardrail Modal */}
      <RbacGuardModal
        isOpen={rbacModalOpen}
        onClose={() => setRbacModalOpen(false)}
        actionAttempted={guardAction}
        currentRole={backendRole}
        requiredRole={guardRequiredRole}
        policyReference={guardPolicy}
        onSwitchToOwner={() => {
          if (authMode === 'ISOLATED_DEMO') {
            switchPerspective(perspective === 'ADVISOR' ? 'ADVISOR' : 'CLIENT');
          }
        }}
      />
    </div>
  );
}

