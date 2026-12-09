// ==============================================================================
// GRIMSKY READINESS — Multi-Scope GRAM Assessment Architecture Service
// Founder & Lead Architect: Caroline Ikiriinya
//
// Extends the proven 6-dimensional Grimsky Readiness Assessment Methodology
// (GRAM) to support:
// - Multiple concurrent assessments per organization
// - Enterprise-wide, subsidiary-level, department-level, framework-specific,
//   and jurisdiction-specific scopes
// - Distinct assessment periods & locked framework versions per scope
// - Scope-specific controls, evidence, and mandatory readiness gates
// - Shared-control deduplication (prevents double counting across overlapping
//   regulatory obligations)
// - Historical assessment comparisons & explicit aggregation guard (blocks
//   incompatible scope/methodology aggregation without an explicit method)
// - Clear separation between Assessment Scope, Regulatory Applicability, and
//   Commercial Module Entitlements
// ==============================================================================

import { GramDimensionId } from '../types/gram';
import { globalKnowledgeRegistry } from './globalKnowledgeRegistry';

export type AssessmentScopeKind =
  | 'ENTERPRISE_WIDE'
  | 'SUBSIDIARY'
  | 'DEPARTMENT'
  | 'FRAMEWORK_SPECIFIC'
  | 'JURISDICTION_SPECIFIC';

export type AggregationMethod =
  | 'NONE'
  | 'WEIGHTED_CONTROL_DEDUPLICATED'
  | 'MINIMUM_READINESS_CONSERVATIVE'
  | 'EXPLICIT_SUBSIDIARY_ROLLUP';

export interface ScopedControlBinding {
  controlId: string;
  commonControlCode: string;
  title: string;
  mappedObligationIds: string[];
  mappedFrameworkCodes: string[];
  criticalityWeight: number; // 1..4
  scoreOutOf4: number; // 0..4
  evidenceIds: string[];
}

export interface ScopedReadinessGateBinding {
  gateCode: string;
  title: string;
  status: 'PASSED' | 'FAILED' | 'PENDING_VERIFICATION';
  nonCompensatoryCapPercent: number;
}

export interface ScopedAssessmentInstance {
  id: string;
  organizationId: string;
  tenantId: string;
  title: string;
  scopeKind: AssessmentScopeKind;
  organizationalUnitIds: string[];
  jurisdictionIds: string[];
  applicableFrameworkVersions: Record<string, string>;
  methodologyVersion: string;
  assessmentPeriodStart: string;
  assessmentPeriodEnd: string;
  status: 'DRAFT_SCOPING' | 'ACTIVE' | 'SUBMITTED_FOR_VALIDATION' | 'ADVISOR_VALIDATED' | 'APPROVED_LOCKED';
  concurrentGroupKey?: string | null;
  scopedControls: ScopedControlBinding[];
  scopedEvidenceIds: string[];
  scopedReadinessGates: ScopedReadinessGateBinding[];
  dimensionScores: Record<GramDimensionId, number>;
  calculatedReadinessIndex: number;
  /** Explicitly distinct from commercial module entitlements */
  distinctFromCommercialEntitlements: true;
  createdAt: string;
  lockedSnapshotId?: string | null;
}

export interface DeduplicationResult {
  rawObligationMappingCount: number;
  uniqueControlCount: number;
  duplicateMappingsEliminated: number;
  deduplicatedWeightedScorePercent: number;
  sharedControlCodes: string[];
}

export interface HistoricalComparisonResult {
  baselineAssessmentId: string;
  comparisonAssessmentId: string;
  comparable: boolean;
  incompatibilityReasons: string[];
  readinessDelta: number | null;
  methodologyVersionMatch: boolean;
  scopeKindMatch: boolean;
}

export interface ScopedAggregationResult {
  ok: true;
  aggregationMethod: AggregationMethod;
  methodologyVersion: string;
  includedAssessmentIds: string[];
  deduplicatedControlCount: number;
  aggregatedReadinessIndex: number;
  anyFailedMandatoryGate: boolean;
}

const INITIAL_SCOPED_ASSESSMENTS: ScopedAssessmentInstance[] = [
  {
    id: 'asmt-acme-ent-2026-q1',
    organizationId: 'org-acme-001',
    tenantId: 'ten-acme-001',
    title: 'Acme FY2026 Q1 Enterprise SOC 2 & ISO 27001 Readiness',
    scopeKind: 'ENTERPRISE_WIDE',
    organizationalUnitIds: ['ou-acme-eng', 'ou-acme-secops', 'ou-acme-people'],
    jurisdictionIds: ['jur-us-fed', 'jur-eu-eea'],
    applicableFrameworkVersions: { SOC2: '2017-PoF-2022', ISO27001: '2022.1' },
    methodologyVersion: 'GRAM v2.1.0',
    assessmentPeriodStart: '2026-01-01',
    assessmentPeriodEnd: '2026-03-31',
    status: 'ACTIVE',
    concurrentGroupKey: 'acme-fy2026',
    scopedControls: [
      {
        controlId: 'ctrl-iam-1',
        commonControlCode: 'GCC-IAM-01',
        title: 'Strong Authentication & Privileged MFA Enforcement',
        mappedObligationIds: ['gobl-soc2-cc61', 'gobl-iso-a85', 'gobl-gdpr-art32'],
        mappedFrameworkCodes: ['SOC2', 'ISO27001', 'GDPR'],
        criticalityWeight: 4,
        scoreOutOf4: 4,
        evidenceIds: ['ev-1'],
      },
      {
        controlId: 'ctrl-enc-1',
        commonControlCode: 'GCC-ENC-01',
        title: 'Encryption of Sensitive Data at Rest & In Transit',
        mappedObligationIds: ['gobl-soc2-cc67', 'gobl-iso-a824'],
        mappedFrameworkCodes: ['SOC2', 'ISO27001'],
        criticalityWeight: 4,
        scoreOutOf4: 3,
        evidenceIds: ['ev-2'],
      },
      {
        controlId: 'ctrl-chg-1',
        commonControlCode: 'GCC-CHG-01',
        title: 'Peer-Reviewed Production Change Management',
        mappedObligationIds: ['gobl-soc2-cc81', 'gobl-iso-a832'],
        mappedFrameworkCodes: ['SOC2', 'ISO27001'],
        criticalityWeight: 3,
        scoreOutOf4: 3,
        evidenceIds: ['ev-3'],
      },
    ],
    scopedEvidenceIds: ['ev-1', 'ev-2', 'ev-3'],
    scopedReadinessGates: [
      { gateCode: 'RG-01', title: 'Critical Control Evidence Verified', status: 'PASSED', nonCompensatoryCapPercent: 60 },
      { gateCode: 'RG-02', title: 'Mandatory Regulatory Obligations Covered', status: 'PASSED', nonCompensatoryCapPercent: 65 },
    ],
    dimensionScores: {
      CONTROL_IMPLEMENTATION: 84,
      EVIDENCE_ASSURANCE: 81,
      OPERATIONAL_EFFECTIVENESS: 79,
      RISK_MANAGEMENT: 82,
      INSTITUTIONAL_MATURITY: 78,
      REGULATORY_COVERAGE: 86,
    },
    calculatedReadinessIndex: 82.1,
    distinctFromCommercialEntitlements: true,
    createdAt: '2026-01-05T09:00:00Z',
    lockedSnapshotId: null,
  },
  {
    id: 'asmt-acme-ke-kdpa-2026',
    organizationId: 'org-acme-001',
    tenantId: 'ten-acme-001',
    title: 'Acme East Africa Subsidiary — KDPA Privacy Assessment (Concurrent)',
    scopeKind: 'JURISDICTION_SPECIFIC',
    organizationalUnitIds: ['ou-acme-ea-sub'],
    jurisdictionIds: ['jur-ke'],
    applicableFrameworkVersions: { KDPA: '2019-Reg2021' },
    methodologyVersion: 'GRAM v2.1.0',
    assessmentPeriodStart: '2026-01-01',
    assessmentPeriodEnd: '2026-06-30',
    status: 'ACTIVE',
    concurrentGroupKey: 'acme-fy2026',
    scopedControls: [
      {
        controlId: 'ctrl-iam-1',
        commonControlCode: 'GCC-IAM-01',
        title: 'Strong Authentication & Privileged MFA Enforcement',
        mappedObligationIds: ['gobl-kdpa-s41'],
        mappedFrameworkCodes: ['KDPA'],
        criticalityWeight: 4,
        scoreOutOf4: 4,
        evidenceIds: ['ev-1'],
      },
      {
        controlId: 'ctrl-priv-ke-1',
        commonControlCode: 'GCC-PRV-01',
        title: 'ODPC Registration & Data Subject Request Fulfillment',
        mappedObligationIds: ['gobl-kdpa-s18', 'gobl-kdpa-s26'],
        mappedFrameworkCodes: ['KDPA'],
        criticalityWeight: 4,
        scoreOutOf4: 3,
        evidenceIds: ['ev-ke-odpc-01'],
      },
    ],
    scopedEvidenceIds: ['ev-1', 'ev-ke-odpc-01'],
    scopedReadinessGates: [
      { gateCode: 'RG-KDPA-01', title: 'ODPC Controller Registration Current', status: 'PASSED', nonCompensatoryCapPercent: 55 },
    ],
    dimensionScores: {
      CONTROL_IMPLEMENTATION: 78,
      EVIDENCE_ASSURANCE: 75,
      OPERATIONAL_EFFECTIVENESS: 74,
      RISK_MANAGEMENT: 76,
      INSTITUTIONAL_MATURITY: 72,
      REGULATORY_COVERAGE: 80,
    },
    calculatedReadinessIndex: 76.2,
    distinctFromCommercialEntitlements: true,
    createdAt: '2026-01-12T10:30:00Z',
    lockedSnapshotId: null,
  },
  {
    id: 'asmt-acme-ent-2025-q4',
    organizationId: 'org-acme-001',
    tenantId: 'ten-acme-001',
    title: 'Acme FY2025 Q4 Enterprise Baseline (Historical Locked)',
    scopeKind: 'ENTERPRISE_WIDE',
    organizationalUnitIds: ['ou-acme-eng', 'ou-acme-secops'],
    jurisdictionIds: ['jur-us-fed'],
    applicableFrameworkVersions: { SOC2: '2017-PoF-2022' },
    methodologyVersion: 'GRAM v2.0.0',
    assessmentPeriodStart: '2025-10-01',
    assessmentPeriodEnd: '2025-12-31',
    status: 'APPROVED_LOCKED',
    concurrentGroupKey: 'acme-fy2025',
    scopedControls: [
      {
        controlId: 'ctrl-iam-1',
        commonControlCode: 'GCC-IAM-01',
        title: 'Strong Authentication & Privileged MFA Enforcement',
        mappedObligationIds: ['gobl-soc2-cc61'],
        mappedFrameworkCodes: ['SOC2'],
        criticalityWeight: 4,
        scoreOutOf4: 3,
        evidenceIds: ['ev-1'],
      },
    ],
    scopedEvidenceIds: ['ev-1'],
    scopedReadinessGates: [
      { gateCode: 'RG-01', title: 'Critical Control Evidence Verified', status: 'PASSED', nonCompensatoryCapPercent: 60 },
    ],
    dimensionScores: {
      CONTROL_IMPLEMENTATION: 74,
      EVIDENCE_ASSURANCE: 71,
      OPERATIONAL_EFFECTIVENESS: 70,
      RISK_MANAGEMENT: 73,
      INSTITUTIONAL_MATURITY: 69,
      REGULATORY_COVERAGE: 76,
    },
    calculatedReadinessIndex: 72.4,
    distinctFromCommercialEntitlements: true,
    createdAt: '2025-10-02T08:00:00Z',
    lockedSnapshotId: 'snap-acme-2025-q4',
  },
];

class AssessmentScopeService {
  private readonly assessments: ScopedAssessmentInstance[] = [...INITIAL_SCOPED_ASSESSMENTS];

  listAssessmentsForOrg(organizationId: string): ScopedAssessmentInstance[] {
    return this.assessments.filter((a) => a.organizationId === organizationId);
  }

  createScopedAssessment(input: {
    organizationId: string;
    tenantId: string;
    title: string;
    scopeKind: AssessmentScopeKind;
    organizationalUnitIds: string[];
    jurisdictionIds: string[];
    applicableFrameworkVersions: Record<string, string>;
    assessmentPeriodStart: string;
    assessmentPeriodEnd: string;
    scopedControls: ScopedControlBinding[];
    scopedEvidenceIds: string[];
  }): ScopedAssessmentInstance {
    const activeMeth = globalKnowledgeRegistry.getActiveMethodology();
    const dedup = this.deduplicateSharedControlsForScope(input.scopedControls);
    const created: ScopedAssessmentInstance = {
      id: `asmt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      organizationId: input.organizationId,
      tenantId: input.tenantId,
      title: input.title.trim(),
      scopeKind: input.scopeKind,
      organizationalUnitIds: input.organizationalUnitIds,
      jurisdictionIds: input.jurisdictionIds,
      applicableFrameworkVersions: { ...input.applicableFrameworkVersions },
      methodologyVersion: `${activeMeth.code} v${activeMeth.semanticVersion}`,
      assessmentPeriodStart: input.assessmentPeriodStart,
      assessmentPeriodEnd: input.assessmentPeriodEnd,
      status: 'ACTIVE',
      concurrentGroupKey: `${input.organizationId}-${input.assessmentPeriodStart.slice(0, 4)}`,
      scopedControls: input.scopedControls,
      scopedEvidenceIds: input.scopedEvidenceIds,
      scopedReadinessGates: [
        {
          gateCode: 'RG-01',
          title: 'Critical Control Evidence Verified',
          status: input.scopedEvidenceIds.length > 0 ? 'PASSED' : 'PENDING_VERIFICATION',
          nonCompensatoryCapPercent: 60,
        },
      ],
      dimensionScores: {
        CONTROL_IMPLEMENTATION: dedup.deduplicatedWeightedScorePercent,
        EVIDENCE_ASSURANCE: dedup.deduplicatedWeightedScorePercent,
        OPERATIONAL_EFFECTIVENESS: dedup.deduplicatedWeightedScorePercent,
        RISK_MANAGEMENT: dedup.deduplicatedWeightedScorePercent,
        INSTITUTIONAL_MATURITY: dedup.deduplicatedWeightedScorePercent,
        REGULATORY_COVERAGE: dedup.deduplicatedWeightedScorePercent,
      },
      calculatedReadinessIndex: dedup.deduplicatedWeightedScorePercent,
      distinctFromCommercialEntitlements: true,
      createdAt: new Date().toISOString(),
      lockedSnapshotId: null,
    };
    this.assessments.unshift(created);
    return created;
  }

  /**
   * DOUBLE-COUNTING PREVENTION:
   * A shared control mapped to multiple obligations/frameworks (e.g., MFA mapped
   * to SOC 2 CC6.1, ISO 27001 A.8.5, and GDPR Art. 32) is counted strictly ONCE
   * by its canonical controlId / commonControlCode when calculating enterprise
   * or multi-framework scope readiness.
   */
  deduplicateSharedControlsForScope(controls: ScopedControlBinding[]): DeduplicationResult {
    const rawObligationMappingCount = controls.reduce(
      (sum, c) => sum + Math.max(1, c.mappedObligationIds.length),
      0
    );
    const uniqueByControl = new Map<string, ScopedControlBinding>();
    const sharedCodes = new Set<string>();

    for (const ctrl of controls) {
      const key = ctrl.controlId || ctrl.commonControlCode;
      if (uniqueByControl.has(key)) {
        sharedCodes.add(ctrl.commonControlCode);
        continue;
      }
      if (ctrl.mappedFrameworkCodes.length > 1 || ctrl.mappedObligationIds.length > 1) {
        sharedCodes.add(ctrl.commonControlCode);
      }
      uniqueByControl.set(key, ctrl);
    }

    const uniqueList = Array.from(uniqueByControl.values());
    const totalWeight = uniqueList.reduce((acc, c) => acc + Math.max(1, c.criticalityWeight), 0);
    const weightedPoints = uniqueList.reduce(
      (acc, c) => acc + (Math.min(4, Math.max(0, c.scoreOutOf4)) / 4) * Math.max(1, c.criticalityWeight),
      0
    );
    const deduplicatedWeightedScorePercent =
      totalWeight > 0 ? Math.round((weightedPoints / totalWeight) * 1000) / 10 : 0;

    return {
      rawObligationMappingCount,
      uniqueControlCount: uniqueList.length,
      duplicateMappingsEliminated: Math.max(0, rawObligationMappingCount - uniqueList.length),
      deduplicatedWeightedScorePercent,
      sharedControlCodes: Array.from(sharedCodes),
    };
  }

  compareHistoricalAssessments(
    baselineId: string,
    comparisonId: string
  ): HistoricalComparisonResult | null {
    const baseline = this.assessments.find((a) => a.id === baselineId);
    const comparison = this.assessments.find((a) => a.id === comparisonId);
    if (!baseline || !comparison) return null;

    const incompatibilityReasons: string[] = [];
    if (baseline.organizationId !== comparison.organizationId) {
      incompatibilityReasons.push('Cannot compare assessments belonging to different client organizations.');
    }
    const methodologyVersionMatch = baseline.methodologyVersion === comparison.methodologyVersion;
    if (!methodologyVersionMatch) {
      incompatibilityReasons.push(
        `Methodology version mismatch (${baseline.methodologyVersion} vs ${comparison.methodologyVersion}); direct numeric delta requires version normalization.`
      );
    }
    const scopeKindMatch = baseline.scopeKind === comparison.scopeKind;
    if (!scopeKindMatch) {
      incompatibilityReasons.push(
        `Scope mismatch (${baseline.scopeKind} vs ${comparison.scopeKind}); cannot directly subtract scores across different organizational boundaries.`
      );
    }

    const comparable = incompatibilityReasons.length === 0;
    return {
      baselineAssessmentId: baseline.id,
      comparisonAssessmentId: comparison.id,
      comparable,
      incompatibilityReasons,
      readinessDelta: comparable
        ? Math.round((comparison.calculatedReadinessIndex - baseline.calculatedReadinessIndex) * 10) / 10
        : null,
      methodologyVersionMatch,
      scopeKindMatch,
    };
  }

  /**
   * EXPLICIT CROSS-SCOPE AGGREGATION GUARD:
   * Blocks aggregating assessments across different organizations, different
   * methodology versions, or without an explicitly defined aggregationMethod.
   */
  aggregateAssessmentsSafely(params: {
    organizationId: string;
    assessmentIds: string[];
    aggregationMethod: AggregationMethod;
  }): ScopedAggregationResult | { ok: false; status: number; code: string; message: string } {
    if (params.aggregationMethod === 'NONE') {
      return {
        ok: false,
        status: 400,
        code: 'EXPLICIT_AGGREGATION_METHOD_REQUIRED',
        message: 'Aggregating multiple scoped assessments requires an explicitly defined aggregation method.',
      };
    }

    const selected = this.assessments.filter(
      (a) => a.organizationId === params.organizationId && params.assessmentIds.includes(a.id)
    );
    if (selected.length < 2) {
      return {
        ok: false,
        status: 400,
        code: 'INSUFFICIENT_ASSESSMENTS_FOR_AGGREGATION',
        message: 'At least two authorized assessments within the same organization are required.',
      };
    }

    const methodologyVersions = new Set(selected.map((a) => a.methodologyVersion));
    if (methodologyVersions.size > 1) {
      return {
        ok: false,
        status: 409,
        code: 'INCOMPATIBLE_METHODOLOGY_VERSIONS',
        message: `Cannot aggregate assessments evaluated under different methodology versions: [${Array.from(methodologyVersions).join(', ')}].`,
      };
    }

    const combinedControls = selected.flatMap((a) => a.scopedControls);
    const dedup = this.deduplicateSharedControlsForScope(combinedControls);
    const anyFailedMandatoryGate = selected.some((a) =>
      a.scopedReadinessGates.some((g) => g.status === 'FAILED')
    );

    let aggregatedReadinessIndex = dedup.deduplicatedWeightedScorePercent;
    if (params.aggregationMethod === 'MINIMUM_READINESS_CONSERVATIVE') {
      aggregatedReadinessIndex = Math.min(...selected.map((a) => a.calculatedReadinessIndex));
    } else if (params.aggregationMethod === 'EXPLICIT_SUBSIDIARY_ROLLUP') {
      aggregatedReadinessIndex =
        Math.round(
          (selected.reduce((s, a) => s + a.calculatedReadinessIndex, 0) / selected.length) * 10
        ) / 10;
    }

    return {
      ok: true,
      aggregationMethod: params.aggregationMethod,
      methodologyVersion: selected[0].methodologyVersion,
      includedAssessmentIds: selected.map((a) => a.id),
      deduplicatedControlCount: dedup.uniqueControlCount,
      aggregatedReadinessIndex,
      anyFailedMandatoryGate,
    };
  }
}

export const assessmentScopeService = new AssessmentScopeService();
