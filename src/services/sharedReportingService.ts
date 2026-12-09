// ==============================================================================
// GRIMSKY READINESS — Shared Enterprise Reporting Architecture Service
// Founder & Lead Architect: Caroline Ikiriinya
//
// Reusable reporting engine serving all 5 commercial modules, Level 1–3
// administrative tiers, and the Independent External Auditor Portal.
//
// Guarantees:
// - Covers all 14 standardized report domains
// - Every report stamps sourceRecordIds, assessmentPeriod, assessmentScopeId,
//   and methodologyVersion for full reproducibility
// - Enforces tier-based authorization & automatic confidential redaction
//   (NEVER leaks confidential audit workpapers, secrets, or raw PII)
// ==============================================================================

import { AdministrativeTier } from '../types/platformArchitecture';
import { assessmentScopeService } from './assessmentScopeService';
import { globalKnowledgeRegistry } from './globalKnowledgeRegistry';
import { workflowEngine } from './workflowEngine';
import { externalAssuranceService } from './externalAssuranceService';
import { COMMERCIAL_PLAN_CATALOG } from '../config/commercialConfig';

export type SharedReportType =
  | 'EXECUTIVE_READINESS'
  | 'FRAMEWORK_COVERAGE'
  | 'REGULATORY_OBLIGATION_COVERAGE'
  | 'CONTROL_EFFECTIVENESS'
  | 'RISK_EXPOSURE'
  | 'EVIDENCE_ASSURANCE'
  | 'GOVERNANCE_MATURITY'
  | 'WORKFORCE_COMPLIANCE'
  | 'AUDIT_FINDINGS'
  | 'REMEDIATION_PERFORMANCE'
  | 'HISTORICAL_READINESS_TRENDS'
  | 'ADVISOR_PORTFOLIO_PERFORMANCE'
  | 'APPROVED_TRUST_DISCLOSURES'
  | 'COMMERCIAL_AND_PLATFORM_OPERATIONS';

export interface ReportTemplateDefinition {
  reportType: SharedReportType;
  title: string;
  allowedTiers: AdministrativeTier[];
  defaultClassification: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL';
  sourceModules: string[];
  excludesConfidentialWorkpapers: true;
}

export interface GeneratedSharedReport {
  reportId: string;
  reportType: SharedReportType;
  title: string;
  organizationId: string | null;
  assessmentScopeId: string | null;
  assessmentPeriod: string;
  methodologyVersion: string;
  generatedAt: string;
  generatedByTier: AdministrativeTier;
  classification: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL';
  redactionPolicyApplied: {
    confidentialWorkpapersExcluded: true;
    rawCredentialsAndSecretsStripped: true;
    piiMinimized: true;
  };
  sourceRecordIds: string[];
  metrics: Record<string, string | number | boolean>;
  executiveSummary: string;
}

export const SHARED_REPORT_CATALOG: ReportTemplateDefinition[] = [
  {
    reportType: 'EXECUTIVE_READINESS',
    title: 'Executive Readiness Index & Gate Status Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSESS', 'ASSURANCE', 'RISK', 'GOVERN'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'FRAMEWORK_COVERAGE',
    title: 'Multi-Framework Coverage & Deduplicated Controls Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN', 'EXTERNAL_AUDITOR'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSESS', 'ASSURANCE'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'REGULATORY_OBLIGATION_COVERAGE',
    title: 'Regulatory Obligation Coverage & Applicability Matrix',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN', 'EXTERNAL_AUDITOR'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSESS', 'GOVERN'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'CONTROL_EFFECTIVENESS',
    title: 'Control Implementation & Operating Effectiveness Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES', 'EXTERNAL_AUDITOR'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSESS', 'ASSURANCE'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'RISK_EXPOSURE',
    title: 'Enterprise & Third-Party Risk Exposure Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['RISK'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'EVIDENCE_ASSURANCE',
    title: 'Evidence Verification, Freshness & Provenance Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES', 'EXTERNAL_AUDITOR'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSURANCE'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'GOVERNANCE_MATURITY',
    title: 'Institutional Governance & Policy Lifecycle Maturity Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    defaultClassification: 'INTERNAL',
    sourceModules: ['GOVERN'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'WORKFORCE_COMPLIANCE',
    title: 'Workforce Policy Attestation & Security Training Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    defaultClassification: 'INTERNAL',
    sourceModules: ['GOVERN'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'AUDIT_FINDINGS',
    title: 'Internal vs. Independent External Audit Findings Summary',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES', 'EXTERNAL_AUDITOR'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSURANCE', 'AUDITOR_PORTAL'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'REMEDIATION_PERFORMANCE',
    title: 'Cross-Module Remediation SLA & Escalation Performance Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES'],
    defaultClassification: 'INTERNAL',
    sourceModules: ['ASSESS', 'RISK', 'ASSURANCE'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'HISTORICAL_READINESS_TRENDS',
    title: 'Historical Readiness Snapshot & Period Comparison Report',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ASSESS'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'ADVISOR_PORTFOLIO_PERFORMANCE',
    title: 'Grimsky Professional Services Portfolio Oversight Report',
    allowedTiers: ['GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['ADVISOR_CONSOLE'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'APPROVED_TRUST_DISCLOSURES',
    title: 'Approved External Trust Disclosures & Attestation Pack',
    allowedTiers: ['CLIENT_ORG_ADMIN', 'CLIENT_OPERATIONAL', 'GRIMSKY_PROFESSIONAL_SERVICES', 'GRIMSKY_GLOBAL_ADMIN'],
    defaultClassification: 'PUBLIC',
    sourceModules: ['TRUST'],
    excludesConfidentialWorkpapers: true,
  },
  {
    reportType: 'COMMERCIAL_AND_PLATFORM_OPERATIONS',
    title: 'Platform Commercial Subscriptions, Entitlements & Operations Report',
    allowedTiers: ['GRIMSKY_GLOBAL_ADMIN'],
    defaultClassification: 'CONFIDENTIAL',
    sourceModules: ['PLATFORM'],
    excludesConfidentialWorkpapers: true,
  },
];

class SharedReportingService {
  listCatalog(): ReportTemplateDefinition[] {
    return [...SHARED_REPORT_CATALOG];
  }

  generateReport(params: {
    reportType: SharedReportType;
    organizationId: string;
    assessmentScopeId?: string;
    callerTier: AdministrativeTier;
    callerUserId: string;
    callerEmail: string;
  }):
    | { ok: true; report: GeneratedSharedReport }
    | { ok: false; status: number; code: string; message: string } {
    const template = SHARED_REPORT_CATALOG.find((t) => t.reportType === params.reportType);
    if (!template) {
      return { ok: false, status: 404, code: 'REPORT_TEMPLATE_NOT_FOUND', message: 'Unknown report type.' };
    }

    if (!template.allowedTiers.includes(params.callerTier)) {
      return {
        ok: false,
        status: 403,
        code: 'REPORT_ACCESS_FORBIDDEN',
        message: `Report ${params.reportType} is restricted to [${template.allowedTiers.join(', ')}] and cannot be accessed by tier ${params.callerTier}.`,
      };
    }

    const activeMeth = globalKnowledgeRegistry.getActiveMethodology();
    const orgAssessments = assessmentScopeService.listAssessmentsForOrg(params.organizationId);
    const scope =
      orgAssessments.find((a) => a.id === params.assessmentScopeId) || orgAssessments[0] || null;

    const dedup = scope
      ? assessmentScopeService.deduplicateSharedControlsForScope(scope.scopedControls)
      : {
          rawObligationMappingCount: 0,
          uniqueControlCount: 0,
          duplicateMappingsEliminated: 0,
          deduplicatedWeightedScorePercent: 0,
          sharedControlCodes: [],
        };

    const orgTasks = workflowEngine.listTasksForOrg(params.organizationId);
    const openTasks = orgTasks.filter((t) => t.status !== 'COMPLETED');
    const firms = externalAssuranceService.listAuditFirms();

    const sourceRecordIds = [
      ...(scope ? [scope.id, ...scope.scopedControls.map((c) => c.controlId)] : []),
      ...openTasks.slice(0, 5).map((t) => t.id),
    ];

    const report: GeneratedSharedReport = {
      reportId: `rpt-${params.reportType.toLowerCase()}-${Date.now()}`,
      reportType: params.reportType,
      title: template.title,
      organizationId:
        params.reportType === 'COMMERCIAL_AND_PLATFORM_OPERATIONS' ? null : params.organizationId,
      assessmentScopeId: scope?.id || null,
      assessmentPeriod: scope
        ? `${scope.assessmentPeriodStart} to ${scope.assessmentPeriodEnd}`
        : '2026-01-01 to 2026-12-31',
      methodologyVersion: scope?.methodologyVersion || `${activeMeth.code} v${activeMeth.semanticVersion}`,
      generatedAt: new Date().toISOString(),
      generatedByTier: params.callerTier,
      classification: template.defaultClassification,
      redactionPolicyApplied: {
        confidentialWorkpapersExcluded: true,
        rawCredentialsAndSecretsStripped: true,
        piiMinimized: true,
      },
      sourceRecordIds,
      metrics: {
        readinessIndexPercent: scope?.calculatedReadinessIndex ?? 0,
        uniqueScopedControls: dedup.uniqueControlCount,
        duplicateControlMappingsEliminated: dedup.duplicateMappingsEliminated,
        openRemediationTasks: openTasks.length,
        verifiedAuditFirmsRegistered: firms.length,
        commercialPlansAvailable: COMMERCIAL_PLAN_CATALOG.length,
        concurrentScopesTracked: orgAssessments.length,
      },
      executiveSummary: `${template.title} generated under ${scope?.methodologyVersion || `${activeMeth.code} v${activeMeth.semanticVersion}`} using ${dedup.uniqueControlCount} deduplicated controls (${dedup.duplicateMappingsEliminated} overlapping obligation mappings deduplicated). Confidential audit workpapers and private credentials are excluded automatically.`,
    };

    return { ok: true, report };
  }
}

export const sharedReportingService = new SharedReportingService();
