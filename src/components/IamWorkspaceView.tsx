// ==============================================================================
// GRIMSKY READINESS — Identity & Access Management (IAM) Administration Workspace
// Founder & Lead Architect: Caroline Ikiriinya
//
// Integrated inside Platform Administration (Settings → Identity & Access).
// Provides:
// - User Directory & User Detail Inspection (Suspend / Reactivate)
// - Invitation Lifecycle Management (Issue, Resend, Revoke; scoped Auditor invites)
// - Organization Memberships & Role Matrix (Owner & Last-Owner enforcement)
// - Formal Advisor Assignments & External Auditor Time-Bounded Grants
// - Mandatory MFA Policy, Prospective Access Requests, Append-Only Activity Log
// - Interactive Authentication & IAM Verification Suite (honest DB reporting)
// ==============================================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  MailPlus,
  ShieldCheck,
  Briefcase,
  Activity,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  Plus,
  X,
  Lock,
  Play,
  FileWarning,
  Clock,
  KeyRound,
} from 'lucide-react';
import { useAuthSession } from '../context/AuthSessionContext';
import { useAuthRouter } from '../context/AuthRouterContext';
import {
  AccessRequestRecord,
  AuthSecurityEventRecord,
  CanonicalMembershipRole,
  UserInvitationRecord,
} from '../types/auth';
import { ROLE_PERMISSION_MATRIX } from '../config/rbacPolicy';
import {
  runAuthIntegrationVerificationSuite,
  AuthVerificationSummary,
} from '../services/authIntegrationTestSuite';

type IamTab = 'users' | 'invitations' | 'memberships' | 'advisors-auditors' | 'security-activity';

interface IamDirectoryUser {
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  jobTitle: string;
  accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  isPlatformAdmin: boolean;
  isGrimskyAdvisor: boolean;
  mfaEnrolled: boolean;
  aalLevel: 'aal1' | 'aal2';
  lastActiveAt: string;
}

interface IamMembershipRecord {
  id: string;
  organizationId: string;
  organizationName: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: CanonicalMembershipRole;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'REVOKED';
  scopedEngagementTitle?: string | null;
  accessExpiresAt?: string | null;
}

interface IamAdvisorAssignment {
  id: string;
  advisorUserId: string;
  advisorName: string;
  advisorEmail: string;
  organizationId: string;
  organizationName: string;
  assignmentRole: 'LEAD_ADVISOR' | 'SUPPORTING_ADVISOR' | 'METHODOLOGY_REVIEWER';
  status: 'ACTIVE' | 'PAUSED' | 'REVOKED';
  assignedAt: string;
}

interface IamOverviewPayload {
  authMode: 'LIVE_SUPABASE' | 'ISOLATED_DEMO';
  schemaInitialized: boolean;
  adminInviteServiceConfigured: boolean;
  callerIsPlatformAdmin: boolean;
  callerRole: string;
  users: IamDirectoryUser[];
  memberships: IamMembershipRecord[];
  invitations: UserInvitationRecord[];
  advisorAssignments: IamAdvisorAssignment[];
  accessRequests: AccessRequestRecord[];
  securityEvents: AuthSecurityEventRecord[];
}

const ASSIGNABLE_ROLES: CanonicalMembershipRole[] = [
  'OWNER',
  'ADMIN',
  'COMPLIANCE_MANAGER',
  'EDITOR',
  'VIEWER',
  'AUDITOR',
];

const FRAMEWORK_OPTIONS = ['SOC2', 'ISO27001', 'GDPR', 'HIPAA', 'NIST_CSF', 'PCI_DSS'];

export const IamWorkspaceView: React.FC = () => {
  const {
    authMode,
    schemaInitialized,
    supabaseClientReady,
    currentOrg,
    organizations,
    fetchApi,
    mfaState,
  } = useAuthSession();
  const { navigate } = useAuthRouter();

  const [activeTab, setActiveTab] = useState<IamTab>('users');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<IamOverviewPayload | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Filters & Selection
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [inviteStatusFilter, setInviteStatusFilter] = useState<'ALL' | 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED'>('ALL');

  // Issue Invitation Modal State
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteOrgId, setInviteOrgId] = useState(currentOrg.id);
  const [inviteRole, setInviteRole] = useState<CanonicalMembershipRole>('EDITOR');
  const [inviteEngagementId, setInviteEngagementId] = useState('');
  const [inviteEngagementTitle, setInviteEngagementTitle] = useState('');
  const [inviteFrameworks, setInviteFrameworks] = useState<string[]>(['SOC2']);
  const [inviteExpiresDays, setInviteExpiresDays] = useState(7);

  // Verification Suite State
  const [runningTests, setRunningTests] = useState(false);
  const [testSummary, setTestSummary] = useState<AuthVerificationSummary | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetchApi('/api/v1/iam/overview');
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorBanner(data.message || data.error || `Unable to load IAM overview (HTTP ${res.status}).`);
        return;
      }
      setOverview(data as IamOverviewPayload);
      if (!selectedUserId && data.users?.length > 0) {
        setSelectedUserId(data.users[0].id);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to connect to IAM API.');
    } finally {
      setLoading(false);
    }
  }, [fetchApi, selectedUserId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, currentOrg.id]);

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return overview.users;
    return overview.users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.jobTitle.toLowerCase().includes(q)
    );
  }, [overview, userSearch]);

  const selectedUser = useMemo(() => {
    if (!overview || !selectedUserId) return null;
    return overview.users.find((u) => u.id === selectedUserId) || null;
  }, [overview, selectedUserId]);

  const filteredInvitations = useMemo(() => {
    if (!overview) return [];
    if (inviteStatusFilter === 'ALL') return overview.invitations;
    return overview.invitations.filter((inv) => inv.status === inviteStatusFilter);
  }, [overview, inviteStatusFilter]);

  const handleToggleUserStatus = async (user: IamDirectoryUser) => {
    setErrorBanner(null);
    setNoticeBanner(null);
    const nextStatus = user.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const res = await fetchApi(`/api/v1/iam/users/${user.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          accountStatus: nextStatus,
          reason:
            nextStatus === 'SUSPENDED'
              ? 'Account suspended by administrator from IAM Workspace.'
              : 'Account reactivated by administrator from IAM Workspace.',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorBanner(data.message || data.error || 'Failed to update account status.');
        return;
      }
      setNoticeBanner(`${user.fullName} (${user.email}) status updated to ${nextStatus}.`);
      await loadOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleRoleChange = async (membershipId: string, newRole: CanonicalMembershipRole) => {
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await fetchApi(`/api/v1/iam/memberships/${membershipId}/role`, {
        method: 'POST',
        body: JSON.stringify({ newRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorBanner(data.message || data.error || 'Role update rejected by authorization policy.');
        return;
      }
      setNoticeBanner(`Membership role updated to ${newRole}. Change logged in Security Activity.`);
      await loadOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Role update request failed.');
    }
  };

  const handleIssueInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteSubmitting(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const targetOrg = organizations.find((o) => o.id === inviteOrgId) || currentOrg;
      const res = await fetchApi('/api/v1/iam/invitations', {
        method: 'POST',
        body: JSON.stringify({
          targetEmail: inviteEmail.trim(),
          organizationId: targetOrg.id,
          organizationName: targetOrg.name,
          proposedRole: inviteRole,
          scopedEngagementId: inviteRole === 'AUDITOR' ? inviteEngagementId.trim() : null,
          scopedEngagementTitle: inviteRole === 'AUDITOR' ? inviteEngagementTitle.trim() : null,
          allowedFrameworks: inviteRole === 'AUDITOR' ? inviteFrameworks : undefined,
          expiresInDays: inviteExpiresDays,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorBanner(data.message || data.error || 'Unable to issue invitation.');
        return;
      }
      setInviteModalOpen(false);
      setInviteEmail('');
      setInviteEngagementId('');
      setInviteEngagementTitle('');
      setNoticeBanner(
        data.emailDispatchStatus === 'SENT_VIA_SUPABASE_AUTH'
          ? `Invitation persisted and dispatched via Supabase Auth to ${data.invitation.targetEmail}.`
          : data.emailDispatchStatus === 'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED'
          ? `Invitation persisted for ${data.invitation.targetEmail}. This user is already registered in Supabase Auth; notify them to sign in and accept.`
          : data.emailDispatchStatus === 'DELIVERY_FAILED'
          ? `Invitation persisted for ${data.invitation.targetEmail}, but email delivery failed (${data.deliveryWarning || 'retry available'}).`
          : data.emailDispatchStatus === 'DEMO_SIMULATED_ONLY'
          ? `Isolated demonstration invitation recorded for ${data.invitation.targetEmail} (no live email dispatched).`
          : `Invitation persisted for ${data.invitation.targetEmail} (queued pending server SUPABASE_SECRET_KEY).`
      );
      await loadOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Invitation creation failed.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleResendInvitation = async (id: string) => {
    setErrorBanner(null);
    setNoticeBanner(null);
    const res = await fetchApi(`/api/v1/iam/invitations/${id}/resend`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      setErrorBanner(data.message || data.error || 'Unable to resend invitation.');
      return;
    }
    setNoticeBanner(`Invitation expiration extended for ${data.invitation.targetEmail}.`);
    await loadOverview();
  };

  const handleRevokeInvitation = async (id: string) => {
    setErrorBanner(null);
    setNoticeBanner(null);
    const res = await fetchApi(`/api/v1/iam/invitations/${id}/revoke`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      setErrorBanner(data.message || data.error || 'Unable to revoke invitation.');
      return;
    }
    setNoticeBanner(`Pending invitation revoked for ${data.invitation.targetEmail}.`);
    await loadOverview();
  };

  const handleRunVerificationSuite = async () => {
    setRunningTests(true);
    try {
      const summary = await runAuthIntegrationVerificationSuite({
        schemaInitialized,
        supabaseClientReady,
      });
      setTestSummary(summary);
    } finally {
      setRunningTests(false);
    }
  };

  const toggleFrameworkSelection = (fw: string) => {
    setInviteFrameworks((prev) =>
      prev.includes(fw) ? prev.filter((item) => item !== fw) : [...prev, fw]
    );
  };

  const pendingInvitesCount = overview?.invitations.filter((i) => i.status === 'PENDING').length ?? 0;
  const activeUsersCount = overview?.users.filter((u) => u.accountStatus === 'ACTIVE').length ?? 0;
  const mfaEnrolledCount = overview?.users.filter((u) => u.mfaEnrolled).length ?? 0;
  const auditorGrants = overview?.memberships.filter((m) => m.role === 'AUDITOR') ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#00205b] tracking-wide uppercase">
              Platform Administration · Identity & Access Management
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-1">
              Identity, Roles, Invitations & Security Policy
            </h1>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl">
              Authoritative identity management backed by Supabase Auth and Migration 001 relational authorization.
              Public self-signup is disabled; all workspace memberships are invitation-gated and verified server-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => navigate('/mfa/setup')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#00205b]" />
              Configure MFA
            </button>
            <button
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => {
                setInviteOrgId(currentOrg.id);
                setInviteModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Invite User
            </button>
          </div>
        </div>

        {/* Honest Runtime & Database Status Notice */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Auth Mode</div>
            <div className="font-semibold text-slate-900 mt-0.5 font-mono">
              {authMode === 'LIVE_SUPABASE' ? 'LIVE_SUPABASE (PKCE)' : 'ISOLATED_DEMO (Non-Live)'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Migration 001 / 001b Tables</div>
            <div className={`font-semibold mt-0.5 ${schemaInitialized ? 'text-emerald-700' : 'text-amber-700'}`}>
              {schemaInitialized ? 'Initialized in Supabase' : 'Pending SQL Execution'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Server Admin Invite Service</div>
            <div
              className={`font-semibold mt-0.5 ${
                overview?.adminInviteServiceConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {overview?.adminInviteServiceConfigured
                ? 'Configured (Server-Only Key)'
                : 'Awaiting SUPABASE_SECRET_KEY'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Your Session Assurance</div>
            <div className="font-semibold text-slate-900 mt-0.5 font-mono">
              {(mfaState.currentLevel || 'aal1').toUpperCase()} · {mfaState.enrolled ? 'MFA Enrolled' : 'MFA Pending'}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Identities</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{activeUsersCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {overview?.users.length ?? 0} total directory records
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">MFA Enrollment Coverage</div>
          <div className="text-2xl font-bold text-[#00205b] mt-1 tabular-nums">
            {overview && overview.users.length > 0
              ? `${Math.round((mfaEnrolledCount / overview.users.length) * 100)}%`
              : '0%'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {mfaEnrolledCount} of {overview?.users.length ?? 0} users verified TOTP
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Invitations</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{pendingInvitesCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Deferred until email verified</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active External Auditors</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{auditorGrants.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Time-bounded & engagement-scoped</div>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorBanner && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {noticeBanner && (
        <div
          role="status"
          className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{noticeBanner}</span>
          </div>
          <button onClick={() => setNoticeBanner(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 px-4 flex flex-wrap gap-1">
          {(
            [
              { id: 'users', label: 'User Directory', icon: Users },
              { id: 'invitations', label: `Invitations (${pendingInvitesCount})`, icon: MailPlus },
              { id: 'memberships', label: 'Memberships & Roles', icon: ShieldCheck },
              { id: 'advisors-auditors', label: 'Advisors & Auditors', icon: Briefcase },
              { id: 'security-activity', label: 'MFA Policy, Requests & Verification', icon: Activity },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-[#00205b] text-[#00205b]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-6">
          {/* TAB 1: USER DIRECTORY & DETAILS */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter directory by name, work email, or job title..."
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#00205b]"
                  />
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">User</th>
                        <th className="py-2.5 px-3 font-semibold">Platform Flags</th>
                        <th className="py-2.5 px-3 font-semibold">MFA / AAL</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => (
                        <tr
                          key={u.id}
                          onClick={() => setSelectedUserId(u.id)}
                          className={`cursor-pointer transition-colors ${
                            selectedUserId === u.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{u.fullName}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{u.email}</div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            {u.isPlatformAdmin
                              ? 'Platform Admin'
                              : u.isGrimskyAdvisor
                                ? 'Grimsky Advisor'
                                : 'Organization User'}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <span className={u.mfaEnrolled ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                              {u.mfaEnrolled ? `TOTP (${u.aalLevel.toUpperCase()})` : 'Not Enrolled'}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <span
                              className={
                                u.accountStatus === 'ACTIVE'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-red-700 font-semibold'
                              }
                            >
                              {u.accountStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-500">
                            No directory users match the current filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* User Detail Panel */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-4">
                <div className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-2">
                  Selected Identity Record
                </div>
                {selectedUser ? (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{selectedUser.fullName}</div>
                      <div className="text-slate-600">{selectedUser.jobTitle}</div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">{selectedUser.email}</div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Auth UUID</span>
                        <span className="font-mono text-[11px] text-slate-800 truncate max-w-[160px]">
                          {selectedUser.authUserId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Account Status</span>
                        <span className="font-mono font-semibold text-slate-900">{selectedUser.accountStatus}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">MFA Assurance</span>
                        <span className="font-mono text-slate-900">
                          {selectedUser.mfaEnrolled ? selectedUser.aalLevel.toUpperCase() : 'AAL1 (Unenrolled)'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Platform Admin</span>
                        <span className="font-semibold text-slate-900">
                          {selectedUser.isPlatformAdmin ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200">
                      <button
                        onClick={() => void handleToggleUserStatus(selectedUser)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          selectedUser.accountStatus === 'ACTIVE'
                            ? 'border border-red-200 bg-white text-red-700 hover:bg-red-50'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {selectedUser.accountStatus === 'ACTIVE' ? (
                          <>
                            <Ban className="w-3.5 h-3.5" />
                            Suspend Account
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reactivate Account
                          </>
                        )}
                      </button>
                      <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                        Protected by server-side Last Platform Administrator safeguard and logged to the append-only security log.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">Select a user from the directory to inspect details.</div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: INVITATIONS */}
          {activeTab === 'invitations' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(['ALL', 'PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => setInviteStatusFilter(status)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        inviteStatusFilter === status
                          ? 'bg-[#00205b] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setInviteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00205b] text-white text-xs font-semibold hover:bg-[#001740]"
                >
                  <MailPlus className="w-3.5 h-3.5" />
                  Issue New Invitation
                </button>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Recipient Email</th>
                      <th className="py-2.5 px-3 font-semibold">Organization</th>
                      <th className="py-2.5 px-3 font-semibold">Proposed Role</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Expires</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInvitations.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono text-slate-900">{inv.targetEmail}</td>
                        <td className="py-3 px-3 text-slate-700">{inv.organizationName}</td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-semibold text-[#00205b]">{inv.proposedRole}</div>
                          {inv.scopedEngagementTitle && (
                            <div className="text-[11px] text-slate-500">Scope: {inv.scopedEngagementTitle}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">{inv.status}</td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600 tabular-nums">
                          {new Date(inv.expiresAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-3 text-right space-x-2">
                          {inv.status === 'PENDING' ? (
                            <>
                              <button
                                onClick={() => void handleResendInvitation(inv.id)}
                                className="text-xs font-semibold text-[#00205b] hover:underline"
                              >
                                Resend
                              </button>
                              <button
                                onClick={() => void handleRevokeInvitation(inv.id)}
                                className="text-xs font-semibold text-red-700 hover:underline"
                              >
                                Revoke
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredInvitations.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No invitations found for the selected filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: MEMBERSHIPS & CANONICAL ROLE MATRIX */}
          {activeTab === 'memberships' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Organization Memberships</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Role changes enforce Owner Protection, Last-Owner Protection, and Anti-Privilege-Escalation rules server-side.
                </p>
                <div className="mt-3 border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Member</th>
                        <th className="py-2.5 px-3 font-semibold">Organization</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                        <th className="py-2.5 px-3 font-semibold">Assigned Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(overview?.memberships || []).map((mem) => (
                        <tr key={mem.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{mem.userName}</div>
                            <div className="text-[11px] font-mono text-slate-500">{mem.userEmail}</div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">{mem.organizationName}</td>
                          <td className="py-3 px-3 font-mono text-[11px] text-emerald-700 font-semibold">
                            {mem.status}
                          </td>
                          <td className="py-3 px-3">
                            <select
                              aria-label={`Role for ${mem.userName}`}
                              value={mem.role}
                              onChange={(e) =>
                                void handleRoleChange(mem.id, e.target.value as CanonicalMembershipRole)
                              }
                              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-[#00205b]"
                            >
                              {ASSIGNABLE_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Canonical Role & Permission Matrix */}
              <div>
                <h2 className="text-sm font-bold text-slate-900">Canonical Role & Permission Matrix</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Synchronized 1:1 with Migration 001 `public.roles` and `public.permissions`.
                </p>
                <div className="mt-3 border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Role</th>
                        <th className="py-2.5 px-3 font-semibold">Granted Permissions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(Object.entries(ROLE_PERMISSION_MATRIX) as [CanonicalMembershipRole, string[]][]).map(
                        ([role, perms]) => (
                          <tr key={role}>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#00205b] align-top whitespace-nowrap">
                              {role}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 leading-relaxed">
                              {perms.join(', ')}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: ADVISORS & EXTERNAL AUDITORS */}
          {activeTab === 'advisors-auditors' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Formal Grimsky Advisor Assignments</h2>
                <p className="text-xs text-slate-600">
                  Advisors can only access client organizations through explicit Platform-Admin-approved assignments in `advisor_assignments`.
                </p>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {(overview?.advisorAssignments || []).map((adv) => (
                    <div key={adv.id} className="p-3.5 text-xs flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">{adv.advisorName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{adv.advisorEmail}</div>
                        <div className="text-slate-700 mt-1">Client Org: {adv.organizationName}</div>
                      </div>
                      <div className="text-right font-mono text-[11px]">
                        <div className="text-[#00205b] font-semibold">{adv.assignmentRole}</div>
                        <div className="text-emerald-700 mt-0.5">{adv.status}</div>
                      </div>
                    </div>
                  ))}
                  {(!overview || overview.advisorAssignments.length === 0) && (
                    <div className="p-6 text-center text-xs text-slate-500">No active advisor assignments.</div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-900">Engagement-Scoped External Auditors</h2>
                <p className="text-xs text-slate-600">
                  External auditors are restricted to read-only Auditor Collaboration & Evidence artifacts for their authorized engagement window.
                </p>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {auditorGrants.map((aud) => (
                    <div key={aud.id} className="p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{aud.userName}</span>
                        <span className="font-mono text-[11px] text-emerald-700 font-semibold">{aud.status}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{aud.userEmail}</div>
                      <div className="text-slate-700">
                        Engagement: {aud.scopedEngagementTitle || 'Scoped Audit Engagement'}
                      </div>
                      {aud.accessExpiresAt && (
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-800 font-mono">
                          <Clock className="w-3.5 h-3.5" />
                          Expires {new Date(aud.accessExpiresAt).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  ))}
                  {auditorGrants.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No external auditors currently authorized for this workspace.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: MFA POLICY, ACCESS REQUESTS, SECURITY LOG & VERIFICATION */}
          {activeTab === 'security-activity' && (
            <div className="space-y-6">
              {/* Interactive Auth Verification Suite */}
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/70 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Authentication & IAM Security Verification Suite
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Runs live checks against backend auth middleware, redirect allowlisting, RBAC boundaries, and transparently marks uninitialized Migration 001/001b checks as blocked.
                    </p>
                  </div>
                  <button
                    onClick={() => void handleRunVerificationSuite()}
                    disabled={runningTests}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold disabled:opacity-60 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {runningTests ? 'Running Verification...' : 'Run Security Verification'}
                  </button>
                </div>

                {testSummary && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-4 text-xs font-mono">
                      <span className="text-emerald-700 font-semibold">PASSED: {testSummary.passed}</span>
                      <span className="text-red-700 font-semibold">FAILED: {testSummary.failed}</span>
                      <span className="text-amber-700 font-semibold">
                        BLOCKED (DB UNINITIALIZED): {testSummary.blockedDbUninitialized}
                      </span>
                      <span className="text-slate-600">
                        MANUAL CHECKS: {testSummary.manualVerificationRequired}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {testSummary.results.map((item) => (
                        <div key={item.id} className="p-3 text-xs flex items-start justify-between gap-4">
                          <div className="space-y-0.5">
                            <div className="font-semibold text-slate-900">
                              <span className="font-mono text-[11px] text-slate-500 mr-2">{item.id}</span>
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-600">{item.evidence}</div>
                          </div>
                          <span
                            className={`font-mono text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
                              item.status === 'PASSED'
                                ? 'text-emerald-700'
                                : item.status === 'FAILED'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {item.status === 'PASSED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {item.status === 'FAILED' && <XCircle className="w-3.5 h-3.5" />}
                            {item.status !== 'PASSED' && item.status !== 'FAILED' && (
                              <FileWarning className="w-3.5 h-3.5" />
                            )}
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Mandatory MFA Policy */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Lock className="w-4 h-4 text-[#00205b]" />
                    Mandatory MFA Enforcement Policy (AAL2)
                  </div>
                  <div className="space-y-2 text-xs">
                    {[
                      { role: 'Platform Administrators', policy: 'Mandatory TOTP (AAL2)' },
                      { role: 'Grimsky Advisors', policy: 'Mandatory TOTP (AAL2)' },
                      { role: 'Client Owners & Administrators', policy: 'Mandatory TOTP (AAL2)' },
                      { role: 'External Auditors', policy: 'Mandatory TOTP (AAL2)' },
                      { role: 'Compliance Managers & Employees', policy: 'Recommended (Org-Enforceable)' },
                    ].map((row) => (
                      <div key={row.role} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                        <span className="text-slate-700">{row.role}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#00205b]">{row.policy}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Prospective Client Access Requests */}
                <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-900">
                    Prospective Client Access Requests ({overview?.accessRequests.length ?? 0})
                  </div>
                  {(overview?.accessRequests || []).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No pending prospective client requests. Submissions from `/request-access` appear here for Platform Admin review without auto-provisioning.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {overview!.accessRequests.map((req) => (
                        <div key={req.id} className="py-2.5 text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-900">{req.organizationName}</span>
                            <span className="font-mono text-[11px] text-amber-700">{req.status}</span>
                          </div>
                          <div className="text-slate-600">
                            {req.fullName} · <span className="font-mono">{req.workEmail}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {req.industry} · {req.jurisdiction} · Frameworks: {req.targetFrameworks.join(', ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Append-Only Security & Authentication Activity Log */}
              <div>
                <h2 className="text-sm font-bold text-slate-900">Append-Only Security & Auth Activity Log</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Records authentication and authorization lifecycle events without storing passwords, bearer tokens, or recovery secrets.
                </p>
                <div className="mt-3 border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                        <th className="py-2.5 px-3 font-semibold">Event</th>
                        <th className="py-2.5 px-3 font-semibold">Actor</th>
                        <th className="py-2.5 px-3 font-semibold">Target / Details</th>
                        <th className="py-2.5 px-3 font-semibold">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(overview?.securityEvents || []).map((evt) => (
                        <tr key={evt.id}>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                            {new Date(evt.timestamp).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-[#00205b] whitespace-nowrap">
                            {evt.eventType}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">{evt.actorEmail}</td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div className="font-medium text-slate-900">{evt.targetSummary}</div>
                            <div className="text-[11px] text-slate-500">{evt.details}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            <span
                              className={
                                evt.outcome === 'SUCCESS'
                                  ? 'text-emerald-700 font-semibold'
                                  : evt.outcome === 'BLOCKED'
                                    ? 'text-red-700 font-semibold'
                                    : 'text-amber-700 font-semibold'
                              }
                            >
                              {evt.outcome}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Issue Invitation Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="bg-[#00205b] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MailPlus className="w-4 h-4 text-blue-200" />
                <h3 className="text-sm font-bold">Issue Organization Invitation</h3>
              </div>
              <button onClick={() => setInviteModalOpen(false)} className="text-blue-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleIssueInvitation} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Work Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@organization.com"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00205b]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Target Organization</label>
                  <select
                    value={inviteOrgId}
                    onChange={(e) => setInviteOrgId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#00205b]"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Proposed Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as CanonicalMembershipRole)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono focus:outline-none focus:border-[#00205b]"
                  >
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    {overview?.callerIsPlatformAdmin && <option value="ADVISOR">ADVISOR</option>}
                  </select>
                </div>
              </div>

              {inviteRole === 'AUDITOR' && (
                <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/50 space-y-3">
                  <div className="font-semibold text-[#00205b]">
                    Mandatory External Auditor Engagement Scope
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Engagement ID</label>
                      <input
                        type="text"
                        required
                        value={inviteEngagementId}
                        onChange={(e) => setInviteEngagementId(e.target.value)}
                        placeholder="ENG-2026-SOC2"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Engagement Title</label>
                      <input
                        type="text"
                        required
                        value={inviteEngagementTitle}
                        onChange={(e) => setInviteEngagementTitle(e.target.value)}
                        placeholder="FY2026 SOC 2 Type II Audit"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Authorized Frameworks</label>
                    <div className="flex flex-wrap gap-2">
                      {FRAMEWORK_OPTIONS.map((fw) => (
                        <label key={fw} className="inline-flex items-center gap-1.5 text-[11px] font-mono">
                          <input
                            type="checkbox"
                            checked={inviteFrameworks.includes(fw)}
                            onChange={() => toggleFrameworkSelection(fw)}
                          />
                          {fw}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Invitation Expiration (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={inviteExpiresDays}
                  onChange={(e) => setInviteExpiresDays(Number(e.target.value))}
                  className="w-32 px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="px-4 py-2 rounded-lg bg-[#00205b] text-white font-semibold hover:bg-[#001740] disabled:opacity-60"
                >
                  {inviteSubmitting ? 'Issuing Invitation...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
