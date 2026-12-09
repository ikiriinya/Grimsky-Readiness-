// ==============================================================================
// GRIMSKY READINESS — Centralized Global Knowledge Registry & Repository
// Founder & Lead Architect: Caroline Ikiriinya
//
// Single authoritative source for globally managed regulatory knowledge:
// - Regulatory frameworks & framework versions
// - Regulatory obligations & obligation versions
// - Jurisdictions & regulatory authorities (linked via internationalConfig)
// - Common control definitions & obligation-control mappings
// - Assessment methodologies, indicators, scoring rubrics & readiness gates
// - Evidence requirements, testing requirements, risk classifications,
//   policy templates & training templates
//
// Architectural Invariant:
// - Strictly separates Global Knowledge Records from Client Implementation Records.
// - Publishing a new Global Knowledge version initiates organizational review
//   notices and NEVER overwrites completed historical client assessments.
// ==============================================================================

import {
  GlobalCommonControlRecord,
  GlobalFrameworkVersionRecord,
  GlobalKnowledgeChangeReviewNotice,
  GlobalObligationVersionRecord,
} from '../types/platformArchitecture';
import {
  JURISDICTIONS_REGISTRY,
  REGULATORY_AUTHORITIES_REGISTRY,
} from '../config/internationalConfig';

export interface GlobalMethodologyVersionRecord {
  id: string;
  code: string;
  name: string;
  semanticVersion: string;
  versionState: 'DRAFT' | 'ACTIVE' | 'HISTORICAL' | 'SUPERSEDED';
  dimensions: { id: string; label: string; weightPercent: number }[];
  readinessGates: { code: string; title: string; maxScoreCap: number; nonCompensatory: boolean }[];
  scoringRubricScale: { score: number; label: string; description: string }[];
  effectiveFrom: string;
  authoredBy: string;
}

export interface GlobalTemplateRecord {
  id: string;
  templateType: 'POLICY_TEMPLATE' | 'TRAINING_TEMPLATE' | 'RISK_CLASSIFICATION';
  code: string;
  title: string;
  category: string;
  mappedControlCodes: string[];
  semanticVersion: string;
  summary: string;
}

const INITIAL_GLOBAL_FRAMEWORKS: GlobalFrameworkVersionRecord[] = [
  {
    id: 'gfw-soc2-2017-2022',
    code: 'SOC2',
    name: 'AICPA SOC 2 Trust Services Criteria',
    authorityId: 'auth-aicpa',
    jurisdictionIds: ['jur-global-voluntary', 'jur-us-fed'],
    mandatoryByDefault: false,
    obligationCount: 64,
    version: {
      versionNumber: 2,
      semanticVersion: '2017-PoF-2022',
      versionState: 'ACTIVE',
      effectiveFrom: '2022-10-01T00:00:00Z',
      changeSummary: 'Incorporated 2022 revised Points of Focus for Trust Services Criteria.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gfw-iso27001-2022',
    code: 'ISO27001',
    name: 'ISO/IEC 27001:2022 Information Security Management',
    authorityId: 'auth-iso',
    jurisdictionIds: ['jur-global-voluntary'],
    mandatoryByDefault: false,
    obligationCount: 93,
    version: {
      versionNumber: 2,
      semanticVersion: '2022.1',
      versionState: 'ACTIVE',
      effectiveFrom: '2022-10-25T00:00:00Z',
      changeSummary: 'Aligned Annex A to 93 controls across 4 themes plus 2024 climate amendment note.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gfw-gdpr-2016',
    code: 'GDPR',
    name: 'EU General Data Protection Regulation (EU 2016/679)',
    authorityId: 'auth-edpb',
    jurisdictionIds: ['jur-eu-eea'],
    mandatoryByDefault: false,
    obligationCount: 48,
    version: {
      versionNumber: 1,
      semanticVersion: '2016/679-v1.3',
      versionState: 'ACTIVE',
      effectiveFrom: '2018-05-25T00:00:00Z',
      changeSummary: 'Updated EDPB breach notification and processor Art. 28 guidance references.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gfw-hipaa-2013',
    code: 'HIPAA',
    name: 'HIPAA Security & Privacy Rules (45 CFR Parts 160 & 164)',
    authorityId: 'auth-hhs-ocr',
    jurisdictionIds: ['jur-us-fed'],
    mandatoryByDefault: false,
    obligationCount: 42,
    version: {
      versionNumber: 1,
      semanticVersion: '45CFR-2025.1',
      versionState: 'ACTIVE',
      effectiveFrom: '2025-01-01T00:00:00Z',
      changeSummary: 'Baseline Administrative, Physical, and Technical Safeguards catalog.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gfw-kdpa-2019',
    code: 'KDPA',
    name: 'Kenya Data Protection Act (No. 24 of 2019)',
    authorityId: 'auth-odpc-ke',
    jurisdictionIds: ['jur-ke'],
    mandatoryByDefault: false,
    obligationCount: 36,
    version: {
      versionNumber: 1,
      semanticVersion: '2019-Reg2021',
      versionState: 'ACTIVE',
      effectiveFrom: '2021-12-14T00:00:00Z',
      changeSummary: 'Includes ODPC Registration, General Regulations, and 72-hour breach reporting.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
];

const INITIAL_GLOBAL_CONTROLS: GlobalCommonControlRecord[] = [
  {
    id: 'gcc-iam-mfa',
    code: 'GCC-IAM-01',
    title: 'Strong Authentication & Privileged MFA Enforcement',
    domain: 'Identity & Access Management',
    objective: 'Ensure all interactive and privileged access requires verified multifactor authentication.',
    evidenceRequirements: ['IdP MFA policy export', 'Quarterly privileged account access review sign-off'],
    testingRequirements: ['Automated IdP telemetry verification', 'Sampled privileged login AAL2 audit'],
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Canonical common control definition.',
      authoredBy: 'Caroline Ikiriinya',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gcc-enc-01',
    code: 'GCC-ENC-01',
    title: 'Cryptographic Protection of Data at Rest & In Transit',
    domain: 'Data Security & Cryptography',
    objective: 'Protect regulated and confidential data with approved encryption algorithms and key management.',
    evidenceRequirements: ['TLS 1.2+ endpoint configuration report', 'Storage KMS encryption verification'],
    testingRequirements: ['Continuous cloud storage encryption check', 'Annual key rotation review'],
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Canonical common control definition.',
      authoredBy: 'Caroline Ikiriinya',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gcc-tprm-01',
    code: 'GCC-TPRM-01',
    title: 'Third-Party Processor Due Diligence & DPA Governance',
    domain: 'Third-Party & Vendor Risk',
    objective: 'Assess sub-processors prior to onboarding and maintain executed data protection agreements.',
    evidenceRequirements: ['Signed DPA / SCC repository', 'Annual vendor SOC 2 / ISO review record'],
    testingRequirements: ['100% check of Tier-1 sub-processors with active DPA and annual review'],
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Canonical common control definition.',
      authoredBy: 'Caroline Ikiriinya',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
];

const INITIAL_GLOBAL_OBLIGATIONS: GlobalObligationVersionRecord[] = [
  {
    id: 'gobl-soc2-cc61',
    frameworkCode: 'SOC2',
    frameworkVersionId: 'gfw-soc2-2017-2022',
    clauseRef: 'CC6.1',
    title: 'Logical Access Security Controls',
    authorityId: 'auth-aicpa',
    jurisdictionId: 'jur-global-voluntary',
    summary: 'Restrict logical access to information assets through authentication, least privilege, and MFA.',
    mappedCommonControlCodes: ['GCC-IAM-01', 'GCC-ENC-01'],
    requiredEvidenceTemplates: ['IdP MFA Enforcement Export', 'User Access Review Sign-Off'],
    requiredTestingFrequency: 'QUARTERLY',
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Initial global obligation baseline.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gobl-gdpr-art28',
    frameworkCode: 'GDPR',
    frameworkVersionId: 'gfw-gdpr-2016',
    clauseRef: 'Art. 28',
    title: 'Data Processor Contracts & Due Diligence',
    authorityId: 'auth-edpb',
    jurisdictionId: 'jur-eu-eea',
    summary: 'Controllers must only engage processors providing sufficient guarantees via binding DPA contracts.',
    mappedCommonControlCodes: ['GCC-TPRM-01'],
    requiredEvidenceTemplates: ['Executed Data Processing Agreement', 'Sub-Processor Register'],
    requiredTestingFrequency: 'ANNUAL',
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Initial global obligation baseline.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
  {
    id: 'gobl-kdpa-sec43',
    frameworkCode: 'KDPA',
    frameworkVersionId: 'gfw-kdpa-2019',
    clauseRef: 'Section 43',
    title: 'Personal Data Breach Notification to ODPC (72 Hours)',
    authorityId: 'auth-odpc-ke',
    jurisdictionId: 'jur-ke',
    summary: 'Notify the Office of the Data Protection Commissioner within 72 hours of becoming aware of a notifiable breach.',
    mappedCommonControlCodes: ['GCC-IAM-01', 'GCC-ENC-01'],
    requiredEvidenceTemplates: ['Incident Response Plan', 'Annual Breach Tabletop Exercise Log'],
    requiredTestingFrequency: 'ANNUAL',
    version: {
      versionNumber: 1,
      semanticVersion: '1.0.0',
      versionState: 'ACTIVE',
      effectiveFrom: '2026-01-01T00:00:00Z',
      changeSummary: 'Initial global obligation baseline.',
      authoredBy: 'Grimsky Global Knowledge Team',
      approvedBy: 'Caroline Ikiriinya',
    },
  },
];

const INITIAL_GLOBAL_METHODOLOGY: GlobalMethodologyVersionRecord = {
  id: 'gmeth-gram-2-1',
  code: 'GRAM',
  name: 'Grimsky Readiness Assessment Methodology (GRAM)',
  semanticVersion: '2.1.0',
  versionState: 'ACTIVE',
  effectiveFrom: '2026-01-01T00:00:00Z',
  authoredBy: 'Caroline Ikiriinya',
  dimensions: [
    { id: 'CONTROL_IMPLEMENTATION', label: 'Control Implementation', weightPercent: 25 },
    { id: 'EVIDENCE_ASSURANCE', label: 'Evidence Assurance', weightPercent: 20 },
    { id: 'OPERATIONAL_EFFECTIVENESS', label: 'Operational Effectiveness', weightPercent: 20 },
    { id: 'RISK_MANAGEMENT', label: 'Risk Management', weightPercent: 15 },
    { id: 'INSTITUTIONAL_MATURITY', label: 'Institutional Maturity', weightPercent: 10 },
    { id: 'REGULATORY_COVERAGE', label: 'Regulatory Coverage', weightPercent: 10 },
  ],
  readinessGates: [
    { code: 'GATE-CRIT-CTRL', title: 'Zero Unresolved Critical Control Failures', maxScoreCap: 59, nonCompensatory: true },
    { code: 'GATE-EVID-VER', title: 'Mandatory Verified Evidence for In-Scope Controls', maxScoreCap: 69, nonCompensatory: true },
    { code: 'GATE-RISK-GOV', title: 'No Unaccepted Critical Risks Without Mitigation Plan', maxScoreCap: 65, nonCompensatory: true },
  ],
  scoringRubricScale: [
    { score: 0, label: 'Absent', description: 'No formal design, control, or evidence exists.' },
    { score: 1, label: 'Ad Hoc', description: 'Informal practices without documented repeatability.' },
    { score: 2, label: 'Defined', description: 'Documented control design exists; partial evidence.' },
    { score: 3, label: 'Operational', description: 'Implemented with verified evidence across scope.' },
    { score: 4, label: 'Assurance-Ready', description: 'Continuously monitored, tested, and audit-defensible.' },
  ],
};

const INITIAL_GLOBAL_TEMPLATES: GlobalTemplateRecord[] = [
  {
    id: 'gtpl-pol-iam',
    templateType: 'POLICY_TEMPLATE',
    code: 'TPL-POL-IAM-01',
    title: 'Access Control & Multifactor Authentication Policy Template',
    category: 'Information Security',
    mappedControlCodes: ['GCC-IAM-01'],
    semanticVersion: '1.0.0',
    summary: 'Global baseline policy structure customizable per client organization without altering global template.',
  },
  {
    id: 'gtpl-trn-sec',
    templateType: 'TRAINING_TEMPLATE',
    code: 'TPL-TRN-SEC-01',
    title: 'Annual Security & Data Protection Awareness Curriculum',
    category: 'Workforce Compliance',
    mappedControlCodes: ['GCC-IAM-01', 'GCC-TPRM-01'],
    semanticVersion: '1.0.0',
    summary: 'Reusable training syllabus covering phishing, least privilege, and incident escalation.',
  },
  {
    id: 'gtpl-rsk-cls',
    templateType: 'RISK_CLASSIFICATION',
    code: 'TPL-RSK-TAX-01',
    title: 'Enterprise GRC Risk Taxonomy (5x5 Likelihood × Impact)',
    category: 'Risk Classification',
    mappedControlCodes: ['GCC-IAM-01', 'GCC-ENC-01', 'GCC-TPRM-01'],
    semanticVersion: '1.0.0',
    summary: 'Standardized inherent vs residual risk scoring taxonomy shared across Grimsky Risk & Assess.',
  },
];

class GlobalKnowledgeRegistryService {
  private frameworks: GlobalFrameworkVersionRecord[] = [...INITIAL_GLOBAL_FRAMEWORKS];
  private obligations: GlobalObligationVersionRecord[] = [...INITIAL_GLOBAL_OBLIGATIONS];
  private commonControls: GlobalCommonControlRecord[] = [...INITIAL_GLOBAL_CONTROLS];
  private methodologies: GlobalMethodologyVersionRecord[] = [INITIAL_GLOBAL_METHODOLOGY];
  private templates: GlobalTemplateRecord[] = [...INITIAL_GLOBAL_TEMPLATES];
  private changeNotices: GlobalKnowledgeChangeReviewNotice[] = [];

  getSnapshot() {
    return {
      scope: 'GLOBAL_KNOWLEDGE_REGISTRY' as const,
      jurisdictions: JURISDICTIONS_REGISTRY,
      authorities: REGULATORY_AUTHORITIES_REGISTRY,
      frameworks: this.frameworks,
      obligations: this.obligations,
      commonControls: this.commonControls,
      methodologies: this.methodologies,
      templates: this.templates,
      pendingClientReviewNotices: this.changeNotices,
    };
  }

  getActiveMethodology(): GlobalMethodologyVersionRecord {
    return this.methodologies.find((m) => m.versionState === 'ACTIVE') || this.methodologies[0];
  }

  /**
   * Publishes a new version of an existing Global Obligation (Global Admin only).
   * Marks prior version SUPERSEDED and emits a review notice for downstream
   * client organizations rather than mutating historical assessments.
   */
  publishObligationAmendment(input: {
    obligationId: string;
    newSemanticVersion: string;
    changeSummary: string;
    updatedSummary?: string;
    authoredBy: string;
    approvedBy: string;
  }): {
    newVersion: GlobalObligationVersionRecord;
    reviewNotice: GlobalKnowledgeChangeReviewNotice;
  } {
    const existing = this.obligations.find((o) => o.id === input.obligationId);
    if (!existing) {
      throw new Error(`Global obligation ${input.obligationId} not found.`);
    }

    const now = new Date().toISOString();
    existing.version = {
      ...existing.version,
      versionState: 'SUPERSEDED',
      effectiveTo: now,
    };

    const nextVersion: GlobalObligationVersionRecord = {
      ...existing,
      id: `${existing.id}-v${existing.version.versionNumber + 1}`,
      summary: input.updatedSummary || existing.summary,
      version: {
        versionNumber: existing.version.versionNumber + 1,
        semanticVersion: input.newSemanticVersion,
        versionState: 'ACTIVE',
        effectiveFrom: now,
        supersedesVersionId: existing.id,
        changeSummary: input.changeSummary,
        authoredBy: input.authoredBy,
        approvedBy: input.approvedBy,
      },
    };

    this.obligations.unshift(nextVersion);

    const reviewNotice: GlobalKnowledgeChangeReviewNotice = {
      id: `gkn-rev-${Date.now()}`,
      knowledgeRecordType: 'OBLIGATION',
      knowledgeRecordId: nextVersion.id,
      changeSummary: input.changeSummary,
      newSemanticVersion: input.newSemanticVersion,
      requiresClientReview: true,
      overwritesHistoricalAssessments: false,
      createdAt: now,
    };

    this.changeNotices.unshift(reviewNotice);
    return { newVersion: nextVersion, reviewNotice };
  }
}

export const globalKnowledgeRegistry = new GlobalKnowledgeRegistryService();
