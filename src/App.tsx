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

import React, { useState, useEffect } from 'react';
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
import { MethodologyTransparencyView } from './components/gram/MethodologyTransparencyView';
import { BillingView } from './components/BillingView';
import { SchemaStudio } from './components/SchemaStudio';
import { ApiTesterView } from './components/ApiTesterView';
import { BackendConnectionStatusView } from './components/BackendConnectionStatusView';
import { RbacGuardModal } from './components/RbacGuardModal';
import { useAuthSession } from './context/AuthSessionContext';
import { useGramAssessment } from './context/GramAssessmentContext';
import {
  INITIAL_CONTROLS,
  INITIAL_EVIDENCE,
  INITIAL_TELEMETRY,
} from './data/complianceData';
import { Control, EvidenceItem, TelemetryCheck } from './types/schema';
import { GramDimensionId } from './types/gram';
import { PrimaryNavSection } from './types/gre';

export default function App() {
  const {
    perspective,
    backendRole,
    currentOrg,
    switchPerspective,
    fetchApi,
  } = useAuthSession();

  const { unifiedActions, evaluation } = useGramAssessment();

  const [activeSection, setActiveSection] = useState<PrimaryNavSection>('OVERVIEW');
  const [activeSubView, setActiveSubView] = useState<string>('overview');
  const [selectedDimensionId, setSelectedDimensionId] = useState<GramDimensionId>(
    'CONTROL_IMPLEMENTATION'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Operational API Data State
  const [controls, setControls] = useState<Control[]>(INITIAL_CONTROLS);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(INITIAL_EVIDENCE);
  const [telemetry, setTelemetry] = useState<TelemetryCheck[]>(INITIAL_TELEMETRY);
  const [preselectedControlCode, setPreselectedControlCode] = useState<string | undefined>();

  // Sync operational data from Express backend when tenant or perspective changes
  useEffect(() => {
    fetchApi('/api/v1/controls')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.controls) setControls(data.controls);
      })
      .catch(() => {});

    fetchApi('/api/v1/evidence')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.evidence) setEvidence(data.evidence);
      })
      .catch(() => {});

    fetchApi('/api/v1/telemetry')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.checks) setTelemetry(data.checks);
      })
      .catch(() => {});
  }, [currentOrg.id, perspective]);

  // Route Auditors cleanly to Auditor Collaboration inside Grimsky Assurance
  useEffect(() => {
    if (perspective === 'AUDITOR') {
      setActiveSection('ASSURANCE');
      setActiveSubView('auditor');
    }
  }, [perspective]);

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
        <TopBar
          activeSection={activeSection}
          activeSubView={activeSubView}
          onNavigate={handleNavigate}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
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

          {activeSection === 'SETTINGS' && (
            <div className="space-y-6">
              {(activeSubView === 'backend-infrastructure' ||
                activeSubView === 'backend-connection') && (
                <BackendConnectionStatusView onAttemptRestrictedAction={triggerRbacGuard} />
              )}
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
        onSwitchToOwner={() => switchPerspective(perspective === 'ADVISOR' ? 'ADVISOR' : 'CLIENT')}
      />
    </div>
  );
}
