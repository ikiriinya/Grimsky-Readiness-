// ==============================================================================
// GRIMSKY READINESS — Platform Administration: Backend Infrastructure Panel
// Founder & Lead Architect: Caroline Ikiriinya
//
// Displays live, non-destructive Supabase connectivity diagnostics across 9
// distinct verification checks, tracks database schema version, last successful
// connection test timestamp, and 12 version-controlled PostgreSQL migrations
// (001–012) without ever exposing secret credentials.
// ==============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  KeyRound,
  HardDrive,
  Server,
  Layers,
  Lock,
  FileCode2,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Info,
  Activity,
  Shield,
  Zap,
} from 'lucide-react';
import { useAuthSession } from '../context/AuthSessionContext';
import { hydrateBrowserSupabaseClient } from '../lib/supabaseClient';
import {
  DiagnosticCheckStatus,
  SupabaseConnectionDiagnosticsReport,
  SupabaseDiagnosticCheck,
  SupabaseDiagnosticCheckId,
} from '../types/supabaseConnection';

interface BackendConnectionStatusViewProps {
  onAttemptRestrictedAction?: (
    action: string,
    requiredRole: 'OWNER' | 'EDITOR',
    policy: string
  ) => void;
}

const CHECK_ICONS: Record<
  SupabaseDiagnosticCheckId,
  React.ComponentType<{ className?: string }>
> = {
  envVarsDetected: KeyRound,
  apiReachable: Server,
  databaseQueriesOperational: Activity,
  schemaInitialized: Database,
  authenticationOperational: Lock,
  databasePersistenceOperational: Layers,
  rlsConfigured: Shield,
  tenantIsolationVerified: ShieldCheck,
  evidenceStorageOperational: HardDrive,
};

function getStatusMeta(status: DiagnosticCheckStatus): {
  label: string;
  badgeClass: string;
  borderClass: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
} {
  switch (status) {
    case 'VERIFIED':
      return {
        label: 'Verified',
        badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        borderClass: 'border-emerald-200/80',
        Icon: CheckCircle2,
        iconClass: 'text-emerald-600',
      };
    case 'PARTIAL':
      return {
        label: 'Partial / Pending',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
        borderClass: 'border-amber-200/80',
        Icon: AlertTriangle,
        iconClass: 'text-amber-600',
      };
    case 'FAILED':
      return {
        label: 'Failed',
        badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
        borderClass: 'border-rose-200/80',
        Icon: XCircle,
        iconClass: 'text-rose-600',
      };
    case 'NOT_CONFIGURED':
    default:
      return {
        label: 'Not Initialized',
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
        borderClass: 'border-slate-200',
        Icon: Clock,
        iconClass: 'text-slate-500',
      };
  }
}

export const BackendConnectionStatusView: React.FC<BackendConnectionStatusViewProps> = ({
  onAttemptRestrictedAction,
}) => {
  const { fetchApi, backendRole, perspective } = useAuthSession();
  const [report, setReport] = useState<SupabaseConnectionDiagnosticsReport | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(true);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'DIAGNOSTICS' | 'MIGRATIONS' | 'SCHEMA_GAPS'>(
    'DIAGNOSTICS'
  );
  const [expandedMigration, setExpandedMigration] = useState<string | null>(
    '001_organizational_identity.sql'
  );
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [browserClientHydrated, setBrowserClientHydrated] = useState<boolean>(false);

  const loadDiagnostics = useCallback(
    async (mode: 'GET' | 'POST') => {
      if (mode === 'POST' && backendRole !== 'OWNER') {
        onAttemptRestrictedAction?.(
          'Test Live Supabase Backend Connection',
          'OWNER',
          'admin_supabase_diagnostics_owner_only'
        );
        return;
      }

      if (mode === 'POST') {
        setIsTesting(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMsg(null);

      try {
        const endpoint =
          mode === 'POST'
            ? '/api/v1/admin/supabase/diagnostics'
            : '/api/v1/admin/supabase/status';

        const response = await fetchApi(endpoint, { method: mode });
        const json = await response.json().catch(() => null);

        if (!response.ok || !json?.success || !json?.report) {
          throw new Error(
            json?.message ||
              json?.error ||
              `Backend diagnostic request failed (HTTP ${response.status}). Demonstration data was not substituted.`
          );
        }

        const nextReport: SupabaseConnectionDiagnosticsReport = json.report;
        setReport(nextReport);

        if (nextReport.checks.envVarsDetected.status === 'VERIFIED') {
          const client = await hydrateBrowserSupabaseClient();
          setBrowserClientHydrated(Boolean(client));
        } else {
          setBrowserClientHydrated(false);
        }
      } catch (err: any) {
        setErrorMsg(
          err?.message ||
            'Unable to reach backend diagnostic endpoint. No demonstration fallback was substituted.'
        );
      } finally {
        setIsRefreshing(false);
        setIsTesting(false);
      }
    },
    [fetchApi, backendRole, onAttemptRestrictedAction]
  );

  useEffect(() => {
    loadDiagnostics('GET');
  }, [loadDiagnostics]);

  const handleCopySql = (filename: string, sql?: string) => {
    if (!sql) return;
    navigator.clipboard?.writeText(sql);
    setCopiedFile(filename);
    setTimeout(() => setCopiedFile(null), 2200);
  };

  const orderedChecks: SupabaseDiagnosticCheck[] = report
    ? [
        report.checks.envVarsDetected,
        report.checks.apiReachable,
        report.checks.databaseQueriesOperational,
        report.checks.schemaInitialized,
        report.checks.authenticationOperational,
        report.checks.databasePersistenceOperational,
        report.checks.rlsConfigured,
        report.checks.tenantIsolationVerified,
        report.checks.evidenceStorageOperational,
      ]
    : [];

  const verifiedCount = orderedChecks.filter((c) => c.status === 'VERIFIED').length;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-[#00205b] text-white rounded-xl p-6 shadow-sm border border-blue-950/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-blue-200 font-mono">
              <Database className="w-4 h-4 text-teal-300" />
              <span>Platform Administration · Supabase PostgreSQL & Security</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Backend Infrastructure
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 max-w-3xl leading-relaxed">
              Live connectivity diagnostics, schema version tracking, tenant isolation verification, and
              version-controlled PostgreSQL migrations (001–012) for all five Grimsky Readiness modules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => loadDiagnostics('GET')}
              disabled={isRefreshing || isTesting}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Status'}</span>
            </button>
            <button
              onClick={() => loadDiagnostics('POST')}
              disabled={isRefreshing || isTesting}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-[#00205b] hover:bg-blue-50 rounded-lg text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Zap className={`w-3.5 h-3.5 ${isTesting ? 'animate-pulse' : ''}`} />
              <span>{isTesting ? 'Testing Connection...' : 'Test Connection'}</span>
            </button>
          </div>
        </div>

        {/* Infrastructure Summary Strip */}
        {report && (
          <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white/10 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] text-blue-200 font-mono">Connection & Runtime Mode</div>
              <div className="mt-1 font-bold text-white flex items-center gap-1.5">
                {report.runtimeMode === 'DATABASE_CONNECTED' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>Database-Connected Ready</span>
                  </>
                ) : report.runtimeMode === 'DATABASE_DEGRADED' ? (
                  <>
                    <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>Database Degraded</span>
                  </>
                ) : (
                  <>
                    <Info className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Demonstration Mode</span>
                  </>
                )}
              </div>
              <div className="text-[11px] text-blue-200/80 mt-0.5 truncate" title={report.projectHost || undefined}>
                Host: {report.projectHost || 'Not Configured'}
              </div>
            </div>

            <div className="bg-white/10 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] text-blue-200 font-mono">Last Successful Connection Test</div>
              <div className="mt-1 font-semibold text-white font-mono text-xs tabular-nums">
                {report.lastSuccessfulConnectionTest
                  ? new Date(report.lastSuccessfulConnectionTest).toLocaleString()
                  : 'Not Yet Verified'}
              </div>
              <div className="text-[11px] text-blue-200/80 mt-0.5">
                {verifiedCount} / 9 Live Checks Verified · Browser Client:{' '}
                {browserClientHydrated ? 'Ready' : 'Inactive'}
              </div>
            </div>

            <div className="bg-white/10 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] text-blue-200 font-mono">Database Schema Version</div>
              <div
                className="mt-1 font-semibold text-white text-xs truncate"
                title={report.databaseSchemaVersion}
              >
                {report.databaseSchemaVersion}
              </div>
              <div className="text-[11px] text-blue-200/80 mt-0.5 font-mono tabular-nums">
                Tables Verified: {report.schemaAudit.detectedTablesCount} /{' '}
                {report.schemaAudit.expectedTablesCount}
              </div>
            </div>

            <div className="bg-white/10 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] text-blue-200 font-mono">Migration Status</div>
              <div className="mt-1 font-bold text-white font-mono text-base tabular-nums">
                {report.migrationStatus.summaryLabel}
              </div>
              <div className="text-[11px] text-blue-200/80 mt-0.5">
                {report.migrationStatus.pendingCount === 0
                  ? 'All 12 migrations verified'
                  : `${report.migrationStatus.pendingCount} migrations pending execution`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Error Banner (Never Silently Substitutes Demonstration Data) */}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-sm text-rose-900">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <div className="font-semibold">Backend Infrastructure Diagnostic Error</div>
            <p className="text-xs text-rose-800 leading-relaxed">{errorMsg}</p>
            <p className="text-[11px] text-rose-700 font-mono">
              Active Perspective: {perspective} ({backendRole}) · Strict Mode: Demonstration data is never substituted on database errors.
            </p>
          </div>
        </div>
      )}

      {/* Mode Separation Notice */}
      {report && report.demonstrationDataActive && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-amber-950">
              Phase 1 Mode Separation: Demonstration Mode Preserved Until Migrations & Phase 2 Cutover
            </div>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              All five modules (Assess, Risk, Govern, Assurance, Trust), the Grimsky Readiness Engine (GRAM),
              Advisor Console, and Auditor Portal continue operating normally in Demonstration Mode. Live database
              status is strictly verified against real Supabase responses—never simulated.
            </p>
          </div>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'DIAGNOSTICS', label: 'Live Connectivity Diagnostics (9 Checks)', icon: Server },
          {
            id: 'MIGRATIONS',
            label: `PostgreSQL Migrations (${report?.migrationStatus.summaryLabel || '0 / 12 Applied'})`,
            icon: FileCode2,
          },
          {
            id: 'SCHEMA_GAPS',
            label: `5-Module Schema & RLS Audit (${report?.schemaGaps.length || 6})`,
            icon: Layers,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#00205b] text-white shadow-2xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Loading State */}
      {isRefreshing && !report && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-[#00205b] mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            Running live Supabase backend infrastructure diagnostics...
          </div>
          <p className="text-xs text-slate-500">
            Checking environment variables, HTTPS API reachability, PostgREST queries, 48-table schema,
            GoTrue auth, persistence, RLS, tenant isolation, and private evidence storage.
          </p>
        </div>
      )}

      {/* TAB 1: LIVE 9-POINT CONNECTION DIAGNOSTICS */}
      {report && activeTab === 'DIAGNOSTICS' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {orderedChecks.map((check) => {
              const CategoryIcon = CHECK_ICONS[check.id];
              const meta = getStatusMeta(check.status);
              const StatusIcon = meta.Icon;

              return (
                <div
                  key={check.id}
                  className={`bg-white rounded-xl border ${meta.borderClass} p-4 shadow-2xs flex flex-col justify-between space-y-3`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-slate-100 text-[#00205b] shrink-0">
                          <CategoryIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-slate-900 leading-tight">
                            {check.label}
                          </h3>
                          {check.latencyMs !== undefined && (
                            <span className="text-[11px] font-mono text-slate-500">
                              {check.latencyMs}ms
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${meta.badgeClass}`}
                      >
                        <StatusIcon className={`w-3 h-3 ${meta.iconClass}`} />
                        {meta.label}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-slate-800 leading-snug">
                      {check.summary}
                    </p>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{check.detail}</p>
                  </div>

                  {check.evidence && check.evidence.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      {check.evidence.map((line, idx) => (
                        <div
                          key={idx}
                          className="text-[10px] font-mono text-slate-600 flex items-center gap-1.5"
                        >
                          <span className="text-slate-400">›</span>
                          <span className="truncate" title={line}>
                            {line}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Environment Variables & Required Configuration Steps */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#00205b]" />
                  Environment Configuration (No Secrets Displayed)
                </h3>
                <span className="text-[11px] font-mono text-slate-500">Presence Only</span>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    name: 'VITE_SUPABASE_URL',
                    desc: 'Public HTTPS project URL for frontend client hydration',
                    ok: report.envStatus.viteSupabaseUrlSet,
                    badge: report.envStatus.viteSupabaseUrlSet ? 'DETECTED' : 'NOT SET',
                  },
                  {
                    name: 'VITE_SUPABASE_PUBLISHABLE_KEY',
                    desc: 'Public publishable/anon key only (secret keys blocked)',
                    ok: report.envStatus.viteSupabasePublishableKeySet,
                    badge: report.envStatus.viteSupabasePublishableKeySet
                      ? report.keyClassification
                      : 'NOT SET',
                  },
                  {
                    name: 'SUPABASE_URL',
                    desc: 'Server-side Supabase project HTTPS URL',
                    ok: report.envStatus.supabaseUrlSet,
                    badge: report.envStatus.supabaseUrlSet ? 'DETECTED' : 'NOT SET',
                  },
                  {
                    name: 'SUPABASE_PUBLISHABLE_KEY',
                    desc: 'Server-side publishable key for diagnostic & scoped client calls',
                    ok: report.envStatus.supabasePublishableKeySet,
                    badge: report.envStatus.supabasePublishableKeySet ? 'DETECTED' : 'NOT SET',
                  },
                  {
                    name: 'GEMINI_API_KEY',
                    desc: 'Strictly server-side AI risk summary key (never sent to browser)',
                    ok: report.envStatus.geminiApiKeyConfigured,
                    badge: report.envStatus.geminiApiKeyConfigured
                      ? 'SERVER-ONLY OK'
                      : 'NOT SET',
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded shrink-0 ${
                        item.ok
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ArrowRight className="w-4 h-4 text-[#00205b]" />
                Configuration Requirements & Next Steps
              </h3>
              <ol className="space-y-2.5 text-xs text-slate-700">
                {report.nextRequiredSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-md bg-blue-50 text-[#00205b] border border-blue-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                <div className="font-semibold text-slate-700">Security Guarantee</div>
                <p className="leading-relaxed">
                  Only the public Supabase project URL and publishable key are ever exposed to the browser via{' '}
                  <code className="font-mono">/api/v1/system/supabase-public-config</code>. Service-role keys,
                  database passwords, and <code className="font-mono">GEMINI_API_KEY</code> are never rendered
                  or transmitted to the frontend.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 12 VERSION-CONTROLLED SUPABASE MIGRATIONS */}
      {report && activeTab === 'MIGRATIONS' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-900">
                Version-Controlled PostgreSQL Migrations (
                <code className="font-mono text-[#00205b]">supabase/migrations/001–012</code>)
              </h3>
              <p className="text-xs text-slate-600">
                All 12 migrations are non-destructive (<code className="font-mono">IF NOT EXISTS</code>) and
                enable immediate Row-Level Security + anonymous access revocation upon creating every table.
                Execute sequentially from <code className="font-mono">001</code> to{' '}
                <code className="font-mono">012</code> in the Supabase SQL Editor.
              </p>
            </div>
            <div className="shrink-0 font-mono text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 text-[#00205b] border border-slate-200">
              {report.migrationStatus.summaryLabel}
            </div>
          </div>

          <div className="space-y-2.5">
            {report.migrationFiles.map((mig) => {
              const isOpen = expandedMigration === mig.filename;
              return (
                <div
                  key={mig.filename}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs"
                >
                  <div
                    onClick={() => setExpandedMigration(isOpen ? null : mig.filename)}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 text-slate-400">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#00205b]">
                            {mig.filename}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                              mig.status === 'APPLIED'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {mig.status}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                            Immediate RLS
                          </span>
                          {mig.tablesCreated.length > 0 && (
                            <span className="text-[10px] font-mono text-slate-500">
                              {mig.tablesCreated.length} tables
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-slate-900">{mig.title}</div>
                        <p className="text-xs text-slate-600 leading-relaxed">{mig.description}</p>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {mig.modulesCovered.map((mod) => (
                            <span
                              key={mod}
                              className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                            >
                              {mod}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {mig.sqlContent && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopySql(mig.filename, mig.sqlContent);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold shrink-0 self-end sm:self-center"
                      >
                        {copiedFile === mig.filename ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied SQL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy SQL</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {isOpen && mig.sqlContent && (
                    <div className="border-t border-slate-200 bg-slate-950 text-slate-100 p-4 overflow-x-auto max-h-96 overflow-y-auto">
                      <pre className="text-[11px] font-mono leading-relaxed whitespace-pre">
                        {mig.sqlContent}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: 5-MODULE SCHEMA & RLS GAP AUDIT */}
      {report && activeTab === 'SCHEMA_GAPS' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
            <h3 className="text-sm font-bold text-slate-900">
              Schema, Foreign-Key & Row-Level Security Gap Audit (Baseline Prisma → 48-Table 5-Module Architecture)
            </h3>
            <p className="text-xs text-slate-600">
              Documents every table, foreign key, and RLS policy required to connect all five integrated
              Grimsky Readiness modules and the Central Readiness Engine (GRAM) across migrations 001–012.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {report.schemaGaps.map((gap) => (
              <div
                key={gap.module}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-2xs"
              >
                <h4 className="text-sm font-bold text-[#00205b] border-b border-slate-100 pb-2">
                  {gap.module}
                </h4>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono font-semibold text-slate-500 uppercase">
                    Tables Provisioned ({gap.missingTables.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.missingTables.map((t) => (
                      <code
                        key={t}
                        className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-50 text-[#00205b] border border-blue-200/70"
                      >
                        {t}
                      </code>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono font-semibold text-slate-500 uppercase">
                    Foreign Keys & Column Extensions
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {gap.columnAndFkExtensions.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-blue-700 mt-0.5">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono font-semibold text-slate-500 uppercase">
                    Row-Level Security Requirements
                  </div>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {gap.rlsRequirements.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
