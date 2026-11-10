import React from 'react';
import { ShieldAlert, X, Lock, CheckCircle2 } from 'lucide-react';
import { MembershipRole } from '../types/schema';

interface RbacGuardModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionAttempted: string;
  currentRole: MembershipRole;
  requiredRole: 'OWNER' | 'EDITOR';
  policyReference: string;
  onSwitchToOwner?: () => void;
}

export const RbacGuardModal: React.FC<RbacGuardModalProps> = ({
  isOpen,
  onClose,
  actionAttempted,
  currentRole,
  requiredRole,
  policyReference,
  onSwitchToOwner,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white border-2 border-red-500/30 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="bg-red-50 border-b border-red-100 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 text-red-700 rounded-lg">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-base">
                RBAC Access Guardrail Triggered
              </h3>
              <p className="text-xs text-red-700 font-mono">
                Error 403: Forbidden (Row-Level Security Enforcement)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Attempted Operation:</span>
              <span className="font-mono font-medium text-slate-800">{actionAttempted}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Your Active Role:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800">
                {currentRole}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Minimum Required Role:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                {requiredRole}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Enforced Policy Rule (Supabase & Prisma)
            </h4>
            <div className="bg-slate-900 text-slate-200 font-mono text-xs p-3 rounded-lg overflow-x-auto border border-slate-800">
              <code>{policyReference}</code>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            In compliance with strict SOC 2, ISO 27001, and multi-tenant security architecture, 
            members with the <span className="font-semibold text-slate-800">{currentRole}</span> role cannot perform this privileged operation. 
            All unauthorized mutations are intercepted at both the API layer and the PostgreSQL Row-Level Security boundary.
          </p>

          {/* Quick resolution in dev/test mode */}
          {onSwitchToOwner && currentRole !== 'OWNER' && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">Testing as an administrator?</span>
              <button
                onClick={() => {
                  onSwitchToOwner();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-md transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Switch to OWNER role now
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 p-4 px-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            Acknowledge & Close
          </button>
        </div>
      </div>
    </div>
  );
};
