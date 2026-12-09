// ==============================================================================
// GRIMSKY READINESS — Unified Primary Sidebar with Expandable Module Navigation
// Founder & Lead Architect: Caroline Ikiriinya
// Spec Section 20: Executive Overview, 5 Integrated Product Modules, Action Center,
// Reports & Analytics, My Grimsky Advisor, and Settings.
// ==============================================================================

import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  ShieldAlert,
  Landmark,
  BadgeCheck,
  Globe,
  ListChecks,
  BarChart3,
  Briefcase,
  Settings,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PrimaryNavSection } from '../types/gre';
import { useAuthSession } from '../context/AuthSessionContext';
import { evaluateRouteAuthorization } from '../config/rbacPolicy';

export interface ModuleNavItem {
  id: string;
  label: string;
}

export const MODULE_SECONDARY_NAV: Record<
  'ASSESS' | 'RISK' | 'GOVERN' | 'ASSURANCE' | 'TRUST' | 'ADVISOR_CONSOLE' | 'AUDITOR_PORTAL' | 'SETTINGS',
  ModuleNavItem[]
> = {
  ASSESS: [
    { id: 'overview', label: 'Assessment Overview' },
    { id: 'frameworks', label: 'My Frameworks' },
    { id: 'obligations', label: 'Regulatory Obligations' },
    { id: 'controls', label: 'Control Library' },
    { id: 'workspace', label: 'Assessment Workspace' },
    { id: 'gap-analysis', label: 'Gap Analysis' },
    { id: 'readiness-profile', label: 'Readiness Profile' },
    { id: 'improvement-plan', label: 'Improvement Plan' },
    { id: 'history', label: 'Assessment History' },
    { id: 'reports', label: 'Reports' },
  ],
  RISK: [
    { id: 'overview', label: 'Risk Overview' },
    { id: 'register', label: 'Risk Register' },
    { id: 'heatmap', label: 'Risk Heatmap' },
    { id: 'assessments', label: 'Risk Assessments' },
    { id: 'third-party', label: 'Third-Party Risk' },
    { id: 'treatments', label: 'Risk Treatment Plans' },
    { id: 'emerging', label: 'Emerging Risks' },
    { id: 'monitoring', label: 'Risk Monitoring' },
    { id: 'reports', label: 'Risk Reports' },
  ],
  GOVERN: [
    { id: 'overview', label: 'Governance Overview' },
    { id: 'structure', label: 'Governance Structure' },
    { id: 'accountability', label: 'Roles & Accountability' },
    { id: 'policies', label: 'Policies & Procedures' },
    { id: 'workforce', label: 'Workforce Compliance' },
    { id: 'training', label: 'Training & Awareness' },
    { id: 'oversight', label: 'Management Oversight' },
    { id: 'maturity', label: 'Institutional Maturity' },
    { id: 'improvement', label: 'Governance Improvement' },
    { id: 'reports', label: 'Governance Reports' },
  ],
  ASSURANCE: [
    { id: 'overview', label: 'Assurance Overview' },
    { id: 'evidence', label: 'Evidence Repository' },
    { id: 'requests', label: 'Evidence Requests' },
    { id: 'verification', label: 'Evidence Verification' },
    { id: 'testing', label: 'Control Testing' },
    { id: 'monitoring', label: 'Continuous Monitoring' },
    { id: 'integrations', label: 'Security Integrations' },
    { id: 'audit-prep', label: 'Audit Preparation' },
    { id: 'auditor', label: 'Auditor Collaboration' },
    { id: 'findings', label: 'Findings & Exceptions' },
    { id: 'reports', label: 'Assurance Reports' },
  ],
  TRUST: [
    { id: 'overview', label: 'Trust Overview' },
    { id: 'profile', label: 'Trust Profile' },
    { id: 'public-center', label: 'Public Trust Center' },
    { id: 'certifications', label: 'Certifications & Attestations' },
    { id: 'disclosures', label: 'Approved Disclosures' },
    { id: 'due-diligence', label: 'Customer Due Diligence' },
    { id: 'requests', label: 'Information Requests' },
    { id: 'sharing', label: 'External Document Sharing' },
    { id: 'publication', label: 'Publication Settings' },
    { id: 'reports', label: 'Trust Reports' },
  ],
  ADVISOR_CONSOLE: [
    { id: 'portfolio', label: 'Client Portfolio' },
    { id: 'review-queue', label: 'Assessment Oversight' },
    { id: 'methodology', label: 'Methodology Library' },
    { id: 'acceptance-tests', label: 'Engine Validation Tests' },
  ],
  AUDITOR_PORTAL: [
    { id: 'engagement-overview', label: 'Engagement Overview' },
    { id: 'assigned-organizations', label: 'Assigned Organizations' },
    { id: 'audit-scope', label: 'Audit Scope' },
    { id: 'applicable-frameworks', label: 'Applicable Frameworks' },
    { id: 'control-assessments', label: 'Control Assessments' },
    { id: 'evidence-repository', label: 'Evidence Repository' },
    { id: 'evidence-requests', label: 'Evidence Requests' },
    { id: 'control-testing', label: 'Control Testing' },
    { id: 'audit-findings', label: 'Audit Findings' },
    { id: 'management-responses', label: 'Management Responses' },
    { id: 'remediation-verification', label: 'Remediation Verification' },
    { id: 'audit-workpapers', label: 'Audit Workpapers' },
    { id: 'independent-reports', label: 'Independent Reports' },
    { id: 'engagement-history', label: 'Engagement History' },
    { id: 'account-security', label: 'Account and Security' },
  ],
  SETTINGS: [
    { id: 'iam', label: 'Identity & Access' },
    { id: 'backend-infrastructure', label: 'Backend Infrastructure' },
    { id: 'architecture-governance', label: 'Architecture & Governance' },
    { id: 'how-calculated', label: 'How Readiness Is Calculated' },
    { id: 'billing', label: 'Plans & Entitlements' },
    { id: 'schema-studio', label: 'Prisma & RLS Schema' },
    { id: 'api-lab', label: 'API & Integration Lab' },
  ],
};

interface AppSidebarProps {
  activeSection: PrimaryNavSection;
  activeSubView: string;
  onNavigate: (section: PrimaryNavSection, subView?: string) => void;
  openActionsCount: number;
  failedGatesCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeSection,
  activeSubView,
  onNavigate,
  openActionsCount,
  failedGatesCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const { authOrgContext } = useAuthSession();

  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({
    ASSESS: true,
    RISK: false,
    GOVERN: false,
    ASSURANCE: false,
    TRUST: false,
    ADVISOR_CONSOLE: false,
    AUDITOR_PORTAL: false,
    SETTINGS: false,
  });

  const canAccessSection = (section: PrimaryNavSection, subView: string = 'overview'): boolean => {
    if (!authOrgContext) return true;
    return evaluateRouteAuthorization({
      section,
      subView,
      isPlatformAdmin: authOrgContext.isPlatformAdmin,
      userCategory: authOrgContext.userCategory,
      permissions: authOrgContext.authorizedPermissions,
      moduleEntitlements: authOrgContext.moduleEntitlements,
    }).allowed;
  };

  const toggleExpand = (key: PrimaryNavSection) => {
    setExpandedModules((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handlePrimaryClick = (section: PrimaryNavSection, hasChildren: boolean) => {
    if (hasChildren) {
      setExpandedModules((prev) => ({ ...prev, [section]: true }));
      const allSubs = MODULE_SECONDARY_NAV[section as keyof typeof MODULE_SECONDARY_NAV] || [];
      const firstAllowedSub =
        allSubs.find((s) => canAccessSection(section, s.id))?.id || allSubs[0]?.id || 'overview';
      onNavigate(section, section === activeSection ? activeSubView : firstAllowedSub);
    } else {
      onNavigate(section, 'overview');
      onCloseMobile();
    }
  };

  const primaryItems: {
    id: PrimaryNavSection;
    label: string;
    group: 'CORE' | 'MODULES' | 'OPERATIONS';
    icon: React.ComponentType<{ className?: string }>;
    accentClass?: string;
    hasChildren: boolean;
    count?: number;
  }[] = [
    {
      id: 'OVERVIEW',
      label: 'Executive Overview',
      group: 'CORE',
      icon: LayoutDashboard,
      hasChildren: false,
    },
    {
      id: 'ASSESS',
      label: 'Grimsky Assess',
      group: 'MODULES',
      icon: ClipboardCheck,
      accentClass: 'text-blue-300',
      hasChildren: true,
    },
    {
      id: 'RISK',
      label: 'Grimsky Risk',
      group: 'MODULES',
      icon: ShieldAlert,
      accentClass: 'text-amber-300',
      hasChildren: true,
    },
    {
      id: 'GOVERN',
      label: 'Grimsky Govern',
      group: 'MODULES',
      icon: Landmark,
      accentClass: 'text-indigo-300',
      hasChildren: true,
    },
    {
      id: 'ASSURANCE',
      label: 'Grimsky Assurance',
      group: 'MODULES',
      icon: BadgeCheck,
      accentClass: 'text-teal-300',
      hasChildren: true,
      count: failedGatesCount > 0 ? failedGatesCount : undefined,
    },
    {
      id: 'TRUST',
      label: 'Grimsky Trust',
      group: 'MODULES',
      icon: Globe,
      accentClass: 'text-emerald-300',
      hasChildren: true,
    },
    {
      id: 'ACTION_CENTER',
      label: 'Action Center',
      group: 'OPERATIONS',
      icon: ListChecks,
      hasChildren: false,
      count: openActionsCount > 0 ? openActionsCount : undefined,
    },
    {
      id: 'REPORTS',
      label: 'Reports & Analytics',
      group: 'OPERATIONS',
      icon: BarChart3,
      hasChildren: false,
    },
    {
      id: 'ADVISOR_CONSOLE',
      label: 'My Grimsky Advisor',
      group: 'OPERATIONS',
      icon: Briefcase,
      hasChildren: true,
    },
    {
      id: 'AUDITOR_PORTAL',
      label: 'Grimsky Auditor Portal',
      group: 'OPERATIONS',
      icon: ShieldCheck,
      accentClass: 'text-teal-300',
      hasChildren: true,
    },
    {
      id: 'SETTINGS',
      label: 'Settings',
      group: 'OPERATIONS',
      icon: Settings,
      hasChildren: true,
    },
  ];

  const renderGroup = (title: string | null, groupKey: 'CORE' | 'MODULES' | 'OPERATIONS') => {
    const items = primaryItems.filter((item) => {
      if (item.group !== groupKey) return false;
      if (!authOrgContext) return true;
      if (item.hasChildren) {
        const subItems = MODULE_SECONDARY_NAV[item.id as keyof typeof MODULE_SECONDARY_NAV] || [];
        return subItems.some((sub) => canAccessSection(item.id, sub.id));
      }
      return canAccessSection(item.id, 'overview');
    });
    if (items.length === 0) return null;
    return (
      <div className="space-y-0.5">
        {title && (
          <div className="px-3 pt-4 pb-1.5 text-[11px] font-medium text-blue-300/70 tracking-wide">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const isExpanded = expandedModules[item.id] || isActive;
          const subItems = item.hasChildren
            ? (MODULE_SECONDARY_NAV[item.id as keyof typeof MODULE_SECONDARY_NAV] || []).filter((sub) =>
                canAccessSection(item.id, sub.id)
              )
            : [];

          return (
            <div key={item.id}>
              <div className="flex items-center">
                <button
                  onClick={() => handlePrimaryClick(item.id, item.hasChildren)}
                  className={`flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-700/80 text-white'
                      : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.accentClass || 'text-blue-300'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {item.count !== undefined && (
                      <span className="font-mono text-[11px] text-blue-200 tabular-nums">
                        {item.count}
                      </span>
                    )}
                    {item.hasChildren && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(item.id);
                        }}
                        className="p-0.5 rounded hover:bg-white/15"
                        aria-label={`Toggle ${item.label} navigation`}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-blue-300" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-blue-300/70" />
                        )}
                      </span>
                    )}
                  </span>
                </button>
              </div>

              {item.hasChildren && isExpanded && (
                <div className="mt-0.5 ml-4 pl-3 border-l border-blue-800/70 space-y-0.5 py-1">
                  {subItems.map((sub) => {
                    const subActive = isActive && activeSubView === sub.id;
                    return (
                      <button
                        key={sub.id}
                        onClick={() => {
                          onNavigate(item.id, sub.id);
                          onCloseMobile();
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors truncate ${
                          subActive
                            ? 'bg-white/15 text-white font-semibold'
                            : 'text-blue-200/80 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#00205b] text-white w-64 shrink-0 select-none">
      {/* Brand Lockup */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-blue-900/70 shrink-0">
        <button
          onClick={() => {
            onNavigate('OVERVIEW', 'overview');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
              Grimsky<span className="text-blue-300 font-normal">Readiness</span>
            </div>
            <div className="text-[11px] text-blue-300/80 whitespace-nowrap">
              Readiness Engine Platform
            </div>
          </div>
        </button>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-blue-200 hover:text-white hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {renderGroup(null, 'CORE')}
        {renderGroup('Product Modules', 'MODULES')}
        {renderGroup('Operations & Advisory', 'OPERATIONS')}
      </nav>

      {/* Quiet Footer */}
      <div className="px-4 py-3 border-t border-blue-900/70 text-[11px] text-blue-300/75 space-y-1 shrink-0">
        <div className="font-medium text-blue-100">Caroline Ikiriinya</div>
        <div className="text-[10px] text-blue-300/70">Founder & Lead Architect</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-64 border-r border-blue-950/60">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 flex h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
