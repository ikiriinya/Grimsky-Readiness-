import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  FileText,
  Activity,
  ArrowUpRight,
  Database,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { Organization, MembershipRole, Control, EvidenceItem, TelemetryCheck } from '../types/schema';
import { FRAMEWORKS } from '../data/complianceData';

import { useAuthSession } from '../context/AuthSessionContext';

interface DashboardViewProps {
  controls: Control[];
  evidence: EvidenceItem[];
  telemetry: TelemetryCheck[];
  onNavigate: (tab: string) => void;
  onOpenSchemaStudio: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  controls,
  evidence,
  telemetry,
  onNavigate,
  onOpenSchemaStudio,
}) => {
  const { perspective, backendRole, currentOrg } = useAuthSession();

  // Compute Readiness Metrics
  const totalControls = controls.length;
  const implementedCount = controls.filter((c) => c.status === 'IMPLEMENTED').length;
  const inProgressCount = controls.filter((c) => c.status === 'IN_PROGRESS').length;
  const readinessPercent = Math.round((implementedCount / (totalControls || 1)) * 100);

  const passingTelemetry = telemetry.filter((t) => t.lastStatus === 'PASS').length;
  const totalTelemetry = telemetry.length;

  return (
    <div className="space-y-6">
      {/* Executive Welcome & Architectural Notice */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-blue-50 via-indigo-50/30 to-transparent rounded-bl-full pointer-events-none -z-0" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider font-mono">
                Perspective: {perspective} ({backendRole})
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Tenant: {currentOrg.name} ({currentOrg.slug})
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {currentOrg.name} — Compliance Operations
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Real-time audit posture powered by <span className="font-semibold text-slate-900">Grimsky Readiness</span>. 
              Controls map dynamically across 40+ compliance frameworks with continuous cloud telemetry 
              and hierarchical S3 evidence lockers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('controls')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00205b] hover:bg-[#001740] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Layers className="w-4 h-4" />
              Review Controls Matrix
            </button>
            <button
              onClick={onOpenSchemaStudio}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors"
            >
              <Database className="w-4 h-4 text-emerald-600" />
              Inspect Prisma & RLS Schema
            </button>
          </div>
        </div>

        {/* Architecture & Leadership Callout */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              Platform Architecture founded by <strong className="text-slate-700 font-semibold">Caroline Ikiriinya</strong> (Lead Compliance & Risk Architect).
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            PostgreSQL RLS • S3 Vault: <code className="text-slate-700">{currentOrg.slug}/controls/*</code>
          </span>
        </div>
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Overall Audit Readiness */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Audit Readiness Score
            </span>
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 tracking-tight font-sans">
                {readinessPercent}%
              </span>
              <span className="text-xs font-medium text-emerald-600">Audit-Ready</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 mt-3 overflow-hidden">
              <div
                className="bg-emerald-600 h-2 rounded-full transition-all duration-500"
                style={{ width: `${readinessPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {implementedCount} of {totalControls} core baseline controls satisfied
            </p>
          </div>
        </div>

        {/* Controls Status Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Controls Breakdown
            </span>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <Layers className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Implemented
              </span>
              <span className="font-semibold text-slate-900">{implementedCount}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> In Progress
              </span>
              <span className="font-semibold text-slate-900">{inProgressCount}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-600 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-300" /> Not Started
              </span>
              <span className="font-semibold text-slate-900">
                {totalControls - implementedCount - inProgressCount}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-100 flex justify-between text-[11px] text-slate-500">
              <span>Dynamic Cross-Mapping:</span>
              <span className="font-semibold text-blue-700">Multi-Framework</span>
            </div>
          </div>
        </div>

        {/* Automated Telemetry Health */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Continuous Telemetry
            </span>
            <span className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <Activity className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 tracking-tight font-sans">
                {passingTelemetry}/{totalTelemetry}
              </span>
              <span className="text-xs font-medium text-emerald-600">Tests Passing</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 mt-3 overflow-hidden">
              <div
                className="bg-indigo-600 h-2 rounded-full transition-all duration-500"
                style={{ width: `${(passingTelemetry / (totalTelemetry || 1)) * 100}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              AWS, GitHub, Google Workspace, MDM fleet
            </p>
          </div>
        </div>

        {/* S3 Evidence Locker Vault */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Evidence Locker (S3)
            </span>
            <span className="p-2 bg-teal-50 text-teal-600 rounded-lg">
              <FileText className="w-5 h-5" />
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900 tracking-tight font-sans">
                {evidence.length}
              </span>
              <span className="text-xs font-medium text-teal-700">Verified Files</span>
            </div>
            <p className="text-xs text-slate-600 mt-2 truncate font-mono">
              Bucket: <span className="text-slate-900 font-medium">grimsky-compliance-evidence</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1 font-mono truncate">
              Prefix: {currentOrg.id.slice(0, 8)}.../controls/*
            </p>
          </div>
        </div>
      </div>

      {/* Active Frameworks Scope */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Active Framework Scopes & Audit Targets
            </h2>
            <p className="text-xs text-slate-500">
              Unified control testing satisfies multiple frameworks simultaneously (Test once, audit many).
            </p>
          </div>
          <button
            onClick={() => onNavigate('controls')}
            className="text-xs font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
          >
            View Framework Matrix <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FRAMEWORKS.filter((fw) => currentOrg.activeFrameworks.includes(fw.code)).map((fw) => {
            // Mock individual framework readiness
            const mockProgress = fw.code === 'SOC2' ? 94 : fw.code === 'ISO27001' ? 88 : fw.code === 'GDPR' ? 92 : fw.code === 'KDPA' ? 89 : 85;
            return (
              <div
                key={fw.id}
                className="p-4 rounded-lg border border-slate-200 hover:border-blue-300 transition-colors bg-slate-50/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#00205b] px-2 py-0.5 rounded bg-blue-100/70 border border-blue-200">
                    {fw.code}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {mockProgress}% Ready
                  </span>
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">{fw.name}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mt-1">{fw.description}</p>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-blue-600 h-1.5 rounded-full"
                    style={{ width: `${mockProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                  <span>{fw.jurisdiction}</span>
                  <span className="font-mono">{fw.totalControls} Controls</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fast Telemetry Alerts & Live Checks Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Telemetry Stream */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Automated Continuous Monitoring Stream
              </h2>
            </div>
            <button
              onClick={() => onNavigate('telemetry')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
            >
              All Telemetry Checks <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {telemetry.slice(0, 4).map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      t.lastStatus === 'PASS'
                        ? 'bg-emerald-500'
                        : t.lastStatus === 'WARN'
                        ? 'bg-amber-500'
                        : 'bg-red-500'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs text-slate-900">{t.checkName}</span>
                      <span className="font-mono text-[10px] px-1.5 rounded bg-slate-100 text-slate-600">
                        {t.integrationProvider}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate max-w-md mt-0.5">
                      {t.description}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                      t.lastStatus === 'PASS'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {t.lastStatus}
                  </span>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">{t.durationMs}ms</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Auditor Portal Quick Access Card */}
        <div className="bg-gradient-to-br from-[#00205b] to-slate-900 text-white rounded-xl shadow-xs p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30 text-[10px] font-mono tracking-wider uppercase">
              Auditor Portal Gateway
            </span>
            <h3 className="text-lg font-bold">
              Secure Auditor Share Tokens
            </h3>
            <p className="text-xs text-blue-200/80 leading-relaxed">
              Generate time-limited, read-only audit share links (<code className="text-teal-300 font-mono">/api/v1/auditor-share/{`{token}`}</code>) with cryptographic token hashes and download watermarking.
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-blue-900/60">
            <div className="bg-blue-950/80 p-3 rounded-lg border border-blue-800/60 text-xs font-mono text-blue-300 flex items-center justify-between">
              <span>Active Tokens:</span>
              <span className="text-white font-bold">2 Issued</span>
            </div>
            <button
              onClick={() => onNavigate('auditor')}
              className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2"
            >
              Open Auditor Token Manager
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
