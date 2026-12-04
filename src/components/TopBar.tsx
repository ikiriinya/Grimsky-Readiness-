// ==============================================================================
// GRIMSKY READINESS — Contextual Top Bar with Breadcrumbs, Global Search,
// Tenant Switcher, Multi-Role View Switcher & Active JWT Claims Inspector
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import React, { useState, useMemo } from 'react';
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
} from 'lucide-react';
import { UserPerspectiveRole } from '../types/schema';
import { PrimaryNavSection } from '../types/gre';
import { MODULE_SECONDARY_NAV } from './AppSidebar';
import { useAuthSession } from '../context/AuthSessionContext';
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
  SETTINGS: 'Settings',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  activeSubView,
  onNavigate,
  onOpenMobileMenu,
}) => {
  const {
    perspective,
    backendRole,
    session,
    currentOrg,
    organizations,
    switchPerspective,
    switchOrg,
  } = useAuthSession();
  const { activeAssessment, policies, vendors, obligations, trustDisclosures } = useGramAssessment();

  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [jwtModalOpen, setJwtModalOpen] = useState(false);
  const [copiedJwt, setCopiedJwt] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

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

  const roles: { role: UserPerspectiveRole; label: string; desc: string; backend: string }[] = [
    {
      role: 'ADVISOR',
      label: 'Advisor (Partner)',
      desc: 'Lead Advisory Partner (Caroline Ikiriinya). Full oversight, methodology calibration & approvals.',
      backend: 'OWNER',
    },
    {
      role: 'CLIENT',
      label: 'Client (Org Admin)',
      desc: 'Client compliance manager. Manages controls, uploads evidence, reviews risks and policies.',
      backend: 'OWNER',
    },
    {
      role: 'AUDITOR',
      label: 'Auditor (External Assessor)',
      desc: 'Independent CPA / ISO auditor. Scoped read-only access via Auditor Collaboration Portal.',
      backend: 'AUDITOR',
    },
    {
      role: 'STAFF',
      label: 'Staff (Team Member)',
      desc: 'Internal team member. Views assigned actions and policies; cannot alter control states.',
      backend: 'VIEWER',
    },
  ];

  const handleSelectRole = (r: UserPerspectiveRole) => {
    switchPerspective(r);
    setRoleDropdownOpen(false);
    if (r === 'AUDITOR') {
      onNavigate('ASSURANCE', 'auditor');
    } else if (r === 'ADVISOR') {
      onNavigate('ADVISOR_CONSOLE', 'portfolio');
    }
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
            {activeAssessment.organizationName}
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

      {/* Right: Live Global Search + Tenant + Role Switcher */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global Cross-Module Search */}
        <div className="relative hidden md:block w-56 xl:w-64">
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

        {/* JWT Inspector Button */}
        <button
          onClick={() => setJwtModalOpen(true)}
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700 transition-colors whitespace-nowrap"
          title="Inspect Active JWT Session Claims"
        >
          <Key className="w-3.5 h-3.5 text-[#00205b]" />
          <span>{session.claims.role}</span>
        </button>

        {/* Organization Tenant Switcher */}
        <div className="relative">
          <button
            onClick={() => {
              setOrgDropdownOpen(!orgDropdownOpen);
              setRoleDropdownOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800 transition-colors whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5 text-[#00205b]" />
            <span className="hidden sm:inline max-w-[120px] truncate">{currentOrg.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {orgDropdownOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-semibold text-slate-900">Tenant Organization</div>
                <div className="text-[11px] text-slate-500">Isolated workspace data & evidence vault</div>
              </div>
              <div className="py-1 space-y-1">
                {organizations.map((org) => (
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
            </div>
          )}
        </div>

        {/* Multi-Role Perspective Switcher */}
        <div className="relative">
          <button
            onClick={() => {
              setRoleDropdownOpen(!roleDropdownOpen);
              setOrgDropdownOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00205b] hover:bg-[#001740] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5 text-blue-200" />
            <span>{perspective}</span>
            <ChevronDown className="w-3.5 h-3.5 text-blue-200" />
          </button>

          {roleDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50">
              <div className="px-3 py-2 border-b border-slate-100">
                <div className="text-xs font-semibold text-slate-900">Workspace Perspective</div>
                <div className="text-[11px] text-slate-500">
                  Switch active JWT role & workspace access scope
                </div>
              </div>
              <div className="py-1 space-y-1">
                {roles.map((r) => (
                  <button
                    key={r.role}
                    onClick={() => handleSelectRole(r.role)}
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
            </div>
          )}
        </div>
      </div>

      {/* Active JWT Claims Inspector Modal */}
      {jwtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden text-slate-800">
            <div className="bg-[#00205b] text-white p-4 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-teal-300" />
                <h3 className="font-bold text-sm">Active JWT Session Claims (Prototype Auth Context)</h3>
              </div>
              <button onClick={() => setJwtModalOpen(false)} className="text-blue-200 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500">Perspective</span>
                  <div className="font-bold text-slate-900">{perspective}</div>
                </div>
                <div>
                  <span className="text-slate-500">RLS Role</span>
                  <div className="font-bold text-[#00205b] font-mono">{backendRole}</div>
                </div>
                <div>
                  <span className="text-slate-500">Tenant ID</span>
                  <div className="font-mono text-[11px] text-slate-800 truncate">{currentOrg.id}</div>
                </div>
                <div>
                  <span className="text-slate-500">User Identity</span>
                  <div className="text-slate-900 font-medium truncate">{session.user.fullName}</div>
                </div>
              </div>
              <div className="bg-slate-900 text-teal-300 font-mono text-[11px] p-3.5 rounded-lg overflow-x-auto">
                <pre>{JSON.stringify(session.claims, null, 2)}</pre>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  onClick={copyJwt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                >
                  {copiedJwt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedJwt ? 'Copied Token' : 'Copy Bearer Token'}
                </button>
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
