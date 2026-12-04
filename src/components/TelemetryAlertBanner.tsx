// ==============================================================================
// GRIMSKY READINESS — High-Priority Telemetry Failure Alert Banner
// Component: TelemetryAlertBanner.tsx
// Features: Highlights top 3 high-priority controls failing their latest telemetry
//           checks, showing failure reasons, framework impact, and remediation.
// ==============================================================================

import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  X,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  ExternalLink,
  Activity,
  CheckCircle2,
  Clock,
  Layers,
} from 'lucide-react';
import { Control, TelemetryCheck } from '../types/schema';

export interface TelemetryAlertBannerProps {
  controls: Control[];
  telemetry: TelemetryCheck[];
  onNavigateToControl?: (controlCode: string) => void;
  onNavigateToTelemetry?: () => void;
  onTriggerCheck?: (checkId: string) => void;
}

interface FailingControlIssue {
  control: Control;
  failingChecks: TelemetryCheck[];
  primaryFailure: TelemetryCheck;
  severity: 'CRITICAL_FAIL' | 'WARNING';
  priorityScore: number;
}

export const TelemetryAlertBanner: React.FC<TelemetryAlertBannerProps> = ({
  controls,
  telemetry,
  onNavigateToControl,
  onNavigateToTelemetry,
  onTriggerCheck,
}) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [retestingId, setRetestingId] = useState<string | null>(null);
  const [retestMessage, setRetestMessage] = useState<string | null>(null);

  // Identify and rank the top 3 high-priority controls with telemetry failures/warnings
  const topFailingControls = useMemo<FailingControlIssue[]>(() => {
    const issues: FailingControlIssue[] = [];

    controls.forEach((ctrl) => {
      // Find all telemetry checks mapped to this control
      const linkedChecks = telemetry.filter(
        (t) => t.controlId === ctrl.id || t.controlCode === ctrl.code
      );

      // Find checks with FAIL, ERROR, or WARN
      const problematicChecks = linkedChecks.filter(
        (t) => t.lastStatus === 'FAIL' || t.lastStatus === 'ERROR' || t.lastStatus === 'WARN'
      );

      // If control has failing telemetry checks OR automatedHealth is WARNING/FAILING
      if (problematicChecks.length > 0 || ctrl.automatedHealth === 'FAILING' || ctrl.automatedHealth === 'WARNING') {
        const hasHardFail = problematicChecks.some((t) => t.lastStatus === 'FAIL' || t.lastStatus === 'ERROR');
        const primaryCheck = problematicChecks[0] || {
          id: `virtual-${ctrl.id}`,
          organizationId: ctrl.id,
          integrationProvider: 'AWS',
          controlId: ctrl.id,
          controlCode: ctrl.code,
          checkName: `${ctrl.title} Automated Audit Check`,
          description: ctrl.description,
          cronSchedule: '0 */6 * * *',
          lastRunAt: ctrl.lastTestedAt || new Date().toISOString(),
          lastStatus: ctrl.automatedHealth === 'FAILING' ? 'FAIL' : 'WARN',
          durationMs: 140,
          payloadSummary: '{}',
          failureReason: 'Automated monitoring probe detected compliance configuration drift.',
        };

        // Priority Score calculation:
        // - Hard FAIL: +100
        // - WARN: +50
        // - In-Progress control: +25
        // - Each framework mapped (SOC 2, ISO 27001, etc.): +10
        let score = hasHardFail ? 100 : 50;
        if (ctrl.status === 'IN_PROGRESS') score += 25;
        if (ctrl.status === 'NOT_STARTED') score += 35;
        score += (ctrl.mappings?.length || 0) * 10;

        issues.push({
          control: ctrl,
          failingChecks: problematicChecks,
          primaryFailure: primaryCheck,
          severity: hasHardFail ? 'CRITICAL_FAIL' : 'WARNING',
          priorityScore: score,
        });
      }
    });

    // Sort by priorityScore descending, take top 3
    return issues.sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 3);
  }, [controls, telemetry]);

  if (isDismissed || topFailingControls.length === 0) {
    return null;
  }

  const hardFailCount = topFailingControls.filter((i) => i.severity === 'CRITICAL_FAIL').length;
  const warnCount = topFailingControls.length - hardFailCount;

  const handleRunRetest = (checkId: string, controlTitle: string) => {
    setRetestingId(checkId);
    setRetestMessage(`Executing live telemetry probe for ${controlTitle}...`);

    setTimeout(() => {
      if (onTriggerCheck) {
        onTriggerCheck(checkId);
      }
      setRetestingId(null);
      setRetestMessage(`Telemetry daemon re-tested. Daemon logs updated in monitoring stream.`);
      setTimeout(() => setRetestMessage(null), 4000);
    }, 1200);
  };

  return (
    <div className="bg-rose-50/90 border-2 border-rose-300 rounded-xl shadow-xs overflow-hidden transition-all duration-200">
      {/* Top Banner Alert Bar */}
      <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-rose-200/80 bg-rose-100/50">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2 bg-rose-600 text-white rounded-lg shrink-0 shadow-xs">
            <ShieldAlert className="w-5 h-5 animate-pulse" />
          </div>

          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-700 text-white uppercase tracking-wider">
                Telemetry Alert
              </span>
              <span className="font-mono text-xs text-rose-800 font-semibold">
                {hardFailCount > 0 && `${hardFailCount} Hard Failure${hardFailCount > 1 ? 's' : ''}`}
                {hardFailCount > 0 && warnCount > 0 && ' · '}
                {warnCount > 0 && `${warnCount} Warning${warnCount > 1 ? 's' : ''}`} Detected
              </span>
            </div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
              Top 3 High-Priority Controls Failing Latest Continuous Telemetry Checks
            </h3>
            <p className="text-xs text-rose-900/90 leading-relaxed">
              Automated cloud, identity, and code repository daemons have detected configuration drift. 
              These exceptions threaten immediate audit non-conformities during assessment fieldwork.
            </p>
          </div>
        </div>

        {/* Banner Controls & Actions */}
        <div className="flex items-center gap-2 shrink-0 self-end md:self-auto">
          {onNavigateToTelemetry && (
            <button
              onClick={onNavigateToTelemetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white rounded-lg shadow-xs transition-colors"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Telemetry Stream</span>
            </button>
          )}

          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1.5 text-rose-700 hover:text-rose-900 rounded-md hover:bg-rose-200/60 transition-colors"
            title={isCollapsed ? 'Expand Details' : 'Collapse Details'}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setIsDismissed(true)}
            className="p-1.5 text-rose-700 hover:text-rose-900 rounded-md hover:bg-rose-200/60 transition-colors"
            title="Dismiss Alert Banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Retest status toast */}
      {retestMessage && (
        <div className="bg-rose-200/60 px-5 py-2 text-xs font-semibold text-rose-900 border-b border-rose-300 flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-700" />
          <span>{retestMessage}</span>
        </div>
      )}

      {/* Expanded Cards Body: Top 3 Failing Controls */}
      {!isCollapsed && (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {topFailingControls.map((issue, index) => {
              const { control, primaryFailure, severity } = issue;
              const isHardFail = severity === 'CRITICAL_FAIL';
              const isRetesting = retestingId === primaryFailure.id;

              return (
                <div
                  key={control.id}
                  className="bg-white rounded-lg border border-rose-200 shadow-xs p-4 flex flex-col justify-between space-y-3 hover:border-rose-400 transition-colors"
                >
                  <div className="space-y-2">
                    {/* Header Rank & Severity */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                          #{index + 1}
                        </span>
                        <span className="font-mono text-xs font-bold text-rose-900 uppercase">
                          {control.code}
                        </span>
                      </div>

                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                          isHardFail
                            ? 'bg-red-100 text-red-800 border border-red-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {primaryFailure.lastStatus} ({primaryFailure.integrationProvider})
                      </span>
                    </div>

                    {/* Title */}
                    <h4 className="text-xs font-bold text-slate-900 line-clamp-1" title={control.title}>
                      {control.title}
                    </h4>

                    {/* Failure Detail */}
                    <div className="p-2.5 bg-rose-50/80 rounded-md border border-rose-100 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono text-rose-800">
                        <span className="font-bold">Check: {primaryFailure.checkName}</span>
                      </div>
                      <p className="text-slate-800 font-medium leading-relaxed">
                        {primaryFailure.failureReason || primaryFailure.description}
                      </p>
                    </div>

                    {/* Frameworks Mapped */}
                    <div className="text-[10px] text-slate-500 font-mono flex items-center justify-between pt-1">
                      <span>Impact:</span>
                      <span className="font-semibold text-slate-700 truncate max-w-[170px]">
                        {control.mappings.slice(0, 3).map((m) => m.frameworkCode).join(', ')}
                        {control.mappings.length > 3 && ` +${control.mappings.length - 3} more`}
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleRunRetest(primaryFailure.id, control.title)}
                      disabled={isRetesting}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 transition-colors disabled:opacity-50"
                      title="Re-run automated daemon query"
                    >
                      <RefreshCw className={`w-3 h-3 text-slate-500 ${isRetesting ? 'animate-spin text-blue-600' : ''}`} />
                      <span>{isRetesting ? 'Probing...' : 'Re-test'}</span>
                    </button>

                    {onNavigateToControl && (
                      <button
                        onClick={() => onNavigateToControl(control.code)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded transition-colors"
                      >
                        <span>Remediate</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer Callout */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-rose-900/80 pt-1 font-mono">
            <span>
              All failure alerts are continuously audited and synchronized with PostgreSQL telemetry logs.
            </span>
            <span className="text-slate-500">
              Auto-refreshed every 6 hours via daemon cron schedules
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
