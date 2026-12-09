// ==============================================================================
// GRIMSKY READINESS — MFA Enrollment, MFA Verification, Workspace Selection &
// Security Gate Pages
// Routes:
//   - /mfa/setup
//   - /mfa/verify
//   - /select-workspace
//   - /access-denied
//   - /account-suspended
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Building2,
  AlertTriangle,
  Ban,
  Loader2,
  Copy,
  Check,
  LogOut,
  ArrowRight,
  Database,
} from 'lucide-react';
import { AuthSplitLayout } from './AuthSplitLayout';
import { useAuthSession } from '../../context/AuthSessionContext';
import { useAuthRouter } from '../../context/AuthRouterContext';
import { getSupabaseClient } from '../../lib/supabaseClient';

// ------------------------------------------------------------------------------
// 1. /mfa/setup — Real Supabase Auth TOTP MFA Enrollment
// ------------------------------------------------------------------------------
export const MfaSetupPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const { refreshAuthorizationContext, signOut, userProfile } = useAuthSession();

  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCodeSvg, setQrCodeSvg] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const enroll = async () => {
      const client = getSupabaseClient();
      if (!client) {
        if (active) {
          setErrorMessage('Supabase Auth client is not initialized.');
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await client.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: `Grimsky Readiness (${userProfile?.email || 'Authenticator'})`,
        });
        if (error) throw error;
        if (!active) return;
        setFactorId(data.id);
        setQrCodeSvg(data.totp.qr_code);
        setSecret(data.totp.secret);
      } catch (err: any) {
        if (active) {
          setErrorMessage(err?.message || 'Unable to start MFA enrollment.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void enroll();
    return () => {
      active = false;
    };
  }, [userProfile?.email]);

  const handleVerifyEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const client = getSupabaseClient();
    if (!client || !factorId) return;

    const cleanCode = verifyCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Enter the 6-digit verification code from your authenticator app.');
      return;
    }

    setVerifying(true);
    try {
      const { data: challengeData, error: challengeErr } = await client.auth.mfa.challenge({
        factorId,
      });
      if (challengeErr) throw challengeErr;

      const { error: verifyErr } = await client.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      if (verifyErr) throw verifyErr;

      await refreshAuthorizationContext();
      navigate('/', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Verification code rejected. Confirm device time sync and try again.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AuthSplitLayout subtitle="Multifactor authentication (AAL2) is enforced at both the API and database security layers for Platform Administrators, Grimsky Advisors, Client Administrators, and External Auditors.">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Enroll multifactor authentication
          </h2>
          <p className="text-sm text-slate-600">
            Scan the QR code below using an authenticator app (Google Authenticator, 1Password, Microsoft Authenticator, or Authy) and enter the 6-digit verification code.
          </p>
        </div>

        {errorMessage && (
          <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
            {errorMessage}
          </div>
        )}

        {loading ? (
          <div className="py-10 flex flex-col items-center gap-3 text-xs text-slate-500">
            <Loader2 className="w-6 h-6 text-[#00205b] animate-spin" />
            <span>Generating TOTP authenticator secret...</span>
          </div>
        ) : (
          <form onSubmit={handleVerifyEnrollment} className="space-y-5">
            {qrCodeSvg && (
              <div className="flex flex-col items-center p-5 rounded-lg border border-slate-200 bg-[#F8FAFC] space-y-3">
                <img
                  src={qrCodeSvg}
                  alt="TOTP Authenticator QR Code"
                  className="w-44 h-44 bg-white p-2 rounded border border-slate-200"
                />
                {secret && (
                  <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded bg-white border border-slate-200 text-xs">
                    <span className="font-mono text-slate-800 truncate">{secret}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(secret);
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-[#00205b] font-semibold shrink-0"
                    >
                      {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSecret ? 'Copied' : 'Copy key'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="mfa-enroll-code" className="block text-xs font-semibold text-slate-700">
                6-digit authenticator code
              </label>
              <input
                id="mfa-enroll-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
              />
            </div>

            <button
              type="submit"
              disabled={verifying || !factorId}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{verifying ? 'Verifying code...' : 'Complete MFA enrollment'}</span>
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Lost authenticator device? Contact Platform Admin for verified MFA reset.</span>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
            className="text-slate-700 font-semibold hover:text-[#00205b] shrink-0 ml-3"
          >
            Sign out
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 2. /mfa/verify — Live Supabase TOTP Challenge (AAL1 -> AAL2)
// ------------------------------------------------------------------------------
export const MfaVerifyPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const { refreshAuthorizationContext, signOut } = useAuthSession();

  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const client = getSupabaseClient();
    if (!client) return;

    const cleanCode = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: factorsData, error: listErr } = await client.auth.mfa.listFactors();
      if (listErr) throw listErr;
      const totpFactor = (factorsData.totp || []).find((f) => f.status === 'verified');
      if (!totpFactor) {
        navigate('/mfa/setup', { replace: true });
        return;
      }

      const { data: challengeData, error: chErr } = await client.auth.mfa.challenge({
        factorId: totpFactor.id,
      });
      if (chErr) throw chErr;

      const { error: verErr } = await client.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      if (verErr) throw verErr;

      await refreshAuthorizationContext();
      navigate('/', { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Two-step verification
          </h2>
          <p className="text-sm text-slate-600">
            Enter the 6-digit code from your authenticator application to elevate this session to AAL2.
          </p>
        </div>

        {errorMessage && (
          <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="mfa-verify-code" className="block text-xs font-semibold text-slate-700">
              Verification code
            </label>
            <input
              id="mfa-verify-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>{submitting ? 'Verifying...' : 'Verify and continue'}</span>
          </button>
        </form>

        <button
          type="button"
          onClick={async () => {
            await signOut();
            navigate('/login', { replace: true });
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#00205b]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out and switch account</span>
        </button>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 3. /select-workspace — Multi-Organization Authorized Workspace Selector
// ------------------------------------------------------------------------------
export const SelectWorkspacePage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const {
    authorizedWorkspaces,
    selectAuthorizedWorkspace,
    userProfile,
    signOut,
  } = useAuthSession();

  return (
    <AuthSplitLayout subtitle="Your verified identity holds authorization across multiple Grimsky workspaces. Select a workspace to load its isolated readiness data, controls, and evidence boundary.">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Select authorized workspace
          </h2>
          <p className="text-sm text-slate-600">
            Signed in as <strong className="text-slate-900">{userProfile?.email || 'Authorized User'}</strong>. Switching workspaces later will clear previous organization caches automatically.
          </p>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden bg-white">
          {authorizedWorkspaces.map((ws) => (
            <button
              key={ws.workspaceKey}
              type="button"
              onClick={() => {
                selectAuthorizedWorkspace(ws.workspaceKey);
                navigate('/', { replace: true });
              }}
              className="w-full text-left p-4 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#00205b] shrink-0" />
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {ws.organizationName}
                  </span>
                </div>
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[#00205b]">{ws.effectiveRole}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ws.accessSource.replace(/_/g, ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ws.tenantStatus}</span>
                  {ws.readOnlySuspendedException && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">Read-only exception</span>
                    </>
                  )}
                </div>
                {ws.scopedEngagementId && (
                  <div className="text-[11px] text-slate-500">
                    Scoped Engagement · Expires {ws.accessExpiresAt?.slice(0, 10)}
                  </div>
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            await signOut();
            navigate('/login', { replace: true });
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#00205b]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 4. /access-denied — 403 Unauthorized Access Response
// ------------------------------------------------------------------------------
export const AccessDeniedPage: React.FC<{
  reason?: string;
  requiredPermission?: string;
  onReturnAuthorized?: () => void;
}> = ({ reason, requiredPermission, onReturnAuthorized }) => {
  const { navigate } = useAuthRouter();
  const { authOrgContext, authorizedWorkspaces } = useAuthSession();

  return (
    <div className="max-w-xl mx-auto my-12 bg-white border border-slate-200 rounded-xl p-8 space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
          <Ban className="w-5 h-5 text-red-700" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">Access denied (403)</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {reason ||
              'Your authenticated identity does not hold the required authorization to access this workspace section or action.'}
          </p>
        </div>
      </div>

      <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-500">Current effective role</span>
          <span className="font-mono font-semibold text-slate-900">
            {authOrgContext?.effectiveRole || 'UNASSIGNED'}
          </span>
        </div>
        {requiredPermission && (
          <div className="flex justify-between">
            <span className="text-slate-500">Required authorization</span>
            <span className="font-mono font-semibold text-red-700">{requiredPermission}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => {
            if (onReturnAuthorized) {
              onReturnAuthorized();
            } else {
              navigate('/', { replace: true });
            }
          }}
          className="px-4 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold"
        >
          Return to authorized workspace
        </button>
        {authorizedWorkspaces.length > 1 && (
          <button
            type="button"
            onClick={() => navigate('/select-workspace')}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
          >
            Switch workspace
          </button>
        )}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------------------
// 5. /account-suspended — Suspended Account, Tenant Lockdown, or Migration 001 Pending
// ------------------------------------------------------------------------------
export const AccountSuspendedPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const {
    lifecycleStatus,
    suspensionReason,
    schemaMessage,
    supabaseUser,
    signOut,
    enterIsolatedDemoMode,
  } = useAuthSession();

  const isSchemaPending = lifecycleStatus === 'MIGRATION_001_REQUIRED';

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              isSchemaPending
                ? 'bg-amber-50 border-amber-200'
                : 'bg-red-50 border-red-200'
            }`}
          >
            {isSchemaPending ? (
              <Database className="w-5 h-5 text-amber-700" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-700" />
            )}
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900">
              {isSchemaPending
                ? 'Database identity schema not yet initialized'
                : 'Account or workspace access restricted'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isSchemaPending
                ? schemaMessage ||
                  'Supabase Auth verified your identity, but Migration 001 (user_profiles and organizational memberships) has not yet been applied in Supabase. Grimsky Readiness will not grant unverified access.'
                : suspensionReason ||
                  'Your account or organization workspace is currently suspended or has no active authorized memberships.'}
            </p>
          </div>
        </div>

        {supabaseUser && (
          <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Authenticated email</span>
              <span className="font-mono text-slate-900">{supabaseUser.email}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Supabase Auth UUID</span>
              <span className="font-mono text-slate-800 truncate max-w-[240px]">
                {supabaseUser.id}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {isSchemaPending && (
            <button
              type="button"
              onClick={async () => {
                await signOut();
                enterIsolatedDemoMode();
                navigate('/', { replace: true });
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold"
            >
              Sign out & open Isolated Development Preview to inspect Migration 001
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
};
