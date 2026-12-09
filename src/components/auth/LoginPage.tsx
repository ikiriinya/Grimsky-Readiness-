// ==============================================================================
// GRIMSKY READINESS — Enterprise Sign-In Page (/login)
// Founder & Lead Architect: Caroline Ikiriinya
//
// Features:
// - Single universal Supabase Auth login (email + password)
// - Password visibility toggle, validation feedback, loading state, accessible errors
// - Forgot Password & Request Access links
// - ZERO user-selectable role/privilege dropdown on the login form
// - Explicitly isolated Development Preview trigger (never active with live session)
// ==============================================================================

import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, AlertCircle, Lock, ArrowRight } from 'lucide-react';
import { AuthSplitLayout } from './AuthSplitLayout';
import { useAuthSession } from '../../context/AuthSessionContext';
import { useAuthRouter } from '../../context/AuthRouterContext';
import { sanitizeInternalRedirectPath } from '../../config/rbacPolicy';

export const LoginPage: React.FC = () => {
  const {
    signInWithPassword,
    sessionExpiredNotice,
    supabaseClientReady,
    enterIsolatedDemoMode,
  } = useAuthSession();
  const { navigate, searchParams } = useAuthRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const redirectNext = sanitizeInternalRedirectPath(searchParams.get('next'));
  const resetSuccess = searchParams.get('reset') === 'success';

  const validate = () => {
    const errors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = 'Enter your authorized work email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid corporate email address.';
    }
    if (!password) {
      errors.password = 'Enter your password.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const result = await signInWithPassword(email, password);
      if (!result.ok) {
        setErrorMessage(result.error || 'Authentication failed. Check your credentials and try again.');
        return;
      }
      navigate(redirectNext, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterIsolatedDemo = () => {
    enterIsolatedDemoMode();
    navigate('/', { replace: true });
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-7">
        {/* Heading */}
        <div className="space-y-1.5">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sign in to Grimsky Readiness
          </h2>
          <p className="text-sm text-slate-600">
            Enter your authorized work credentials. Workspace access and permissions are assigned automatically after authentication.
          </p>
        </div>

        {/* Notices */}
        {resetSuccess && (
          <div
            role="status"
            className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 leading-relaxed"
          >
            Your password has been updated. Sign in with your new password to continue.
          </div>
        )}

        {sessionExpiredNotice && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{sessionExpiredNotice}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Authentication Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="grimsky-email" className="block text-xs font-semibold text-slate-700">
              Work email
            </label>
            <input
              id="grimsky-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'grimsky-email-error' : undefined}
              placeholder="name@organization.com"
              className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00205b]/20 transition-colors ${
                fieldErrors.email
                  ? 'border-red-400 focus:border-red-600'
                  : 'border-slate-300 focus:border-[#00205b]'
              }`}
            />
            {fieldErrors.email && (
              <p id="grimsky-email-error" className="text-xs text-red-700">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="grimsky-password" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                className="text-xs font-medium text-[#00205b] hover:underline focus:outline-none focus-visible:underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="grimsky-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'grimsky-password-error' : undefined}
                placeholder="Enter your password"
                className={`w-full pl-3.5 pr-11 py-2.5 text-sm rounded-lg border bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00205b]/20 transition-colors ${
                  fieldErrors.password
                    ? 'border-red-400 focus:border-red-600'
                    : 'border-slate-300 focus:border-[#00205b]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00205b]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p id="grimsky-password-error" className="text-xs text-red-700">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#00205b] hover:bg-[#001740] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#00205b]"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying credentials...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Sign in</span>
              </>
            )}
          </button>
        </form>

        {/* Invitation-Only Access & Prospective Client Request Link */}
        <div className="pt-5 border-t border-slate-200 space-y-3 text-xs text-slate-600">
          <div className="flex items-center justify-between gap-4">
            <span>New client organization or prospective partner?</span>
            <button
              type="button"
              onClick={() => navigate('/request-access')}
              className="font-semibold text-[#00205b] hover:underline whitespace-nowrap shrink-0"
            >
              Request access
            </button>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span>Received an organizational invitation email?</span>
            <button
              type="button"
              onClick={() => navigate('/accept-invitation')}
              className="font-semibold text-[#00205b] hover:underline whitespace-nowrap shrink-0"
            >
              Accept invitation
            </button>
          </div>
        </div>

        {/* Isolated Development Demonstration Mode (strictly non-live) */}
        <div className="pt-5 border-t border-slate-200">
          <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Isolated Development Preview
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {supabaseClientReady ? 'Supabase Auth Configured' : 'Local Mode'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Review the five product modules, IAM console, and Migration 001 diagnostics in an explicitly isolated non-live session before executing database migrations. Does not grant live Supabase privileges.
            </p>
            <button
              type="button"
              onClick={handleEnterIsolatedDemo}
              className="w-full py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Open Isolated Development Preview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </AuthSplitLayout>
  );
};
