/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { ControlsView } from './components/ControlsView';
import { EvidenceLockerView } from './components/EvidenceLockerView';
import { MonitoringView } from './components/MonitoringView';
import { AuditorPortalView } from './components/AuditorPortalView';
import { BillingView } from './components/BillingView';
import { ApiTesterView } from './components/ApiTesterView';
import { SchemaStudio } from './components/SchemaStudio';
import { RbacGuardModal } from './components/RbacGuardModal';
import { useAuthSession } from './context/AuthSessionContext';
import {
  INITIAL_CONTROLS,
  INITIAL_EVIDENCE,
  INITIAL_TELEMETRY,
} from './data/complianceData';
import {
  Control,
  EvidenceItem,
  TelemetryCheck,
} from './types/schema';

export default function App() {
  const {
    perspective,
    backendRole,
    currentOrg,
    switchPerspective,
    fetchApi,
  } = useAuthSession();

  const [activeMainTab, setActiveMainTab] = useState<'WORKSPACE' | 'SCHEMA_STUDIO'>('WORKSPACE');
  const [activeSubTab, setActiveSubTab] = useState<string>('dashboard');

  // Core Data State for dashboard summary metrics
  const [controls, setControls] = useState<Control[]>(INITIAL_CONTROLS);
  const [evidence, setEvidence] = useState<EvidenceItem[]>(INITIAL_EVIDENCE);
  const [telemetry, setTelemetry] = useState<TelemetryCheck[]>(INITIAL_TELEMETRY);
  const [preselectedControlCode, setPreselectedControlCode] = useState<string | undefined>();

  // Sync dashboard summary data from live API whenever tenant or role changes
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

  // If perspective is changed to AUDITOR from anywhere, switch to the Auditor Portal
  useEffect(() => {
    if (perspective === 'AUDITOR') {
      setActiveMainTab('WORKSPACE');
      setActiveSubTab('auditor');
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

  const handleNavigateToEvidence = (controlCode: string) => {
    setPreselectedControlCode(controlCode);
    setActiveSubTab('evidence');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans text-slate-900">
      {/* Navigation Header */}
      <Navbar
        activeMainTab={activeMainTab}
        onChangeMainTab={setActiveMainTab}
        activeSubTab={activeSubTab}
        onChangeSubTab={(subTab) => {
          setPreselectedControlCode(undefined);
          setActiveSubTab(subTab);
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeMainTab === 'SCHEMA_STUDIO' ? (
          <SchemaStudio />
        ) : (
          <>
            {activeSubTab === 'dashboard' && (
              <DashboardView
                controls={controls}
                evidence={evidence}
                telemetry={telemetry}
                onNavigate={(tab) => {
                  setPreselectedControlCode(undefined);
                  setActiveSubTab(tab);
                }}
                onOpenSchemaStudio={() => setActiveMainTab('SCHEMA_STUDIO')}
              />
            )}

            {activeSubTab === 'controls' && (
              <ControlsView
                onAttemptRestrictedAction={triggerRbacGuard}
                onNavigateToEvidence={handleNavigateToEvidence}
              />
            )}

            {activeSubTab === 'evidence' && (
              <EvidenceLockerView
                controls={controls}
                onAttemptRestrictedAction={triggerRbacGuard}
                preselectedControlCode={preselectedControlCode}
              />
            )}

            {activeSubTab === 'telemetry' && (
              <MonitoringView
                onAttemptRestrictedAction={triggerRbacGuard}
              />
            )}

            {activeSubTab === 'auditor' && (
              <AuditorPortalView
                onAttemptRestrictedAction={triggerRbacGuard}
              />
            )}

            {activeSubTab === 'billing' && (
              <BillingView
                onAttemptRestrictedAction={triggerRbacGuard}
                onPlanUpdated={() => {}}
              />
            )}

            {activeSubTab === 'api-tester' && (
              <ApiTesterView />
            )}
          </>
        )}
      </main>

      {/* Corporate Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#00205b]">Grimsky Readiness</span>
            <span>• Multi-Tenant Compliance & Audit Architecture</span>
          </div>
          <div>
            Founded by <strong className="text-slate-800">Caroline Ikiriinya</strong>
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            PostgreSQL • Supabase RLS • Hierarchical S3 Lockers
          </div>
        </div>
      </footer>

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
