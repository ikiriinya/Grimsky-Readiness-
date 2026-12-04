import React, { useState } from 'react';
import {
  ShieldCheck,
  Building2,
  UserCheck,
  ChevronDown,
  Database,
  LayoutDashboard,
  FileText,
  Activity,
  Layers,
  Sparkles,
  Lock,
  Key,
  CreditCard,
  Eye,
  Check,
  Copy,
  Radar,
  BookOpen,
  Sliders,
} from 'lucide-react';
import { Organization, UserPerspectiveRole } from '../types/schema';
import { useAuthSession } from '../context/AuthSessionContext';

interface NavbarProps {
  activeMainTab: 'WORKSPACE' | 'SCHEMA_STUDIO';
  onChangeMainTab: (tab: 'WORKSPACE' | 'SCHEMA_STUDIO') => void;
  activeSubTab: string;
  onChangeSubTab: (subTab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeMainTab,
  onChangeMainTab,
  activeSubTab,
  onChangeSubTab,
}) => {
  const { perspective, backendRole, session, currentOrg, organizations, switchPerspective, switchOrg } = useAuthSession();
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [jwtModalOpen, setJwtModalOpen] = useState(false);
  const [copiedJwt, setCopiedJwt] = useState(false);

  const roles: { role: UserPerspectiveRole; label: string; desc: string; badge: string; backend: string }[] = [
    {
      role: 'ADVISOR',
      label: 'Advisor (Partner)',
      desc: 'Lead Advisory Partner (Caroline Ikiriinya). Full administrative oversight, billing & token issuance.',
      badge: 'Full Partner Admin',
      backend: 'OWNER',
    },
    {
      role: 'CLIENT',
      label: 'Client (Org Admin)',
      desc: 'Client compliance manager. Manages controls, uploads evidence, reviews risk register.',
      badge: 'Tenant Admin',
      backend: 'OWNER',
    },
    {
      role: 'AUDITOR',
      label: 'Auditor (External Assessor)',
      desc: 'External CPA / ISO auditor. Scoped read-only access to approved controls with watermarked downloads.',
      badge: 'Token Read-Only',
      backend: 'AUDITOR',
    },
    {
      role: 'STAFF',
      label: 'Staff (Team Member)',
      desc: 'Internal team member / engineer. Views assigned tasks, acknowledges policies; cannot mutate controls.',
      badge: 'Read-Only Viewer',
      backend: 'VIEWER',
    },
  ];

  const handleSelectRole = (r: UserPerspectiveRole) => {
    switchPerspective(r);
    setRoleDropdownOpen(false);
    // If switching to Auditor, automatically route to the Auditor Portal
    if (r === 'AUDITOR') {
      onChangeMainTab('WORKSPACE');
      onChangeSubTab('auditor');
    }
  };

  const copyJwt = () => {
    navigator.clipboard?.writeText(session.token);
    setCopiedJwt(true);
    setTimeout(() => setCopiedJwt(false), 2000);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#00205b] text-white border-b border-blue-950/60 shadow-md">
      {/* Top Corporate Strip */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Co-Founders Credit */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-400 to-indigo-600 flex items-center justify-center shadow-inner">
                <ShieldCheck className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-lg tracking-tight text-white font-sans">
                    Grimsky<span className="text-blue-300 font-light">Readiness</span>
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-900/80 text-blue-200 border border-blue-700/60 tracking-wider">
                    v7.0 Full-Stack
                  </span>
                </div>
                <p className="text-[11px] text-blue-200/80 font-normal">
                  Founded by <span className="text-white font-medium">Caroline Ikiriinya</span>
                </p>
              </div>
            </div>

            {/* Main Mode Toggle: Live Workspace vs Schema Studio */}
            <div className="hidden md:flex items-center bg-blue-950/70 p-1 rounded-lg border border-blue-800/60">
              <button
                onClick={() => onChangeMainTab('WORKSPACE')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeMainTab === 'WORKSPACE'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-blue-200 hover:text-white hover:bg-blue-900/50'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Compliance Workspace
              </button>
              <button
                onClick={() => onChangeMainTab('SCHEMA_STUDIO')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeMainTab === 'SCHEMA_STUDIO'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                    : 'text-blue-200 hover:text-white hover:bg-blue-900/50'
                }`}
              >
                <Database className="w-3.5 h-3.5 text-teal-300" />
                Prisma & RLS Schema Studio
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] px-1.5 py-0.2 rounded font-mono">
                  PostgreSQL
                </span>
              </button>
            </div>
          </div>

          {/* Right Controls: Organization Switcher, Role Switcher & JWT Inspector */}
          <div className="flex items-center gap-3">
            {/* Active JWT Session Badge / Inspector Trigger */}
            <button
              onClick={() => setJwtModalOpen(true)}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-950/90 hover:bg-blue-900/90 border border-blue-700/60 text-[11px] font-mono text-teal-300 transition-colors"
              title="Inspect Active JWT Session Claims"
            >
              <Key className="w-3.5 h-3.5 text-teal-400" />
              <span>JWT: {session.claims.role}</span>
            </button>

            {/* Organization Tenant Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setOrgDropdownOpen(!orgDropdownOpen);
                  setRoleDropdownOpen(false);
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-900/60 hover:bg-blue-900 border border-blue-700/60 text-xs font-medium text-white transition-colors"
                title="Switch Multi-Tenant Organization"
              >
                <Building2 className="w-3.5 h-3.5 text-blue-300" />
                <div className="text-left hidden sm:block">
                  <span className="block text-[10px] text-blue-300/80 leading-none">Tenant Org:</span>
                  <span className="font-semibold">{currentOrg.name}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-blue-300" />
              </button>

              {orgDropdownOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-2xl border border-slate-200 text-slate-800 p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Multi-Tenant Isolation
                    </p>
                    <p className="text-xs text-slate-600">
                      Select client tenant to load isolated S3 lockers and controls:
                    </p>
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
                            ? 'bg-blue-50 text-[#00205b] font-semibold border border-blue-200'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div>
                          <p className="font-medium">{org.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{org.slug}</p>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                          {org.activeFrameworks?.length || 5} fw
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Multi-Role View Switcher: Advisor, Client, Auditor, Staff */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleDropdownOpen(!roleDropdownOpen);
                  setOrgDropdownOpen(false);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  perspective === 'ADVISOR'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-500/50 hover:bg-amber-500/30'
                    : perspective === 'CLIENT'
                    ? 'bg-blue-500/20 text-blue-200 border-blue-400/50 hover:bg-blue-500/30'
                    : perspective === 'AUDITOR'
                    ? 'bg-purple-500/20 text-purple-200 border-purple-400/50 hover:bg-purple-500/30'
                    : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50 hover:bg-emerald-500/30'
                }`}
                title="Switch Multi-Role View (Advisor, Client, Auditor, Staff)"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <div className="text-left hidden sm:block">
                  <span className="block text-[10px] text-blue-200/80 leading-none">Perspective:</span>
                  <span className="font-semibold">{perspective}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {roleDropdownOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 text-slate-800 p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Multi-Role View Switcher
                    </p>
                    <p className="text-xs text-slate-600">
                      Toggles JWT session claims & Supabase Row-Level Security permissions:
                    </p>
                  </div>
                  <div className="py-1 space-y-1">
                    {roles.map((r) => (
                      <button
                        key={r.role}
                        onClick={() => handleSelectRole(r.role)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors ${
                          r.role === perspective
                            ? 'bg-blue-50 text-[#00205b] font-semibold border border-blue-200'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{r.label}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {r.backend}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{r.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation for Workspace */}
      {activeMainTab === 'WORKSPACE' && (
        <div className="bg-[#001740] border-t border-blue-900/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav className="flex space-x-1 sm:space-x-2 overflow-x-auto py-2 text-xs font-medium">
              {[
                { id: 'dashboard', label: 'Executive Readiness', icon: LayoutDashboard },
                { id: 'dimensions', label: '6 Dimensions', icon: Radar },
                { id: 'advisor', label: 'Advisor Review', icon: UserCheck },
                { id: 'controls', label: 'Controls', icon: Layers },
                { id: 'evidence', label: 'Evidence Locker', icon: FileText },
                { id: 'telemetry', label: 'Telemetry', icon: Activity },
                { id: 'auditor', label: 'Auditor Portal', icon: Lock },
                { id: 'methodology', label: 'How It’s Calculated', icon: BookOpen },
                { id: 'calibration', label: 'Calibration', icon: Sliders },
                { id: 'billing', label: 'Billing', icon: CreditCard },
                { id: 'api-tester', label: 'API Lab', icon: Database },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => onChangeSubTab(tab.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white font-semibold shadow-xs'
                        : 'text-blue-200 hover:text-white hover:bg-blue-900/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Active JWT Session Inspector Modal */}
      {jwtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden text-slate-800">
            <div className="bg-[#00205b] text-white p-4 px-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-teal-400" />
                <h3 className="font-bold text-sm">
                  Active JWT Session Claims (Supabase Auth)
                </h3>
              </div>
              <button
                onClick={() => setJwtModalOpen(false)}
                className="text-blue-300 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500 font-mono">Perspective:</span>
                  <p className="font-bold text-slate-900">{perspective}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">PostgreSQL RLS Role:</span>
                  <p className="font-bold text-blue-700 font-mono">{backendRole}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">Tenant (org_id):</span>
                  <p className="font-mono text-[11px] text-slate-800 truncate" title={currentOrg.id}>
                    {currentOrg.id}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-mono">User Identity:</span>
                  <p className="text-slate-900 font-medium truncate">{session.user.fullName}</p>
                </div>
              </div>

              <div>
                <span className="text-slate-500 font-mono uppercase tracking-wider text-[10px]">
                  Decoded Claims Payload:
                </span>
                <div className="bg-slate-900 text-teal-300 font-mono text-[11px] p-3 rounded-lg overflow-x-auto border border-slate-800 mt-1">
                  <pre>{JSON.stringify(session.claims, null, 2)}</pre>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  onClick={copyJwt}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  {copiedJwt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedJwt ? 'Copied Token' : 'Copy Bearer Token'}
                </button>
                <button
                  onClick={() => setJwtModalOpen(false)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                >
                  Close Inspector
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
