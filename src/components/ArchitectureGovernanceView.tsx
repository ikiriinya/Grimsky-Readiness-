// ==============================================================================
// GRIMSKY READINESS — Platform Architecture, Governance & Verification View
// Founder & Lead Architect: Caroline Ikiriinya
//
// Administrative governance workspace under Settings -> Architecture & Governance.
// Inspects 3-Tier Admin Boundaries, Global Knowledge Registry, 16 Business Rules,
// Common Approvals & Snapshots, Data Governance (contractual vs actual region),
// Migration Dependencies, and runs the live Multi-Tenant Verification Suite.
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Layers,
  BookOpen,
  GitBranch,
  Database,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lock,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { useAuthSession } from '../context/AuthSessionContext';
import { ADMINISTRATIVE_BOUNDARIES } from '../config/rbacPolicy';
import { BUSINESS_RULES_REGISTRY } from '../services/businessRulesRegistry';
import { globalKnowledgeRegistry } from '../services/globalKnowledgeRegistry';
import { ACTUAL_INFRASTRUCTURE_REGION } from '../services/dataGovernanceAndDocumentsService';
import {
  ArchitectureVerificationReport,
  runArchitectureVerificationSuite,
} from '../services/architectureVerificationSuite';
import { masterDataRegistry, PRODUCT_MODULES_MASTER } from '../services/masterDataRegistry';
import { ORGANIZATIONAL_LIFECYCLE_POLICIES } from '../services/organizationalLifecycleService';
import { RECORD_LIFECYCLE_DEFINITIONS } from '../config/recordLifecyclePolicy';
import { ENTERPRISE_CONFIGURATION_DOMAINS } from '../config/enterpriseConfigRegistry';
import { assessmentScopeService } from '../services/assessmentScopeService';
import { SHARED_REPORT_CATALOG } from '../services/sharedReportingService';
import { EXTERNAL_INTEGRATION_CONTRACTS } from '../services/externalIntegrationArchitecture';

type GovernanceTab =
  | 'ADMIN_TIERS'
  | 'GLOBAL_KNOWLEDGE'
  | 'ENTERPRISE_ARCH'
  | 'RULES_AND_WORKFLOWS'
  | 'DATA_GOVERNANCE'
  | 'MIGRATIONS'
  | 'VERIFICATION';

export const ArchitectureGovernanceView: React.FC = () => {
  const { currentOrg, fetchApi } = useAuthSession();
  const [activeTab, setActiveTab] = useState<GovernanceTab>('ADMIN_TIERS');
  const [verificationReport, setVerificationReport] = useState<ArchitectureVerificationReport | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);
  const [livePlatformStatus, setLivePlatformStatus] = useState<{
    adapterMode?: string;
    environment?: string;
    workflowTasksCount?: number;
    approvalsCount?: number;
    snapshotsCount?: number;
    dataGovernance?: any;
  } | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const knowledgeSnapshot = globalKnowledgeRegistry.getSnapshot();

  const loadLivePlatformMetadata = useCallback(async () => {
    setLoadingLive(true);
    try {
      const [boundsRes, wfRes, apprRes, snapRes, dgRes] = await Promise.all([
        fetchApi('/api/v1/platform/admin-boundaries'),
        fetchApi('/api/v1/platform/workflows'),
        fetchApi('/api/v1/platform/approvals'),
        fetchApi('/api/v1/platform/snapshots'),
        fetchApi('/api/v1/platform/data-governance'),
      ]);

      const [bounds, wf, appr, snap, dg] = await Promise.all([
        boundsRes.json().catch(() => ({})),
        wfRes.json().catch(() => ({})),
        apprRes.json().catch(() => ({})),
        snapRes.json().catch(() => ({})),
        dgRes.json().catch(() => ({})),
      ]);

      setLivePlatformStatus({
        adapterMode: bounds.meta?.adapterMode || 'DEVELOPMENT_IN_MEMORY_ADAPTER',
        environment: bounds.data?.environmentPolicy?.environment || 'DEVELOPMENT',
        workflowTasksCount: wf.data?.tasks?.length ?? 0,
        approvalsCount: appr.data?.approvals?.length ?? 0,
        snapshotsCount: snap.data?.snapshots?.length ?? 0,
        dataGovernance: dg.data?.profile || null,
      });
    } catch {
      // Non-fatal in case session is transitioning
    } finally {
      setLoadingLive(false);
    }
  }, [fetchApi]);

  useEffect(() => {
    void loadLivePlatformMetadata();
  }, [currentOrg.id, loadLivePlatformMetadata]);

  const handleRunVerificationSuite = async () => {
    setRunningSuite(true);
    try {
      const report = await runArchitectureVerificationSuite();
      setVerificationReport(report);
    } finally {
      setRunningSuite(false);
    }
  };

  const tabs: { id: GovernanceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ADMIN_TIERS', label: '3 Admin Levels & External Assurance', icon: Lock },
    { id: 'GLOBAL_KNOWLEDGE', label: 'Global Knowledge Registry', icon: BookOpen },
    { id: 'ENTERPRISE_ARCH', label: 'MDM, Lifecycles, Scopes & Contracts', icon: Layers },
    { id: 'RULES_AND_WORKFLOWS', label: 'Business Rules (16) & Workflow', icon: GitBranch },
    { id: 'DATA_GOVERNANCE', label: 'Data Governance & Storage', icon: Globe },
    { id: 'MIGRATIONS', label: 'Migration Plan (001–006)', icon: Database },
    { id: 'VERIFICATION', label: 'Multi-Tenant Verification', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200 font-semibold">
                Platform Architecture & Governance
              </span>
              <span className="text-slate-500">
                Adapter: <strong className="text-slate-800">{livePlatformStatus?.adapterMode || 'DEVELOPMENT_IN_MEMORY_ADAPTER'}</strong>
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500">
                Env: <strong className="text-slate-800">{livePlatformStatus?.environment || 'DEVELOPMENT'}</strong>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Pre-Backend Stabilization, Governance & Isolation Controls
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Centralized registry of Grimsky&apos;s administrative boundaries, Global Knowledge architecture, 16 platform-governed business rules, data residency honesty, migration order dependencies, and automated multi-tenant isolation checks.
            </p>
          </div>

          <button
            onClick={() => void loadLivePlatformMetadata()}
            disabled={loadingLive}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 self-start lg:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
            Refresh Metadata
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#00205b] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Three Administrative Levels & Independent External Assurance Environment */}
      {activeTab === 'ADMIN_TIERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {ADMINISTRATIVE_BOUNDARIES.map((tier) => (
            <div
              key={tier.tier}
              className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200">
                    {tier.tier}
                  </span>
                  <span className="font-mono text-[10px] text-emerald-700 font-semibold">
                    MFA AAL2 Required
                  </span>
                </div>
                <h2 className="text-sm font-bold text-slate-900">{tier.label}</h2>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Authorized Responsibilities
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                    {tier.responsibilities.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                    Explicit Security Exclusions
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                    {tier.explicitExclusions.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] font-mono text-slate-600">
                Client Docs Policy:{' '}
                <strong className="text-[#00205b]">{tier.clientDocumentAccessPolicy}</strong>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Centralized Global Knowledge Registry */}
      {activeTab === 'GLOBAL_KNOWLEDGE' && (
        <div className="space-y-5">
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 text-xs text-[#00205b]">
            <strong>Global vs. Client Separation Invariant:</strong> Regulatory frameworks, obligations, common controls, GRAM methodology, and templates live in the centrally governed Global Knowledge Registry. Publishing an amendment emits client review notices and <strong>never overwrites</strong> historical locked client assessments.
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Frameworks</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{knowledgeSnapshot.frameworks.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Global Obligations</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{knowledgeSnapshot.obligations.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Common Controls</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{knowledgeSnapshot.commonControls.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Jurisdictions</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{knowledgeSnapshot.jurisdictions.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Global Templates</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{knowledgeSnapshot.templates.length}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00205b]" />
              Versioned Global Regulatory Frameworks
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Framework</th>
                    <th className="py-2.5 px-4">Semantic Version</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 px-4">Obligations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {knowledgeSnapshot.frameworks.map((fw) => (
                    <tr key={fw.id}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#00205b]">{fw.code}</td>
                      <td className="py-2.5 px-4 text-slate-800 font-medium">{fw.name}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{fw.version.semanticVersion}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold">
                          {fw.version.versionState}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{fw.obligationCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: Enterprise Architecture Registries (MDM, Lifecycles, Scopes, Reports, Integrations) */}
      {activeTab === 'ENTERPRISE_ARCH' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">MDM Domains</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {masterDataRegistry.getAllDomainDescriptors().length}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">{PRODUCT_MODULES_MASTER.length} Commercial Modules</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Record Lifecycles</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {Object.keys(RECORD_LIFECYCLE_DEFINITIONS).length}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Guarded transitions</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Org Lifecycle Ops</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {ORGANIZATIONAL_LIFECYCLE_POLICIES.length}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Cross-tenant blocked</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Config Domains</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {ENTERPRISE_CONFIGURATION_DOMAINS.length}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Versioned + MFA gated</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Shared Reports</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{SHARED_REPORT_CATALOG.length}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">Workpapers redacted</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Integration Contracts</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{EXTERNAL_INTEGRATION_CONTRACTS.length}</div>
              <div className="text-[10px] text-amber-700 mt-0.5">Contract-only (0 mock live)</div>
            </div>
          </div>

          {/* Multi-Scope GRAM Assessments for Current Org */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-900">
                Multi-Scope GRAM Assessments ({currentOrg.name})
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Shared-control deduplication + explicit aggregation guard
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {assessmentScopeService.listAssessmentsForOrg(currentOrg.id).map((scope) => {
                const dedup = assessmentScopeService.deduplicateSharedControlsForScope(scope.scopedControls);
                return (
                  <div key={scope.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#00205b] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {scope.scopeKind}
                        </span>
                        <span className="font-bold text-slate-900">{scope.title}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {scope.status}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        Period: {scope.assessmentPeriodStart} to {scope.assessmentPeriodEnd} · Methodology:{' '}
                        <span className="font-mono">{scope.methodologyVersion}</span> · Frameworks:{' '}
                        {Object.keys(scope.applicableFrameworkVersions).join(', ')}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[11px] shrink-0">
                      <div className="font-bold text-slate-900">Score: {scope.calculatedReadinessIndex}%</div>
                      <div className="text-slate-500">
                        {dedup.uniqueControlCount} unique controls ({dedup.duplicateMappingsEliminated} dupes eliminated)
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* External Integration Contracts (Honest Contract-Only Status) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-900">
                External Integration Architecture (9 Standardized Contracts)
              </span>
              <span className="font-mono text-[11px] text-amber-700 font-semibold">
                Vault Credential References Only · No Fabricated Live Connections
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4">
              {EXTERNAL_INTEGRATION_CONTRACTS.map((ic) => (
                <div key={ic.category} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold text-[#00205b]">{ic.category}</span>
                    <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                      {ic.availabilityStatus}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">{ic.displayName}</div>
                  <div className="text-[11px] text-slate-600">
                    Auth: {ic.authMethod} · Modules: {ic.targetModules.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 16 Platform-Governed Business Rules & Workflow Engine */}
      {activeTab === 'RULES_AND_WORKFLOWS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Active Workflow Tasks ({currentOrg.name})</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{livePlatformStatus?.workflowTasksCount ?? 0}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Approval Records (9-State + SoD)</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{livePlatformStatus?.approvalsCount ?? 0}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Locked Historical Snapshots</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{livePlatformStatus?.snapshotsCount ?? 0}</div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-900">
                Centralized Platform Business Rules Registry ({BUSINESS_RULES_REGISTRY.length} Rules)
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Client-modifiable: FALSE · Idempotent Execution
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {BUSINESS_RULES_REGISTRY.map((rule) => (
                <div key={rule.ruleId} className="p-4 text-xs flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#00205b] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        {rule.ruleId}
                      </span>
                      <span className="font-bold text-slate-900">{rule.name}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {rule.triggerEvent}
                      </span>
                    </div>
                    <p className="text-slate-600">{rule.conditionsSummary}</p>
                    <p className="text-[11px] text-slate-500">
                      Actions: {rule.requiredActions.join(' · ')}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[11px] space-y-1">
                    <div className="font-bold text-slate-800">Owner: {rule.responsibleRole}</div>
                    <div className="text-slate-500">SLA: {rule.slaDays}d · {rule.priority}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Data Governance & Private Storage */}
      {activeTab === 'DATA_GOVERNANCE' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-slate-500 font-bold">
                Actual Infrastructure Region (Verified)
              </div>
              <div className="text-sm font-bold text-[#00205b]">
                {livePlatformStatus?.dataGovernance?.actualInfrastructureRegion || ACTUAL_INFRASTRUCTURE_REGION}
              </div>
              <p className="text-slate-600 leading-relaxed">
                Grimsky strictly distinguishes requested contractual data residency preferences from actual deployed Supabase hosting region so residency claims are never misrepresented.
              </p>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-slate-500 font-bold">
                Cancellation & Legal Hold Preservation Policy
              </div>
              <div className="text-sm font-bold text-emerald-800">
                autoDeleteOnCancellation: FALSE (Read-Only Preservation)
              </div>
              <p className="text-slate-600 leading-relaxed">
                Subscription cancellation or suspension never auto-deletes organizational audit records, evidence manifests, or immutable assessment snapshots. Export & retention follow contractual legal hold rules.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-900 text-slate-200 font-mono text-[11px] space-y-1.5">
            <div className="text-teal-300 font-bold">Private Supabase Storage Architecture (Non-Public Buckets)</div>
            <div>Bucket: grimsky-compliance-evidence (publicAccessible: false)</div>
            <div>Canonical Path: org/{`{organizationId}`}/{`{documentType}`}/{`{documentId}`}/v{`{version}`}/{`{sanitizedFilename}`}</div>
            <div>Verification Invariant: Upload sets status = UPLOADED_UNVERIFIED; independent reviewer required for VERIFIED.</div>
          </div>
        </div>
      )}

      {/* TAB 5: Database Migration Dependencies & Conflict Guard */}
      {activeTab === 'MIGRATIONS' && (
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm">
                Critical Pre-Execution Conflict Guard: Uncoordinated Draft Migrations 002–012
              </div>
              <p className="leading-relaxed">
                Legacy draft files <code className="font-mono bg-amber-100 px-1 rounded">supabase/migrations/002_authentication_and_memberships.sql</code> through <code className="font-mono bg-amber-100 px-1 rounded">012_security_and_access_policies.sql</code> predate the hardened Migration 001 (<code className="font-mono bg-amber-100 px-1 rounded">20261209024800_001_organizational_identity.sql</code>) and reference incompatible helper functions (<code className="font-mono">public.auth_user_id()</code> instead of <code className="font-mono">grimsky_internal.*</code>). Do <strong>NOT</strong> execute legacy 002–012 directly; archive/remove them before applying the 8 aligned timestamped migrations below (78 tables total).
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Authoritative 8-Step Sequential Migration Plan (78 Tables — Not Yet Executed Remotely)
            </div>
            <div className="divide-y divide-slate-100">
              {[
                { seq: '001 (13 tables)', file: '20261209024800_001_organizational_identity.sql', status: 'REVIEWED_READY', notes: 'Core identity, clients, tenants, organizations, org units, RBAC, memberships, advisor assignments, commercial entitlements, grimsky_internal helpers, and commercial column protection triggers.' },
                { seq: '001b (3 tables)', file: '20261209033000_001b_invitations_access_requests_and_auth_events.sql', status: 'REVIEWED_READY', notes: 'Invitation tokens, access requests, and authentication security events aligned with Migration 001.' },
                { seq: '001c (13 tables)', file: '20261209040000_001c_external_assurance_and_auditor_portal.sql', status: 'REVIEWED_READY', notes: 'Independent External Assurance & Auditor Portal tables, audit firms, engagement scopes, immutability triggers, confidential workpapers isolation RLS, and INTERNAL_AUDITOR separation.' },
                { seq: '002 (15 tables)', file: '20261209050000_002_global_knowledge_and_master_data.sql', status: 'REVIEWED_READY', notes: 'Versioned global frameworks, obligations, common controls, GRAM methodology, jurisdictions, authorities, industries, risk/document classifications, templates, and regulatory alerts.' },
                { seq: '003 (9 tables)', file: '20261209060000_003_assessments_controls_and_readiness_engine.sql', status: 'REVIEWED_READY', notes: 'Org frameworks, multi-scope GRAM assessments, org controls, cross-framework mappings, indicator evaluations, observations, readiness gates, immutable snapshots, and remediation actions.' },
                { seq: '004 (6 tables)', file: '20261209070000_004_documents_evidence_and_approvals.sql', status: 'REVIEWED_READY', notes: 'Shared private documents, immutable document versions, compliance evidence artifacts, entity linkage, and 9-state approvals with DB-enforced SoD & optimistic concurrency triggers.' },
                { seq: '005 (12 tables)', file: '20261209080000_005_risks_governance_workforce_and_trust.sql', status: 'REVIEWED_READY', notes: 'Unified risk register, treatments, governance policies, attestations, committee decisions, workforce trainings, internal audits, vendors, continuous monitoring, and trust center disclosures.' },
                { seq: '006 (7 tables)', file: '20261209090000_006_workflows_notifications_integrations_and_governance.sql', status: 'REVIEWED_READY', notes: 'Idempotent workflow events, tasks, redacted notifications, append-only audit logs, data governance profiles, enterprise config versions, vault-only integrations, and cross-tenant transfer guards.' },
              ].map((m) => (
                <div key={m.seq} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{m.seq} · {m.file}</div>
                    <p className="text-slate-600 mt-0.5">{m.notes}</p>
                  </div>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 self-start sm:self-center bg-emerald-100 text-emerald-800">
                    {m.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Multi-Tenant & Architecture Verification Suite */}
      {activeTab === 'VERIFICATION' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900">
                Automated Architecture, Multi-Tenant Isolation & Security Verification Suite
              </h2>
              <p className="text-xs text-slate-600">
                Runs all 10 GRAM Readiness Engine tests plus two-org isolation, workflow idempotency, SoD approvals, snapshot immutability, 3-tier admin boundaries, AI sanitization, and live backend 401 probes.
              </p>
            </div>
            <button
              onClick={() => void handleRunVerificationSuite()}
              disabled={runningSuite}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold shrink-0 disabled:opacity-60"
            >
              {runningSuite ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {runningSuite ? 'Running Suite...' : 'Run Verification Suite'}
            </button>
          </div>

          {verificationReport && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
                  <div className="text-emerald-700 font-semibold">Passed</div>
                  <div className="text-2xl font-bold text-emerald-900">{verificationReport.passedCount}</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5">
                  <div className="text-rose-700 font-semibold">Failed</div>
                  <div className="text-2xl font-bold text-rose-900">{verificationReport.failedCount}</div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                  <div className="text-amber-800 font-semibold">Blocked (Pending DB Init)</div>
                  <div className="text-2xl font-bold text-amber-950">{verificationReport.blockedCount}</div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                {verificationReport.checks.map((chk) => (
                  <div key={chk.id} className="p-4 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {chk.status === 'PASS' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                        {chk.status === 'FAIL' && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                        {chk.status === 'BLOCKED_DB_UNINITIALIZED' && (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                        <span className="font-mono text-[11px] font-bold text-slate-500">{chk.id}</span>
                        <span className="font-bold text-slate-900">{chk.title}</span>
                      </div>
                      <p className="text-slate-700 pl-6">{chk.summary}</p>
                      <p className="text-[11px] font-mono text-slate-500 pl-6 break-all">{chk.evidence}</p>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 self-start ${
                        chk.status === 'PASS'
                          ? 'bg-emerald-100 text-emerald-800'
                          : chk.status === 'FAIL'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {chk.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
