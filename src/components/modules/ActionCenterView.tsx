// ==============================================================================
// GRIMSKY READINESS — Unified Cross-Module Action Center
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 19E & Test J: Aggregates deduplicated remediation actions from
// Assess, Risk, Govern, and Assurance with multi-entity relationships.
// ==============================================================================

import React, { useState, useMemo } from 'react';
import { ListChecks, Filter, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useGramAssessment } from '../../context/GramAssessmentContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { ProductModuleId, UnifiedRemediationAction } from '../../types/gre';

export const ActionCenterView: React.FC = () => {
  const { unifiedActions, updateUnifiedActionStatus, evaluation } = useGramAssessment();
  const { session } = useAuthSession();

  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | ProductModuleId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UnifiedRemediationAction['status']>('ALL');

  const filtered = useMemo(() => {
    return unifiedActions.filter((a) => {
      if (priorityFilter !== 'ALL' && a.priority !== priorityFilter) return false;
      if (moduleFilter !== 'ALL' && !a.originatingModules.includes(moduleFilter)) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      return true;
    });
  }, [unifiedActions, priorityFilter, moduleFilter, statusFilter]);

  const gateBlockerCount = unifiedActions.filter((a) => a.isGateBlocker && a.status !== 'COMPLETED').length;
  const openCount = unifiedActions.filter((a) => a.status !== 'COMPLETED').length;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#00205b]">
              Cross-Module Remediation Orchestration
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Unified Action Center
            </h1>
            <p className="text-xs text-slate-600 max-w-2xl">
              Single coordinated remediation tasks linked across multiple controls, risks, regulatory obligations, and product modules—eliminating duplicate workstreams.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs font-mono tabular-nums shrink-0">
            <div>
              <div className="text-slate-500 font-sans">Open Actions</div>
              <div className="text-xl font-bold text-[#00205b]">{openCount}</div>
            </div>
            <div className="border-l border-slate-200 pl-6">
              <div className="text-slate-500 font-sans">Gate Blockers</div>
              <div className="text-xl font-bold text-rose-700">{gateBlockerCount}</div>
            </div>
            <div className="border-l border-slate-200 pl-6">
              <div className="text-slate-500 font-sans">Engine Queue</div>
              <div className="text-xl font-bold text-slate-900">{evaluation.remediationPlan.length}</div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-medium"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-medium"
          >
            <option value="ALL">All Originating Modules</option>
            <option value="ASSESS">Grimsky Assess</option>
            <option value="RISK">Grimsky Risk</option>
            <option value="GOVERN">Grimsky Govern</option>
            <option value="ASSURANCE">Grimsky Assurance</option>
            <option value="TRUST">Grimsky Trust</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {/* Unified Deduplicated Actions List */}
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No remediation actions match the active filters.
          </div>
        ) : (
          filtered.map((action) => (
            <div key={action.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {action.isGateBlocker && (
                    <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      GATE BLOCKER
                    </span>
                  )}
                  {action.isGateBlocker && <span className="text-slate-300">·</span>}
                  <span
                    className={`font-bold ${
                      action.priority === 'CRITICAL'
                        ? 'text-rose-700'
                        : action.priority === 'HIGH'
                        ? 'text-amber-700'
                        : 'text-[#00205b]'
                    }`}
                  >
                    {action.priority}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-600">
                    Modules: {action.originatingModules.join(', ')}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-500">Due {action.dueDate}</span>
                </div>

                <h2 className="text-sm font-bold text-slate-900">{action.title}</h2>
                <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                  {action.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                  <span>
                    Controls: <strong className="font-mono text-slate-800">{action.linkedControlCodes.join(', ') || '—'}</strong>
                  </span>
                  <span>
                    Risks: <strong className="font-mono text-slate-800">{action.linkedRiskCodes.join(', ') || '—'}</strong>
                  </span>
                  <span>
                    Obligations: <strong className="font-mono text-slate-800">{action.linkedObligationRefs.join(', ') || '—'}</strong>
                  </span>
                  <span>
                    Owner: <strong className="text-slate-800">{action.ownerName}</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 text-xs">
                <div className="text-right font-mono tabular-nums">
                  <div className="text-slate-500 font-sans text-[11px]">Est. GRI Lift</div>
                  <div className="font-bold text-emerald-700">+{action.expectedGriLift}%</div>
                </div>
                <select
                  value={action.status}
                  onChange={(e) =>
                    updateUnifiedActionStatus(
                      action.id,
                      e.target.value as UnifiedRemediationAction['status'],
                      session.user.fullName
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="PENDING_VERIFICATION">Pending Verification</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
