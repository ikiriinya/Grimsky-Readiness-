// ==============================================================================
// GRIMSKY READINESS — Consolidated Enterprise Configuration Registry
// Founder & Lead Architect: Caroline Ikiriinya
//
// Consolidates all 13 configurable enterprise setting domains, protects
// security-sensitive settings and GRAM methodology integrity, and versions
// consequential configuration changes.
// ==============================================================================

import { AdministrativeTier } from '../types/platformArchitecture';

export type ConfigDomainId =
  | 'JURISDICTIONS'
  | 'FRAMEWORKS'
  | 'REGULATORY_CLASSIFICATIONS'
  | 'ORGANIZATIONAL_INDUSTRIES'
  | 'RISK_CATEGORIES'
  | 'DOCUMENT_CLASSIFICATIONS'
  | 'NOTIFICATION_PREFERENCES'
  | 'REPORTING_TEMPLATES'
  | 'COMMERCIAL_PLANS'
  | 'MODULE_ENTITLEMENTS'
  | 'ORGANIZATIONAL_SETTINGS'
  | 'APPROVED_WORKFLOW_CONFIGURATIONS'
  | 'ASSESSMENT_METHODOLOGY_VERSIONS';

export interface EnterpriseConfigDomainEntry {
  domainId: ConfigDomainId;
  label: string;
  scope: 'GLOBAL_PLATFORM' | 'TENANT_ORGANIZATION';
  securitySensitive: boolean;
  versionedChangesRequired: boolean;
  editableByTiers: AdministrativeTier[];
  requiresMfaAal2ToModify: boolean;
  currentConfigVersion: string;
  authoritativeSourcePath: string;
  integrityProtectionRule: string;
}

export interface ConfigurationVersionChange {
  id: string;
  domainId: ConfigDomainId;
  previousVersion: string;
  newVersion: string;
  changedByUserId: string;
  changedByTier: AdministrativeTier;
  summary: string;
  timestamp: string;
}

export const ENTERPRISE_CONFIGURATION_DOMAINS: EnterpriseConfigDomainEntry[] = [
  {
    domainId: 'JURISDICTIONS',
    label: 'Regulatory Jurisdictions & Legal Scopes',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: false,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/config/internationalConfig.ts',
    integrityProtectionRule: 'Read-only to tenants; updates never retroactively alter completed assessments.',
  },
  {
    domainId: 'FRAMEWORKS',
    label: 'Global Frameworks & Versioned Obligation Catalogs',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.2',
    authoritativeSourcePath: 'src/services/globalKnowledgeRegistry.ts',
    integrityProtectionRule: 'Semantic versioning mandatory; amendments issue BR-001 client review notices.',
  },
  {
    domainId: 'REGULATORY_CLASSIFICATIONS',
    label: 'Regulatory Applicability & Authority Classifications',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: false,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/config/internationalConfig.ts',
    integrityProtectionRule: 'Never infers regulatory applicability solely from country code.',
  },
  {
    domainId: 'ORGANIZATIONAL_INDUSTRIES',
    label: 'Industry & Sector Taxonomy',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: false,
    versionedChangesRequired: false,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: false,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/config/internationalConfig.ts',
    integrityProtectionRule: 'Standardized industry codes shared across scoping and reporting.',
  },
  {
    domainId: 'RISK_CATEGORIES',
    label: 'Enterprise Risk Classifications & Heatmaps',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: false,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/masterDataRegistry.ts',
    integrityProtectionRule: 'Consistent 5x5 likelihood-impact calculation across Risk & GRAM D4.',
  },
  {
    domainId: 'DOCUMENT_CLASSIFICATIONS',
    label: 'Confidentiality & Storage Bucket Classifications',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/masterDataRegistry.ts',
    integrityProtectionRule: 'AUDITOR_FIRM_CONFIDENTIAL and RESTRICTED_CLIENT_DATA cannot be downgraded to PUBLIC.',
  },
  {
    domainId: 'NOTIFICATION_PREFERENCES',
    label: 'Tenant Notification Channels & Redaction Preferences',
    scope: 'TENANT_ORGANIZATION',
    securitySensitive: true,
    versionedChangesRequired: false,
    editableByTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: false,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/workflowEngine.ts',
    integrityProtectionRule: 'Email redaction of confidential client content is mandatory and cannot be disabled.',
  },
  {
    domainId: 'REPORTING_TEMPLATES',
    label: 'Standardized Reporting Structures & Disclosures',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/sharedReportingService.ts',
    integrityProtectionRule: 'All templates stamp methodology version, assessment scope, period, and source record IDs.',
  },
  {
    domainId: 'COMMERCIAL_PLANS',
    label: 'Commercial Subscription Tiers & Quotas',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/config/commercialConfig.ts',
    integrityProtectionRule: 'DB trigger blocks client admins from mutating plan, seat, or storage quota columns.',
  },
  {
    domainId: 'MODULE_ENTITLEMENTS',
    label: 'Per-Organization 5-Module Commercial Entitlements',
    scope: 'TENANT_ORGANIZATION',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/config/commercialConfig.ts',
    integrityProtectionRule: 'Entitlements are distinct from assessment scope and regulatory applicability.',
  },
  {
    domainId: 'ORGANIZATIONAL_SETTINGS',
    label: 'Client Profile, Retention & Requested Residency Settings',
    scope: 'TENANT_ORGANIZATION',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/dataGovernanceAndDocumentsService.ts',
    integrityProtectionRule: 'Requested contractual residency never overwrites actual deployed infrastructure region.',
  },
  {
    domainId: 'APPROVED_WORKFLOW_CONFIGURATIONS',
    label: 'Centralized 16 Business Rules & SLA Escalation Matrix',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: '2026.1',
    authoritativeSourcePath: 'src/services/businessRulesRegistry.ts',
    integrityProtectionRule: 'Client tenants cannot disable mandatory compliance or approval workflow triggers.',
  },
  {
    domainId: 'ASSESSMENT_METHODOLOGY_VERSIONS',
    label: 'GRAM 6-Dimensional Scoring & Non-Compensatory Gates',
    scope: 'GLOBAL_PLATFORM',
    securitySensitive: true,
    versionedChangesRequired: true,
    editableByTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    requiresMfaAal2ToModify: true,
    currentConfigVersion: 'GRAM v2.1.0',
    authoritativeSourcePath: 'src/engine/gramScoringEngine.ts',
    integrityProtectionRule: 'Clients and external auditors cannot alter dimension weights or disable mandatory readiness gates.',
  },
];

class EnterpriseConfigRegistryService {
  private readonly changeLog: ConfigurationVersionChange[] = [];

  listDomains(): EnterpriseConfigDomainEntry[] {
    return [...ENTERPRISE_CONFIGURATION_DOMAINS];
  }

  getChangeLog(): ConfigurationVersionChange[] {
    return [...this.changeLog];
  }

  recordVersionedChange(params: {
    domainId: ConfigDomainId;
    newVersion: string;
    actorUserId: string;
    actorTier: AdministrativeTier;
    mfaSatisfied: boolean;
    summary: string;
  }): { ok: true; change: ConfigurationVersionChange } | { ok: false; status: number; code: string; message: string } {
    const entry = ENTERPRISE_CONFIGURATION_DOMAINS.find((d) => d.domainId === params.domainId);
    if (!entry) {
      return { ok: false, status: 404, code: 'CONFIG_DOMAIN_NOT_FOUND', message: 'Configuration domain not found.' };
    }
    if (!entry.editableByTiers.includes(params.actorTier)) {
      return {
        ok: false,
        status: 403,
        code: 'CONFIG_INTEGRITY_PROTECTED',
        message: `Configuration domain ${params.domainId} is protected and cannot be modified by tier ${params.actorTier}.`,
      };
    }
    if (entry.requiresMfaAal2ToModify && !params.mfaSatisfied) {
      return {
        ok: false,
        status: 403,
        code: 'MFA_AAL2_REQUIRED',
        message: `Modifying security-sensitive configuration ${params.domainId} requires MFA (AAL2).`,
      };
    }

    const change: ConfigurationVersionChange = {
      id: `cfgchg-${Date.now()}`,
      domainId: params.domainId,
      previousVersion: entry.currentConfigVersion,
      newVersion: params.newVersion.trim(),
      changedByUserId: params.actorUserId,
      changedByTier: params.actorTier,
      summary: params.summary.trim(),
      timestamp: new Date().toISOString(),
    };
    this.changeLog.unshift(change);
    return { ok: true, change };
  }
}

export const enterpriseConfigRegistry = new EnterpriseConfigRegistryService();
