// ==============================================================================
// GRIMSKY READINESS — Contextual Top Bar with Breadcrumbs, Global Search,
// Tenant Switcher, Multi-Role View Switcher & Active JWT Claims Inspector
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Menu,
  Search,
  Building2,
  UserCheck,
  ChevronDown,
  ChevronRight,
  Key,
  Check,
  Copy,
  X,
  LogOut,
  ShieldCheck,
  ArrowLeftRight,
  Bell,
} from 'lucide-react';
import { UnifiedNotificationRecord } from '../types/platformArchitecture';
import { UserPerspectiveRole } from '../types/schema';
import { PrimaryNavSection } from '../types/gre';
import { MODULE_SECONDARY_NAV } from './AppSidebar';
import { useAuthSession } from '../context/AuthSessionContext';
import { useAuthRouter } from '../context/AuthRouterContext';
import { useGramAssessment } from '../context/GramAssessmentContext';

interface TopBarProps {
  activeSection: PrimaryNavSection;
  activeSubView: string;
  onNavigate: (section: PrimaryNavSection, subView?: string) => void;
  onOpenMobileMenu: () => void;
}

const SECTION_LABELS: Record<PrimaryNavSection, string> = {
  OVERVIEW: 'Executive Overview',
  ASSESS: 'Grimsky Assess',
  RISK: 'Grimsky Risk',
  GOVERN: 'Grimsky Govern',
  ASSURANCE: 'Grimsky Assurance',
  TRUST: 'Grimsky Trust',
  ACTION_CENTER: 'Action Center',
  REPORTS: 'Reports & Analytics',
  ADVISOR_CONSOLE: 'My Grimsky Advisor',
  AUDITOR_PORTAL: 'Grimsky Auditor Portal',
  SETTINGS: 'Settings',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  activeSubView,
  onNavigate,
  onOpenMobileMenu,
}) => {
  const {
    authMode,
    authOrgContext,
    mfaState,
    authorizedWorkspaces,
    activeWorkspace,
    selectAuthorizedWorkspace,
    signOut,
    exitIsolatedDemoMode,
    perspective,
    backendRole,
    session,
    currentOrg,
    organizations,
    switchPerspective,
    switchOrg,
    fetchApi,
  } = useAuthSession();
  const { navigate } = useAuthRouter();
  const { activeAssessment, policies, vendors, obligations, trustDisclosures } = useGramAssessment();

  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<UnifiedNotificationRecord[]>([]);
  const [jwtModalOpen, setJwtModalOpen] = useState(false);
  const [copiedJwt, setCopiedJwt] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetchApi('/api/v1/platform/notifications');
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data?.notifications) {
        setNotifications(json.data.notifications);
      }
    } catch {
      // Quietly ignore transient fetch cancellation during workspace switch
    }
  }, [fetchApi]);

  useEffect(() => {
    setNotifications([]);
    void loadNotifications();
  }, [currentOrg.id, perspective, loadNotifications]);

  const handleMarkNotificationRead = async (notificationId: string) => {
    try {
      const res = await fetchApi(`/api/v1/platform/notifications/${notificationId}/read`, {
        method: 'POST',
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, readStatus: 'READ' } : n))
        );
      }
    } catch {
      // Ignore network hiccup
    }
  };

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => n.readStatus === 'UNREAD').length,
    [notifications]
  );

  const subLabel = useMemo(() => {
    const list = MODULE_SECONDARY_NAV[activeSection as keyof typeof MODULE_SECONDARY_NAV];
    if (!list) return null;
    return list.find((i) => i.id === activeSubView)?.label || null;
  }, [activeSection, activeSubView]);

  // Live Cross-Module Search across Controls/Indicators, Risks, Policies, Vendors, Obligations & Disclosures
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: {
      id: string;
      type: string;
      title: string;
      subtitle: string;
      section: PrimaryNavSection;
      subView: string;
    }[] = [];

    activeAssessment.indicators.forEach((ind) => {
      if (
        ind.title.toLowerCase().includes(q) ||
        (ind.controlCode && ind.controlCode.toLowerCase().includes(q)) ||
        ind.code.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `ind-${ind.id}`,
          type: 'Indicator',
          title: `${ind.controlCode ? `${ind.controlCode} · ` : ''}${ind.title}`,
          subtitle: `Grimsky Assess · ${ind.ownerName}`,
          section: 'ASSESS',
          subView: 'workspace',
        });
      }
    });

    activeAssessment.risks.forEach((r) => {
      if (r.title.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)) {
        hits.push({
          id: `rsk-${r.id}`,
          type: 'Risk',
          title: `${r.code} · ${r.title}`,
          subtitle: `Grimsky Risk · Residual ${r.residualRiskScore}/25`,
          section: 'RISK',
          subView: 'register',
        });
      }
    });

    policies.forEach((p) => {
      if (p.title.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)) {
        hits.push({
          id: `pol-${p.id}`,
          type: 'Policy',
          title: `${p.code} · ${p.title}`,
          subtitle: `Grimsky Govern · ${p.status}`,
          section: 'GOVERN',
          subView: 'policies',
        });
      }
    });

    vendors.forEach((v) => {
      if (v.name.toLowerCase().includes(q) || v.category.toLowerCase().includes(q)) {
        hits.push({
          id: `vnd-${v.id}`,
          type: 'Vendor',
          title: v.name,
          subtitle: `Grimsky Risk · ${v.category}`,
          section: 'RISK',
          subView: 'third-party',
        });
      }
    });

    obligations.forEach((o) => {
      if (
        o.title.toLowerCase().includes(q) ||
        o.clauseRef.toLowerCase().includes(q) ||
        o.frameworkCode.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `obl-${o.id}`,
          type: 'Obligation',
          title: `${o.frameworkCode} ${o.clauseRef} · ${o.title}`,
          subtitle: `Grimsky Assess · ${o.jurisdiction}`,
          section: 'ASSESS',
          subView: 'obligations',
        });
      }
    });

    trustDisclosures.forEach((t) => {
      if (t.title.toLowerCase().includes(q)) {
        hits.push({
          id: `td-${t.id}`,
          type: 'Trust',
          title: t.title,
          subtitle: `Grimsky Trust · ${t.approvalStatus}`,
          section: 'TRUST',
          subView: 'disclosures',
        });
      }
    });

    return hits.slice(0, 8);
  }, [searchQuery, activeAssessment.indicators, activeAssessment.risks, policies, vendors, obligations, trustDisclosures]);

  const demoRoles: { role: UserPerspectiveRole; label: string; desc: string; backend: string }[] = [
    {
      role: 'ADVISOR',
      label: 'Advisor (Partner)',
      desc: 'Lead Advisory Partner preview. Full oversight, methodology calibration & IAM administration.',
      backend: 'OWNER',
    },
    {
      role: 'CLIENT',
      label: 'Client (Org Admin)',
      desc: 'Client compliance manager preview. Manages controls, uploads evidence, reviews risks and policies.',
      backend: 'OWNER',
    },
    {
      role: 'AUDITOR',
      label: 'Auditor (External Assessor)',
      desc: 'Independent CPA / ISO auditor preview. Scoped read-only access via Auditor Collaboration Portal.',
      backend: 'AUDITOR',
    },
    {
      role: 'STAFF',
      label: 'Staff (Team Member)',
      desc: 'Internal team member preview. Views assigned actions and policies; cannot alter control states.',
      backend: 'VIEWER',
    },
  ];

  const handleSelectDemoRole = (r: UserPerspectiveRole) => {
    switchPerspective(r);
    setAccountMenuOpen(false);
    if (r === 'AUDITOR') {
      onNavigate('AUDITOR_PORTAL', 'engagement-overview');
    } else if (r === 'ADVISOR') {
      onNavigate('ADVISOR_CONSOLE', 'portfolio');
    } else {
      onNavigate('OVERVIEW', 'overview');
    }
  };

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    if (authMode === 'ISOLATED_DEMO') {
      exitIsolatedDemoMode();
    } else {
      await signOut();
    }
    navigate('/login', { replace: true });
  };

  const copyJwt = () => {
    navigator.clipboard?.writeText(session.token);
    setCopiedJwt(true);
    setTimeout(() => setCopiedJwt(false), 2000);
  };

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      {/* Left: Mobile Trigger + Contextual Breadcrumb Trail */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
          <button
            onClick={() => onNavigate('OVERVIEW', 'overview')}
            className="text-slate-500 hover:text-[#00205b] font-medium whitespace-nowrap hidden sm:inline"
          >
            {activeWorkspace?.organizationName || currentOrg.name}
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 hidden sm:inline" />
          <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
            {SECTION_LABELS[activeSection]}
          </span>
          {subLabel && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="text-[#00205b] font-medium whitespace-nowrap truncate">
                {subLabel}
              </span>
            </>
          )}
        </nav>
      </div>

      {/* Right: Live Global Search + Authorized Workspace Switcher + Authenticated Account Menu */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Cross-Module Search */}
        <div className="relative hidden md:block w-52 xl:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search controls, risks, policies..."
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#00205b]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchFocused && searchQuery.trim().length >= 2 && (
            <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-50">
              {searchResults.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  No matching controls, risks, policies, or obligations found.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {searchResults.map((hit) => (
                    <button
                      key={hit.id}
                      onMouseDown={() => {
                        onNavigate(hit.section, hit.subView);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {hit.title}
                        </span>
                        <span className="text-[10px] font-mono text-[#00205b] shrink-0">
                          {hit.type}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">{hit.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unified Platform Notification Center (Confidential-Safe Summaries) */}
        <div className="relative">
          <button
            onClick={() => {
              const nextOpen = !notificationsOpen;
              setNotificationsOpen(nextOpen);
              setOrgDropdownOpen(false);
              setAccountMenuOpen(false);
              if (nextOpen) void loadNotifications();
            }}
            className="relative inline-flex items-center justify-center p-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors"
            title="Unified Platform Notifications"
            aria-label="Unified Platform Notifications"
          >
            <Bell className="w-4 h-4 text-[#00205b]" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-84 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-50">
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-900">Unified Notifications</div>
                  <div className="text-[10px] text-slate-500">
                    Redacted cross-module alerts · Tenant-scoped
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {unreadNotificationsCount} unread
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500">
                    No active platform notifications for this organization.
                  </div>
                ) : (
                  notifications.slice(0, 10).map((ntf) => (
                    <div
                      key={ntf.id}
                      className={`p-3.5 text-xs space-y-1 ${
                        ntf.readStatus === 'UNREAD' ? 'bg-blue-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900 leading-snug">
                          {ntf.title}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            ntf.priority === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-800'
                              : ntf.priority === 'HIGH'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {ntf.priority}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {ntf.safeSummary}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400 font-mono">
                        <span>{ntf.sourceModule}</span>
                        {ntf.readStatus === 'UNREAD' ? (
                          <button
                            onClick={() => void handleMarkNotificationRead(ntf.id)}
                            className="text-[#00205b] font-semibold hover:underline"
                          >
                            Mark read
                          </button>
                        ) : (
                          <span>Read</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Session Claims Inspector (Preview or Platform Admin diagnostic) */}
        <button
          onClick={() => setJwtModalOpen(true)}
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700 transition-colors whitespace-nowrap"
          title="Inspect Verified Session Context"
        >
          <Key className="w-3.5 h-3.5 text-[#00205b]" />
          <span>{authOrgContext?.effectiveRole || session.claims.role}</span>
        </button>

        {/* Authorized Organization Workspace Switcher */}
        <div className="relative">
          <button
            onClick={() => {
              setOrgDropdownOpen(!orgDropdownOpen);
              setAccountMenuOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5 text-[#00205b]" />
            <span className="hidden sm:inline max-w-[130px] truncate">
              {activeWorkspace?.organizationName || currentOrg.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {orgDropdownOpen && (
            <div className="absolute right-0 mt-2 w-76 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-semibold text-slate-900">Authorized Workspaces</div>
                <div className="text-[11px] text-slate-500">
                  Switching clears module state and reinitializes tenant isolation
                </div>
              </div>
              <div className="py-1 space-y-1 max-h-64 overflow-y-auto">
                {authMode === 'LIVE_SUPABASE'
                  ? authorizedWorkspaces.map((ws) => (
                      <button
                        key={ws.workspaceKey}
                        onClick={() => {
                          selectAuthorizedWorkspace(ws.workspaceKey);
                          setOrgDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          ws.workspaceKey === activeWorkspace?.workspaceKey
                            ? 'bg-blue-50 text-[#00205b] font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{ws.organizationName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {ws.effectiveRole} · {ws.tenantName}
                          </div>
                        </div>
                      </button>
                    ))
                  : organizations.map((org) => (
                      <button
                        key={org.id}
                        onClick={() => {
                          switchOrg(org);
                          setOrgDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          org.id === currentOrg.id
                            ? 'bg-blue-50 text-[#00205b] font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div>
                          <div className="font-medium">{org.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{org.slug}</div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {org.activeFrameworks?.length || 5} fw
                        </span>
                      </button>
                    ))}
              </div>
              {authorizedWorkspaces.length > 1 && (
                <div className="pt-1 mt-1 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setOrgDropdownOpen(false);
                      navigate('/select-workspace');
                    }}
                    className="w-full flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#00205b] hover:bg-slate-50"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Open Workspace Selector
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Account & Authorization Menu (Live Supabase = Verified Identity Only; Demo = Explicit Preview Switcher) */}
        <div className="relative">
          <button
            onClick={() => {
              setAccountMenuOpen(!accountMenuOpen);
              setOrgDropdownOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5 text-blue-200" />
            <span>
              {authMode === 'LIVE_SUPABASE'
                ? authOrgContext?.fullName || session.user.fullName
                : `Preview: ${perspective}`}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-blue-200" />
          </button>

          {accountMenuOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-semibold text-slate-900">
                  {authOrgContext?.fullName || session.user.fullName}
                </div>
                <div className="text-[11px] text-slate-500 font-mono truncate">
                  {authOrgContext?.email || session.user.email}
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[10px] font-mono text-[#00205b]">
                  <span>Role: {authOrgContext?.effectiveRole || backendRole}</span>
                  <span>·</span>
                  <span>MFA: {(mfaState.currentLevel || 'aal1').toUpperCase()}</span>
                </div>
              </div>

              {authMode === 'ISOLATED_DEMO' ? (
                <div className="py-1.5 space-y-1 border-b border-slate-100">
                  <div className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                    Isolated Development Preview Roles
                  </div>
                  {demoRoles.map((r) => (
                    <button
                      key={r.role}
                      onClick={() => handleSelectDemoRole(r.role)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                        r.role === perspective
                          ? 'bg-blue-50 text-[#00205b] font-semibold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{r.label}</span>
                        <span className="text-[10px] font-mono text-slate-500">{r.backend}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{r.desc}</p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-1.5 space-y-0.5 border-b border-slate-100">
                  <button
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate('/mfa/setup');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 hover:bg-slate-50 font-medium"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#00205b]" />
                    Multifactor Authentication (MFA)
                  </button>
                  {authorizedWorkspaces.length > 1 && (
                    <button
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigate('/select-workspace');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 hover:bg-slate-50 font-medium"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#00205b]" />
                      Switch Organization Workspace
                    </button>
                  )}
                </div>
              )}

              <div className="pt-1.5">
                <button
                  onClick={() => void handleSignOut()}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {authMode === 'ISOLATED_DEMO' ? 'Exit Preview & Go to Sign In' : 'Sign Out'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Verified Session Context Inspector Modal */}
      {jwtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden text-slate-800">
            <div className="bg-[#00205b] text-white p-4 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-teal-300" />
                <h3 className="font-bold text-sm">
                  {authMode === 'LIVE_SUPABASE'
                    ? 'Verified Supabase Auth & Organization Context'
                    : 'Isolated Development Preview Session Claims'}
                </h3>
              </div>
              <button onClick={() => setJwtModalOpen(false)} className="text-blue-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500">Auth Mode</span>
                  <div className="font-bold text-slate-900 font-mono">{authMode}</div>
                </div>
                <div>
                  <span className="text-slate-500">Effective Role</span>
                  <div className="font-bold text-[#00205b] font-mono">
                    {authOrgContext?.effectiveRole || backendRole}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Organization ID</span>
                  <div className="font-mono text-[11px] text-slate-800 truncate">{currentOrg.id}</div>
                </div>
                <div>
                  <span className="text-slate-500">MFA Assurance</span>
                  <div className="font-mono text-slate-900 font-semibold">
                    {(mfaState.currentLevel || 'aal1').toUpperCase()}
                  </div>
                </div>
              </div>
              <div className="bg-slate-900 text-teal-300 font-mono text-[11px] p-3.5 rounded-lg overflow-x-auto max-h-64">
                <pre>{JSON.stringify(authOrgContext || session.claims, null, 2)}</pre>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                {authMode === 'ISOLATED_DEMO' ? (
                  <button
                    onClick={copyJwt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    {copiedJwt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedJwt ? 'Copied Demo Token' : 'Copy Demo Token'}
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Live Bearer tokens are kept strictly inside memory & HTTPS requests.
                  </span>
                )}
                <button
                  onClick={() => setJwtModalOpen(false)}
                  className="px-4 py-2 bg-[#00205b] text-white rounded-lg text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

