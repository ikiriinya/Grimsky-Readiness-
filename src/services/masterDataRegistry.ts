// ==============================================================================
// GRIMSKY READINESS — Authoritative Master Data Management (MDM) Registry
// Founder & Lead Architect: Caroline Ikiriinya
//
// Consolidates all 18 authoritative master data domains with stable identifiers,
// shared repository contracts, and strict Global vs. Tenant-Implementation
// separation across the five commercial modules (Assess, Risk, Govern,
// Assurance, Trust) and the Independent External Auditor Portal.
// ==============================================================================

import {
  JURISDICTIONS_REGISTRY,
  REGULATORY_AUTHORITIES_REGISTRY,
  INDUSTRY_CLASSIFICATIONS,
} from '../config/internationalConfig';
import { ROLE_PERMISSION_MATRIX } from '../config/rbacPolicy';
import { COMMERCIAL_PLAN_CATALOG } from '../config/commercialConfig';
import { globalKnowledgeRegistry } from './globalKnowledgeRegistry';
import { GRAM_DIMENSION_DEFINITIONS } from '../engine/gramScoringEngine';
import { ORGANIZATIONS } from '../data/complianceData';
import { ProductModuleId } from '../types/gre';

export type MasterDataDomainScope = 'GLOBAL_MASTER' | 'TENANT_IMPLEMENTATION';

export type MasterDataDomainId =
  | 'ORGANIZATIONS'
  | 'TENANTS'
  | 'CLIENTS'
  | 'ORGANIZATIONAL_UNITS'
  | 'USERS'
  | 'ROLES'
  | 'PERMISSIONS'
  | 'JURISDICTIONS'
  | 'REGULATORY_AUTHORITIES'
  | 'INDUSTRIES'
  | 'FRAMEWORKS'
  | 'OBLIGATIONS'
  | 'CONTROLS'
  | 'RISK_CLASSIFICATIONS'
  | 'DOCUMENT_CLASSIFICATIONS'
  | 'ASSESSMENT_INDICATORS'
  | 'METHODOLOGY_VERSIONS'
  | 'PRODUCT_MODULES';

export interface MasterDataDomainDescriptor {
  domainId: MasterDataDomainId;
  displayName: string;
  scope: MasterDataDomainScope;
  authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN' | 'CLIENT_ORG_ADMIN';
  stableIdentifierPrefix: string;
  targetDatabaseTable: string;
  sourceMigration: string;
  versioned: boolean;
  consumedByModules: (ProductModuleId | 'AUDITOR_PORTAL' | 'ADVISOR_CONSOLE' | 'PLATFORM')[];
  activeRecordCount: number;
  notes: string;
}

export interface RiskClassificationMasterRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  defaultInherentWeight: number;
  regulatoryImpactCategory: 'STRATEGIC' | 'REGULATORY' | 'SECURITY' | 'PRIVACY' | 'THIRD_PARTY' | 'OPERATIONAL';
}

export interface DocumentClassificationMasterRecord {
  id: string;
  code: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED_CLIENT_DATA' | 'AUDITOR_FIRM_CONFIDENTIAL';
  label: string;
  storageIsolation: 'PRIVATE_TENANT_BUCKET' | 'PRIVATE_AUDITOR_WORKPAPER_BUCKET' | 'APPROVED_TRUST_PUBLIC';
  exportRedactionRequired: boolean;
  minimumRetentionDays: number;
}

export interface ProductModuleMasterRecord {
  id: ProductModuleId;
  code: ProductModuleId;
  name: string;
  commercialCategory: 'CORE_PRODUCT_MODULE';
  primaryCapabilities: string[];
  consumesGlobalMasterDomains: MasterDataDomainId[];
}

export const RISK_CLASSIFICATIONS_MASTER: RiskClassificationMasterRecord[] = [
  {
    id: 'rcls-regulatory-noncompliance',
    code: 'RCLS-REG',
    name: 'Regulatory & Statutory Non-Compliance',
    description: 'Failure to meet binding statutory, data-protection, or sector regulatory obligations.',
    defaultInherentWeight: 5,
    regulatoryImpactCategory: 'REGULATORY',
  },
  {
    id: 'rcls-cyber-access',
    code: 'RCLS-SEC',
    name: 'Cybersecurity & Identity Access Exposure',
    description: 'Unauthorized access, privilege escalation, credential compromise, or control drift.',
    defaultInherentWeight: 5,
    regulatoryImpactCategory: 'SECURITY',
  },
  {
    id: 'rcls-data-privacy',
    code: 'RCLS-PRV',
    name: 'Personal Data & Privacy Breach',
    description: 'Unlawful processing, cross-border transfer violation, or unauthorized personal data disclosure.',
    defaultInherentWeight: 5,
    regulatoryImpactCategory: 'PRIVACY',
  },
  {
    id: 'rcls-third-party-vendor',
    code: 'RCLS-VND',
    name: 'Third-Party & Sub-Processor Concentration',
    description: 'Security, availability, or contractual assurance failure at a critical supplier.',
    defaultInherentWeight: 4,
    regulatoryImpactCategory: 'THIRD_PARTY',
  },
  {
    id: 'rcls-governance-oversight',
    code: 'RCLS-GOV',
    name: 'Governance & Workforce Accountability Gap',
    description: 'Missing executive oversight, unapproved policies, or uncertified workforce training.',
    defaultInherentWeight: 3,
    regulatoryImpactCategory: 'STRATEGIC',
  },
  {
    id: 'rcls-operational-continuity',
    code: 'RCLS-OPS',
    name: 'Operational Resilience & Change Failure',
    description: 'Service disruption, untested backup recovery, or unapproved production changes.',
    defaultInherentWeight: 4,
    regulatoryImpactCategory: 'OPERATIONAL',
  },
];

export const DOCUMENT_CLASSIFICATIONS_MASTER: DocumentClassificationMasterRecord[] = [
  {
    id: 'dcls-public',
    code: 'PUBLIC',
    label: 'Public Approved Disclosure',
    storageIsolation: 'APPROVED_TRUST_PUBLIC',
    exportRedactionRequired: false,
    minimumRetentionDays: 365,
  },
  {
    id: 'dcls-internal',
    code: 'INTERNAL',
    label: 'Internal Organizational Record',
    storageIsolation: 'PRIVATE_TENANT_BUCKET',
    exportRedactionRequired: true,
    minimumRetentionDays: 1095,
  },
  {
    id: 'dcls-confidential',
    code: 'CONFIDENTIAL',
    label: 'Confidential Compliance & Evidence Record',
    storageIsolation: 'PRIVATE_TENANT_BUCKET',
    exportRedactionRequired: true,
    minimumRetentionDays: 2555,
  },
  {
    id: 'dcls-restricted',
    code: 'RESTRICTED_CLIENT_DATA',
    label: 'Restricted Client Data (Legal / PII / Audit)',
    storageIsolation: 'PRIVATE_TENANT_BUCKET',
    exportRedactionRequired: true,
    minimumRetentionDays: 2555,
  },
  {
    id: 'dcls-auditor-workpaper',
    code: 'AUDITOR_FIRM_CONFIDENTIAL',
    label: 'External Audit Firm Confidential Workpaper',
    storageIsolation: 'PRIVATE_AUDITOR_WORKPAPER_BUCKET',
    exportRedactionRequired: true,
    minimumRetentionDays: 2555,
  },
];

export const PRODUCT_MODULES_MASTER: ProductModuleMasterRecord[] = [
  {
    id: 'ASSESS',
    code: 'ASSESS',
    name: 'Grimsky Assess',
    commercialCategory: 'CORE_PRODUCT_MODULE',
    primaryCapabilities: ['Multi-Scope Readiness Assessments', 'Obligation Applicability', 'Gap Analysis', 'Improvement Plans'],
    consumesGlobalMasterDomains: ['FRAMEWORKS', 'OBLIGATIONS', 'CONTROLS', 'ASSESSMENT_INDICATORS', 'METHODOLOGY_VERSIONS'],
  },
  {
    id: 'RISK',
    code: 'RISK',
    name: 'Grimsky Risk',
    commercialCategory: 'CORE_PRODUCT_MODULE',
    primaryCapabilities: ['Enterprise Risk Register', 'Inherent/Residual Heatmaps', 'Third-Party Vendor Risk', 'Treatment Plans'],
    consumesGlobalMasterDomains: ['RISK_CLASSIFICATIONS', 'CONTROLS', 'JURISDICTIONS'],
  },
  {
    id: 'GOVERN',
    code: 'GOVERN',
    name: 'Grimsky Govern',
    commercialCategory: 'CORE_PRODUCT_MODULE',
    primaryCapabilities: ['Governance Structure', 'Policy Lifecycle', 'Workforce Compliance & Training', 'Board Oversight'],
    consumesGlobalMasterDomains: ['DOCUMENT_CLASSIFICATIONS', 'CONTROLS', 'ROLES'],
  },
  {
    id: 'ASSURANCE',
    code: 'ASSURANCE',
    name: 'Grimsky Assurance',
    commercialCategory: 'CORE_PRODUCT_MODULE',
    primaryCapabilities: ['Evidence Repository', 'Independent Verification', 'Control Testing', 'External Audit Coordination'],
    consumesGlobalMasterDomains: ['CONTROLS', 'DOCUMENT_CLASSIFICATIONS', 'FRAMEWORKS'],
  },
  {
    id: 'TRUST',
    code: 'TRUST',
    name: 'Grimsky Trust',
    commercialCategory: 'CORE_PRODUCT_MODULE',
    primaryCapabilities: ['Trust Profile', 'Approved Disclosures', 'Customer Due Diligence', 'Controlled Document Sharing'],
    consumesGlobalMasterDomains: ['DOCUMENT_CLASSIFICATIONS', 'FRAMEWORKS'],
  },
];

export interface SharedRepositoryContract<TEntity> {
  readonly domainId: MasterDataDomainId;
  readonly adapterMode: 'DEVELOPMENT_IN_MEMORY_ADAPTER' | 'SUPABASE_POSTGRES_REPOSITORY';
  listByScope(params: { organizationId?: string | null; includeArchived?: boolean }): TEntity[];
  findById(id: string, organizationId?: string | null): TEntity | null;
}

class MasterDataRegistryService {
  getAllDomainDescriptors(): MasterDataDomainDescriptor[] {
    const knowledge = globalKnowledgeRegistry.getSnapshot();
    const roleKeys = Object.keys(ROLE_PERMISSION_MATRIX);
    const uniquePermissions = new Set<string>();
    Object.values(ROLE_PERMISSION_MATRIX).forEach((perms) => perms.forEach((p) => uniquePermissions.add(p)));

    return [
      {
        domainId: 'CLIENTS',
        displayName: 'Clients (Commercial Legal Counterparties)',
        scope: 'TENANT_IMPLEMENTATION',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'client-',
        targetDatabaseTable: 'public.clients',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ADVISOR_CONSOLE'],
        activeRecordCount: ORGANIZATIONS.length,
        notes: 'Top-level commercial contracting party; binds to tenants and organizations via composite FKs.',
      },
      {
        domainId: 'TENANTS',
        displayName: 'Tenants (Isolation Boundaries)',
        scope: 'TENANT_IMPLEMENTATION',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'ten-',
        targetDatabaseTable: 'public.tenants',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST'],
        activeRecordCount: ORGANIZATIONS.length,
        notes: 'Hard isolation boundary enforced via composite foreign keys and PostgreSQL RLS.',
      },
      {
        domainId: 'ORGANIZATIONS',
        displayName: 'Organizations & Subsidiaries',
        scope: 'TENANT_IMPLEMENTATION',
        authoritativeOwnerTier: 'CLIENT_ORG_ADMIN',
        stableIdentifierPrefix: 'org-',
        targetDatabaseTable: 'public.organizations',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST', 'ADVISOR_CONSOLE', 'AUDITOR_PORTAL'],
        activeRecordCount: ORGANIZATIONS.length,
        notes: 'Commercial billing/quota fields are trigger-protected to Level 1 Global Admin only.',
      },
      {
        domainId: 'ORGANIZATIONAL_UNITS',
        displayName: 'Organizational Units (Departments / Subsidiaries)',
        scope: 'TENANT_IMPLEMENTATION',
        authoritativeOwnerTier: 'CLIENT_ORG_ADMIN',
        stableIdentifierPrefix: 'ou-',
        targetDatabaseTable: 'public.organizational_units',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE'],
        activeRecordCount: 6,
        notes: 'Hierarchical units supporting department-level and subsidiary-level assessment scopes.',
      },
      {
        domainId: 'USERS',
        displayName: 'User Profiles (Supabase Auth Linked)',
        scope: 'TENANT_IMPLEMENTATION',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'usr-',
        targetDatabaseTable: 'public.user_profiles',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST', 'ADVISOR_CONSOLE', 'AUDITOR_PORTAL'],
        activeRecordCount: 7,
        notes: '1:1 link to auth.users(id); supports multi-organization membership without duplicate accounts.',
      },
      {
        domainId: 'ROLES',
        displayName: 'Canonical RBAC Roles',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'role-',
        targetDatabaseTable: 'public.roles',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ADVISOR_CONSOLE', 'AUDITOR_PORTAL'],
        activeRecordCount: roleKeys.length,
        notes: 'Includes PLATFORM_ADMIN, ADVISOR, OWNER, ADMIN, COMPLIANCE_MANAGER, INTERNAL_AUDITOR, EDITOR, VIEWER, AUDITOR.',
      },
      {
        domainId: 'PERMISSIONS',
        displayName: 'Granular Permission Catalog',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'perm-',
        targetDatabaseTable: 'public.permissions',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST', 'AUDITOR_PORTAL'],
        activeRecordCount: uniquePermissions.size,
        notes: 'Evaluated server-side in Express middleware and PostgreSQL grimsky_internal.has_org_permission().',
      },
      {
        domainId: 'JURISDICTIONS',
        displayName: 'Global Regulatory Jurisdictions',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'jur-',
        targetDatabaseTable: 'public.global_jurisdictions',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'RISK', 'GOVERN', 'TRUST'],
        activeRecordCount: JURISDICTIONS_REGISTRY.length,
        notes: 'Never infers applicability by country alone; combined with sector, data types & legal scope.',
      },
      {
        domainId: 'REGULATORY_AUTHORITIES',
        displayName: 'Regulatory & Standard-Setting Authorities',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'auth-',
        targetDatabaseTable: 'public.global_regulatory_authorities',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'GOVERN', 'ASSURANCE'],
        activeRecordCount: REGULATORY_AUTHORITIES_REGISTRY.length,
        notes: 'AICPA, ISO, EDPB, HHS OCR, Kenya ODPC, UK ICO, PCI SSC, NIST.',
      },
      {
        domainId: 'INDUSTRIES',
        displayName: 'Industry & Sector Classifications',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'ind-',
        targetDatabaseTable: 'public.global_industries',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: false,
        consumedByModules: ['ASSESS', 'RISK', 'PLATFORM'],
        activeRecordCount: INDUSTRY_CLASSIFICATIONS.length,
        notes: 'Drives candidate regulatory applicability prompts during scoping.',
      },
      {
        domainId: 'FRAMEWORKS',
        displayName: 'Regulatory & Assurance Frameworks (Versioned)',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'gfw-',
        targetDatabaseTable: 'public.global_frameworks + public.global_framework_versions',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST', 'AUDITOR_PORTAL'],
        activeRecordCount: knowledge.frameworks.length,
        notes: 'Globally versioned; amendments emit review notices and never overwrite locked client assessments.',
      },
      {
        domainId: 'OBLIGATIONS',
        displayName: 'Regulatory Obligations (Versioned Clauses)',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'gobl-',
        targetDatabaseTable: 'public.global_obligations + public.global_obligation_versions',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'GOVERN', 'ASSURANCE', 'AUDITOR_PORTAL'],
        activeRecordCount: knowledge.obligations.length,
        notes: 'Linked M:N to common controls via global_obligation_control_mappings.',
      },
      {
        domainId: 'CONTROLS',
        displayName: 'Global Common Controls vs. Org Controls',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'gcc- / ctrl-',
        targetDatabaseTable: 'public.global_common_controls + public.organization_controls',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql & 003',
        versioned: true,
        consumedByModules: ['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'AUDITOR_PORTAL'],
        activeRecordCount: knowledge.commonControls.length,
        notes: 'Shared common control catalog prevents double counting across overlapping frameworks.',
      },
      {
        domainId: 'RISK_CLASSIFICATIONS',
        displayName: 'Enterprise Risk Classifications',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'rcls-',
        targetDatabaseTable: 'public.global_risk_classifications',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: false,
        consumedByModules: ['RISK', 'ASSESS', 'GOVERN'],
        activeRecordCount: RISK_CLASSIFICATIONS_MASTER.length,
        notes: 'Standardized risk taxonomy shared across Risk Register, Heatmaps & GRAM Dimension 4.',
      },
      {
        domainId: 'DOCUMENT_CLASSIFICATIONS',
        displayName: 'Data & Document Confidentiality Classifications',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'dcls-',
        targetDatabaseTable: 'public.global_document_classifications',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: false,
        consumedByModules: ['GOVERN', 'ASSURANCE', 'TRUST', 'AUDITOR_PORTAL'],
        activeRecordCount: DOCUMENT_CLASSIFICATIONS_MASTER.length,
        notes: 'Enforces private storage bucket routing and export redaction boundaries.',
      },
      {
        domainId: 'ASSESSMENT_INDICATORS',
        displayName: 'GRAM Six-Dimensional Assessment Indicators',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'ind-',
        targetDatabaseTable: 'public.global_assessment_indicators',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'ADVISOR_CONSOLE'],
        activeRecordCount: GRAM_DIMENSION_DEFINITIONS.length * 4,
        notes: 'Weighted 0–4 rubric indicators across all 6 GRAM dimensions (D1–D6).',
      },
      {
        domainId: 'METHODOLOGY_VERSIONS',
        displayName: 'GRAM Assessment Methodology Versions',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'meth-',
        targetDatabaseTable: 'public.global_methodology_versions',
        sourceMigration: '20261209050000_002_global_knowledge_and_master_data.sql',
        versioned: true,
        consumedByModules: ['ASSESS', 'ADVISOR_CONSOLE', 'PLATFORM'],
        activeRecordCount: 1,
        notes: 'Preserves exact dimension weights, rubrics, and non-compensatory readiness gates per version.',
      },
      {
        domainId: 'PRODUCT_MODULES',
        displayName: 'Commercial Product Modules (Strictly 5)',
        scope: 'GLOBAL_MASTER',
        authoritativeOwnerTier: 'GRIMSKY_GLOBAL_ADMIN',
        stableIdentifierPrefix: 'mod-',
        targetDatabaseTable: 'public.module_entitlements (enum public.product_module_id)',
        sourceMigration: '20261209024800_001_organizational_identity.sql',
        versioned: false,
        consumedByModules: ['PLATFORM', 'ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST'],
        activeRecordCount: PRODUCT_MODULES_MASTER.length,
        notes: 'Strictly 5 commercial modules (ASSESS, RISK, GOVERN, ASSURANCE, TRUST); Auditor Portal is NOT a 6th commercial module.',
      },
    ];
  }

  getMasterCatalogSnapshot() {
    const knowledge = globalKnowledgeRegistry.getSnapshot();
    return {
      domains: this.getAllDomainDescriptors(),
      globalMasterCount: this.getAllDomainDescriptors().filter((d) => d.scope === 'GLOBAL_MASTER').length,
      tenantImplementationCount: this.getAllDomainDescriptors().filter((d) => d.scope === 'TENANT_IMPLEMENTATION').length,
      riskClassifications: RISK_CLASSIFICATIONS_MASTER,
      documentClassifications: DOCUMENT_CLASSIFICATIONS_MASTER,
      productModules: PRODUCT_MODULES_MASTER,
      commercialPlans: COMMERCIAL_PLAN_CATALOG,
      jurisdictions: JURISDICTIONS_REGISTRY,
      authorities: REGULATORY_AUTHORITIES_REGISTRY,
      industries: INDUSTRY_CLASSIFICATIONS,
      frameworks: knowledge.frameworks,
      activeMethodology: globalKnowledgeRegistry.getActiveMethodology(),
    };
  }
}

export const masterDataRegistry = new MasterDataRegistryService();
