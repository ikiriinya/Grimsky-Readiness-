// ==============================================================================
// GRIMSKY READINESS — Authentication Lifecycle Pages
// Routes:
//   - /auth/callback
//   - /accept-invitation
//   - /forgot-password
//   - /reset-password
//   - /verify-email
//   - /request-access
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Mail,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { AuthSplitLayout } from './AuthSplitLayout';
import { useAuthRouter } from '../../context/AuthRouterContext';
import { useAuthSession } from '../../context/AuthSessionContext';
import { getSupabaseClient, hydrateBrowserSupabaseClient } from '../../lib/supabaseClient';
import {
  getApprovedAuthCallbackUrl,
  sanitizeInternalRedirectPath,
} from '../../config/rbacPolicy';

// ------------------------------------------------------------------------------
// 1. /auth/callback — Authoritative Supabase Auth Callback Processor
// ------------------------------------------------------------------------------
export const AuthCallbackPage: React.FC = () => {
  const { navigate, searchParams } = useAuthRouter();
  const { refreshAuthorizationContext } = useAuthSession();
  const [statusMessage, setStatusMessage] = useState('Completing secure authentication handshake...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const processCallback = async () => {
      const client = (await hydrateBrowserSupabaseClient()) || getSupabaseClient();
      if (!client) {
        if (active) {
          setErrorMessage('Supabase authentication client is unavailable.');
        }
        return;
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const otpType = searchParams.get('type') as
        | 'signup'
        | 'invite'
        | 'magiclink'
        | 'recovery'
        | 'email_change'
        | 'email'
        | null;
      const safeNext = sanitizeInternalRedirectPath(searchParams.get('next'));
      const errorDesc = searchParams.get('error_description') || searchParams.get('error');

      if (errorDesc) {
        if (active) setErrorMessage(errorDesc);
        return;
      }

      try {
        if (code) {
          setStatusMessage('Verifying PKCE authorization code...');
          const { error } = await client.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && otpType) {
          setStatusMessage('Verifying secure email authentication token...');
          const { error } = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (error) throw error;
        }

        await refreshAuthorizationContext();
        if (!active) return;

        if (otpType === 'recovery' || safeNext === '/reset-password') {
          navigate('/reset-password', { replace: true });
          return;
        }
        if (otpType === 'invite' || safeNext === '/accept-invitation') {
          navigate('/accept-invitation', { replace: true });
          return;
        }
        navigate(safeNext, { replace: true });
      } catch (err: any) {
        if (active) {
          setErrorMessage(
            err?.message ||
              'Authentication link is invalid or has expired. Request a fresh link or sign in again.'
          );
        }
      }
    };

    void processCallback();
    return () => {
      active = false;
    };
  }, [navigate, searchParams, refreshAuthorizationContext]);

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        {errorMessage ? (
          <>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-slate-900">Authentication link could not be verified</h2>
              <p className="text-sm text-slate-600">
                Verification links are single-use and time-limited to protect your organization.
              </p>
            </div>
            <div role="alert" className="p-4 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-sm font-semibold transition-colors"
            >
              Return to sign in
            </button>
          </>
        ) : (
          <div className="py-10 flex flex-col items-center text-center space-y-4">
            <Loader2 className="w-8 h-8 text-[#00205b] animate-spin" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900">Verifying your identity</h2>
              <p className="text-xs text-slate-600">{statusMessage}</p>
            </div>
          </div>
        )}
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 2. /accept-invitation — Invitation Acceptance & Account Activation
// ------------------------------------------------------------------------------
export const AcceptInvitationPage: React.FC = () => {
  const { navigate, searchParams } = useAuthRouter();
  const { supabaseUser, refreshAuthorizationContext } = useAuthSession();

  const invitationId = searchParams.get('invitation_id') || '';
  const invitedEmail = searchParams.get('email') || supabaseUser?.email || '';

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const isStrongPassword = (pwd: string) =>
    pwd.length >= 12 &&
    /[A-Z]/.test(pwd) &&
    /[a-z]/.test(pwd) &&
    /[0-9]/.test(pwd) &&
    /[^A-Za-z0-9]/.test(pwd);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const client = (await hydrateBrowserSupabaseClient()) || getSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase Auth client is not configured.');
      return;
    }

    if (!supabaseUser) {
      setErrorMessage(
        'Open the verified invitation link sent to your work email address, or sign in with your existing Grimsky account first.'
      );
      return;
    }

    if (password) {
      if (!isStrongPassword(password)) {
        setErrorMessage(
          'Password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      // Update password & display name if activating a new invited account
      if (password || fullName.trim()) {
        const { error: updErr } = await client.auth.updateUser({
          ...(password ? { password } : {}),
          ...(fullName.trim() ? { data: { full_name: fullName.trim() } } : {}),
        });
        if (updErr) throw updErr;
      }

      // If an invitation_id is provided and Migration 001b is deployed, execute atomic invitation binding RPC
      if (invitationId) {
        const { error: rpcErr } = await client.rpc('accept_user_invitation', {
          p_invitation_id: invitationId,
        });
        if (rpcErr) {
          const msg = rpcErr.message || '';
          if (msg.toLowerCase().includes('could not find the function')) {
            setErrorMessage(
              'Account password saved, but the database invitation acceptance function is not yet initialized (run Migration 001 and 001b first).'
            );
            return;
          }
          throw rpcErr;
        }
      }

      await refreshAuthorizationContext();
      setCompleted(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to complete invitation acceptance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout subtitle="Invitation-controlled onboarding binds your verified corporate identity to an authorized organization membership without permitting self-assigned privileges.">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Accept your Grimsky invitation
          </h2>
          <p className="text-sm text-slate-600">
            Complete account activation or link this organization invitation to your existing Grimsky Readiness identity.
          </p>
        </div>

        {completed ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Your account activation is complete. Proceed to your authorized workspace (MFA enrollment will be prompted if required for your role).
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/', { replace: true })}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-sm font-semibold"
            >
              Continue to workspace
            </button>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="space-y-4">
            {invitedEmail && (
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs flex items-center justify-between">
                <span className="text-slate-500">Verified email</span>
                <span className="font-mono font-medium text-slate-900">{invitedEmail}</span>
              </div>
            )}

            {!supabaseUser && (
              <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 leading-relaxed">
                Invitation acceptance requires an active verified Supabase invitation link or existing Grimsky sign-in. Expired, revoked, or previously used invitations are automatically rejected.
              </div>
            )}

            {errorMessage && (
              <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="inv-name" className="block text-xs font-semibold text-slate-700">
                Full name
              </label>
              <input
                id="inv-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="inv-pwd" className="block text-xs font-semibold text-slate-700">
                Set account password (optional if already registered)
              </label>
              <div className="relative">
                <input
                  id="inv-pwd"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 12 characters with mixed case, number & symbol"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {password && (
              <div className="space-y-1.5">
                <label htmlFor="inv-confirm" className="block text-xs font-semibold text-slate-700">
                  Confirm password
                </label>
                <input
                  id="inv-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{submitting ? 'Validating invitation...' : 'Activate & accept invitation'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#00205b]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to sign in</span>
        </button>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 3. /forgot-password — Password Recovery Request
// ------------------------------------------------------------------------------
export const ForgotPasswordPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMessage('Enter a valid work email address.');
      return;
    }

    const client = (await hydrateBrowserSupabaseClient()) || getSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase Auth client is not configured.');
      return;
    }

    setSubmitting(true);
    try {
      const redirectTo = getApprovedAuthCallbackUrl('/reset-password', 'recovery');
      await client.auth.resetPasswordForEmail(trimmed, { redirectTo });
      // Always display neutral confirmation to prevent account enumeration
      setSubmitted(true);
    } catch {
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Reset your password
          </h2>
          <p className="text-sm text-slate-600">
            Enter your work email address and we will send a time-limited password recovery link if an authorized account exists.
          </p>
        </div>

        {submitted ? (
          <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 space-y-2 leading-relaxed">
            <div className="font-semibold flex items-center gap-2">
              <Mail className="w-4 h-4 text-emerald-700" />
              <span>Check your inbox</span>
            </div>
            <p>
              If an active Grimsky Readiness account matches <strong>{email}</strong>, a recovery email has been dispatched with a single-use reset link.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
                {errorMessage}
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="fp-email" className="block text-xs font-semibold text-slate-700">
                Work email
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organization.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Sending recovery email...' : 'Send password reset link'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#00205b]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to sign in</span>
        </button>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 4. /reset-password — Password Reset Completion
// ------------------------------------------------------------------------------
export const ResetPasswordPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const { signOut } = useAuthSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (
      password.length < 12 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      setErrorMessage(
        'Password must be at least 12 characters with uppercase, lowercase, a number, and a special character.'
      );
      return;
    }

    if (password !== confirm) {
      setErrorMessage('Confirmation password does not match.');
      return;
    }

    const client = (await hydrateBrowserSupabaseClient()) || getSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase Auth client is not configured.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      await signOut();
      navigate('/login?reset=success', { replace: true });
    } catch (err: any) {
      setErrorMessage(
        err?.message || 'Unable to update password. Your recovery link may have expired.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Create a new password
          </h2>
          <p className="text-sm text-slate-600">
            Choose a strong password (minimum 12 characters with mixed case, numeric, and symbol characters).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div role="alert" className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="rp-pwd" className="block text-xs font-semibold text-slate-700">
              New password
            </label>
            <div className="relative">
              <input
                id="rp-pwd"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rp-confirm" className="block text-xs font-semibold text-slate-700">
              Confirm new password
            </label>
            <input
              id="rp-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#00205b]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Updating password...' : 'Update password'}</span>
          </button>
        </form>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 5. /verify-email — Email Verification Pending & Resend
// ------------------------------------------------------------------------------
export const VerifyEmailPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const { supabaseUser, refreshAuthorizationContext, signOut } = useAuthSession();
  const [resending, setResending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleResend = async () => {
    const client = getSupabaseClient();
    if (!client || !supabaseUser?.email) return;
    setResending(true);
    try {
      await client.auth.resend({
        type: 'signup',
        email: supabaseUser.email,
        options: { emailRedirectTo: getApprovedAuthCallbackUrl('/') },
      });
      setStatusMsg('A fresh verification email has been sent to your corporate inbox.');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to resend verification email right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Verify your work email
          </h2>
          <p className="text-sm text-slate-600">
            Email verification is required before Grimsky Readiness resolves organizational memberships or workspace permissions.
          </p>
        </div>

        {supabaseUser?.email && (
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs flex items-center justify-between">
            <span className="text-slate-500">Account email</span>
            <span className="font-mono font-medium text-slate-900">{supabaseUser.email}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50 text-xs text-slate-800">
            {statusMsg}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={async () => {
              await refreshAuthorizationContext();
              navigate('/', { replace: true });
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-sm font-semibold"
          >
            I have verified my email — continue
          </button>
          <button
            type="button"
            disabled={resending || !supabaseUser?.email}
            onClick={handleResend}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold"
          >
            {resending ? 'Resending verification email...' : 'Resend verification link'}
          </button>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
            className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Sign out
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
};

// ------------------------------------------------------------------------------
// 6. /request-access — Prospective Client Onboarding Intake (No Auto-Provision)
// ------------------------------------------------------------------------------
const FRAMEWORK_OPTIONS = ['SOC 2', 'ISO 27001', 'GDPR', 'Kenya DPA', 'HIPAA', 'PCI DSS', 'NIST CSF'];

export const RequestAccessPage: React.FC = () => {
  const { navigate } = useAuthRouter();
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [industry, setIndustry] = useState('Financial Services');
  const [jurisdiction, setJurisdiction] = useState('Global');
  const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>(['SOC 2', 'ISO 27001']);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const toggleFramework = (fw: string) => {
    setSelectedFrameworks((prev) =>
      prev.includes(fw) ? prev.filter((item) => item !== fw) : [...prev, fw]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (selectedFrameworks.length === 0) {
      setErrorMessage('Select at least one target compliance framework.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/auth/request-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          workEmail,
          organizationName,
          industry,
          jurisdiction,
          targetFrameworks: selectedFrameworks,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to submit access request.');
      }
      setSubmittedRef(data.requestId);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to submit access request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout subtitle="Grimsky Readiness operates on an invitation-controlled commercial onboarding model. Prospective client requests undergo administrative verification before a tenant workspace is provisioned.">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Request enterprise access
          </h2>
          <p className="text-sm text-slate-600">
            Submit your organization details for Grimsky onboarding review. Requests do not automatically create workspaces or grant access to existing client organizations.
          </p>
        </div>

        {submittedRef ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 space-y-2 leading-relaxed">
              <div className="font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Access request submitted for review</span>
              </div>
              <p>
                Reference ID: <span className="font-mono font-semibold">{submittedRef}</span>. Our onboarding team will review your request and issue an official invitation once authorized.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-sm font-semibold"
            >
              Return to sign in
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
                {errorMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="ra-name" className="block text-xs font-semibold text-slate-700">
                  Full name
                </label>
                <input
                  id="ra-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ra-email" className="block text-xs font-semibold text-slate-700">
                  Work email
                </label>
                <input
                  id="ra-email"
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  placeholder="jane@company.com"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="ra-org" className="block text-xs font-semibold text-slate-700">
                Organization legal name
              </label>
              <input
                id="ra-org"
                required
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Acme Financial Holdings Ltd"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="ra-ind" className="block text-xs font-semibold text-slate-700">
                  Industry
                </label>
                <input
                  id="ra-ind"
                  required
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ra-jur" className="block text-xs font-semibold text-slate-700">
                  Primary jurisdiction
                </label>
                <input
                  id="ra-jur"
                  required
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Target readiness frameworks
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FRAMEWORK_OPTIONS.map((fw) => {
                  const active = selectedFrameworks.includes(fw);
                  return (
                    <button
                      key={fw}
                      type="button"
                      onClick={() => toggleFramework(fw)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-[#00205b] text-white border-[#00205b]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {fw}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="ra-notes" className="block text-xs font-semibold text-slate-700">
                Scope or target audit timeline (optional)
              </label>
              <textarea
                id="ra-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share your target certification window or advisory requirements..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#00205b]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Submitting request...' : 'Submit access request'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#00205b]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to sign in</span>
        </button>
      </div>
    </AuthSplitLayout>
  );
};
