// ==============================================================================
// GRIMSKY READINESS ENGINE (GRE) — Shared Reactive Organizational Engine Context
// Founder & Lead Architect: Caroline Ikiriinya
//
// Authoritative single source of truth powering:
// - Central Grimsky Readiness Engine (6 dimensions, non-compensatory gates, GRI)
// - Shared Organizational Data Infrastructure (Controls, Obligations, Risks,
//   Policies, Training, Governance Domains, Vendors, Evidence, Trust Disclosures)
// - Centralized Event Handling & Cross-Module Reassessment Workflows
// - Unified Deduplicated Action Center & Organizational Activity Timeline
//
// Live vs. Demonstration Data Boundary:
// - Seeded scenarios (`buildDemonstrationScenarios`, `greModuleSeedData`) are
//   ISOLATED DEMONSTRATION FIXTURES used strictly when `authMode === 'ISOLATED_DEMO'`.
// - In `LIVE_SUPABASE` mode, demonstration readiness scores are NEVER presented
//   as live organizational assessments; until Migrations 003–005 are applied and
//   loaded via `SupabaseAssessmentAssemblyRepository`, GRE evaluates an honest
//   unassessed record (`Insufficient assessment data`) with empty live collections.
// ==============================================================================

import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { useAuthSession } from './AuthSessionContext';
import {
  GramAssessmentRecord,
  GramDimensionId,
  GramEvaluationResult,
  MethodologyVersionConfig,
  MethodologyChangeLogEntry,
  AssessmentState,
  ControlCriticality,
  CRITICALITY_WEIGHTS,
  ReadinessGateStatus,
  GramEvidenceClassification,
  VerificationAuthority,
  PreparationRecommendation,
  TestingClassification,
  ExpandedRiskEntry,
} from '../types/gram';
import {
  AssessmentObservation,
  PlatformEventRecord,
  PolicyRecord,
  GovernanceCommittee,
  TrainingRequirement,
  GovernanceDomainAssessment,
  GovernanceMaturityLevel,
  VendorRecord,
  RegulatoryObligationRecord,
  TrustDisclosure,
  ExternalCertificationRecord,
  StakeholderInfoRequest,
  UnifiedRemediationAction,
  EvidenceRequestRecord,
  GreEventType,
  ProductModuleId,
} from '../types/gre';
import {
  DEFAULT_METHODOLOGY_CONFIG,
  evaluateGramAssessment,
  validateWeightsSum,
} from '../engine/gramScoringEngine';
import {
  buildDemonstrationScenarios,
  INITIAL_METHODOLOGY_CHANGELOG,
} from '../data/gramSeedData';
import {
  INITIAL_POLICIES,
  INITIAL_COMMITTEES,
  INITIAL_TRAINING_REQUIREMENTS,
  INITIAL_GOVERNANCE_DOMAINS,
  INITIAL_VENDORS,
  INITIAL_OBLIGATIONS,
  INITIAL_TRUST_DISCLOSURES,
  INITIAL_CERTIFICATIONS,
  INITIAL_INFO_REQUESTS,
  INITIAL_OBSERVATIONS,
  INITIAL_EVENTS,
  INITIAL_UNIFIED_ACTIONS,
  INITIAL_EVIDENCE_REQUESTS,
} from '../data/greModuleSeedData';

export type GreDataSourceMode =
  | 'ISOLATED_DEMO_FIXTURE'
  | 'LIVE_DB_PENDING_INITIALIZATION'
  | 'LIVE_SUPABASE';

export function buildEmptyLiveAssessment(
  orgId: string,
  orgName: string,
  orgSlug: string
): GramAssessmentRecord {
  const today = new Date().toISOString().slice(0, 10);
  return {
    assessmentId: `live-pending-${orgId || 'unassigned'}`,
    scenarioKey: 'LIVE_DB_PENDING_INITIALIZATION',
    scenarioLabel: 'Live Assessment Pending Database Initialization',
    scenarioDescription:
      'Live Supabase session active. Demonstration scenarios are disabled in live mode; apply Migrations 003–005 and create a live assessment instance to compute organizational readiness.',
    isDemonstrationData: false,
    organizationId: orgId || 'unassigned',
    organizationName: orgName || 'Live Organization (Pending Database Initialization)',
    organizationSlug: orgSlug || 'live-pending',
    industry: 'Enterprise',
    jurisdictions: [],
    activeFrameworks: [],
    assessmentPeriod: new Date().getFullYear().toString(),
    lastAssessmentDate: today,
    methodologyVersion: DEFAULT_METHODOLOGY_CONFIG.version,
    targetProfile: {
      CONTROL_IMPLEMENTATION: 85,
      EVIDENCE_ASSURANCE: 85,
      OPERATIONAL_EFFECTIVENESS: 85,
      RISK_MANAGEMENT: 80,
      INSTITUTIONAL_MATURITY: 80,
      REGULATORY_COVERAGE: 90,
    },
    indicators: [],
    risks: [],
    readinessGates: [],
    historicalSnapshots: [],
    riskIdentificationAdequacyScore: 0,
    riskIdentificationNotes: 'No live risk register records loaded yet.',
    advisorSignOff: {
      approvedRecommendation: 'Assessment incomplete',
      advisorName: 'Pending Assignment',
      executiveObservations:
        'Live organizational assessment data has not been initialized in Supabase PostgreSQL yet.',
      isFinalized: false,
    },
  };
}

interface GramAssessmentContextType {
  // Data Source Honesty Indicator (prevents demo fixture scores from masquerading as live data)
  dataSourceMode: GreDataSourceMode;
  isDemoFixtureData: boolean;

  // Core GRAM Assessment & Scoring Engine State
  scenarios: Record<string, GramAssessmentRecord>;
  activeScenarioKey: string;
  switchScenario: (key: string) => void;
  activeAssessment: GramAssessmentRecord;
  activeScope: string;
  setActiveScope: (scope: string) => void;
  methodologyConfig: MethodologyVersionConfig;
  methodologyChangeLog: MethodologyChangeLogEntry[];
  evaluation: GramEvaluationResult;
  enterpriseEvaluation: GramEvaluationResult;

  // Shared Organizational Data Infrastructure across all 5 Modules
  policies: PolicyRecord[];
  committees: GovernanceCommittee[];
  trainingRequirements: TrainingRequirement[];
  governanceDomains: GovernanceDomainAssessment[];
  vendors: VendorRecord[];
  obligations: RegulatoryObligationRecord[];
  trustDisclosures: TrustDisclosure[];
  certifications: ExternalCertificationRecord[];
  infoRequests: StakeholderInfoRequest[];
  evidenceRequests: EvidenceRequestRecord[];
  observations: AssessmentObservation[];
  events: PlatformEventRecord[];
  unifiedActions: UnifiedRemediationAction[];

  // Core GRAM Mutations
  updateClientSelfAssessment: (
    indicatorId: string,
    score: number | null,
    comments?: string
  ) => void;
  advisorAdjustIndicator: (params: {
    indicatorId: string;
    newScore: number | null;
    newState: AssessmentState;
    justification: string;
    advisorObservations?: string;
    reviewerName?: string;
  }) => { ok: boolean; error?: string };
  updateIndicatorCriticality: (indicatorId: string, criticality: ControlCriticality) => void;
  requestApplicabilityExclusion: (indicatorId: string, justification: string, requestedBy: string) => void;
  reviewApplicabilityExclusion: (
    indicatorId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote: string,
    reviewedBy: string
  ) => void;
  verifyEvidenceArtifact: (params: {
    indicatorId: string;
    evidenceId: string;
    classification: GramEvidenceClassification;
    authority: VerificationAuthority;
    reviewerName: string;
    reviewNotes?: string;
  }) => void;
  uploadEvidenceToIndicator: (params: {
    indicatorId: string;
    filename: string;
    uploadedBy: string;
  }) => void;
  updateTestingRecord: (params: {
    indicatorId: string;
    classification: TestingClassification;
    testingMethod: NonNullable<GramAssessmentRecord['indicators'][number]['testingRecord']>['testingMethod'];
    reviewerName: string;
    exceptionsFound: number;
    summary: string;
  }) => void;
  updateReadinessGate: (params: {
    gateId: string;
    status: ReadinessGateStatus;
    verifiedBy: string;
    authority: VerificationAuthority;
    note?: string;
  }) => void;
  updateRiskEntry: (riskId: string, updates: Partial<ExpandedRiskEntry>) => void;
  updateRiskIdentificationAdequacy: (score: number, notes: string) => void;
  finalizeAdvisorSignOff: (
    recommendation: PreparationRecommendation,
    executiveObservations: string,
    advisorName: string
  ) => void;
  updateMethodologyWeights: (
    newWeights: Record<GramDimensionId, number>,
    thresholds: {
      minCompletenessThreshold: number;
      auditReadyCompletenessThreshold: number;
      auditReadyAssuranceThreshold: number;
      auditReadyMinGri: number;
      auditReadyMinDimension: number;
    },
    summary: string,
    author: string
  ) => { ok: boolean; error?: string };

  // Cross-Module Event-Driven Workflows (Spec Sections 17 & 18)
  approvePolicyWorkflow: (policyId: string, approverName: string) => void;
  recordCriticalTestFailureWorkflow: (params: {
    indicatorId: string;
    reviewerName: string;
    findingSummary: string;
  }) => void;
  completeVendorAssessmentWorkflow: (params: {
    vendorId: string;
    newResidualScore: number;
    dpaSigned: boolean;
    soc2OrIsoVerified: boolean;
    reviewerName: string;
  }) => void;
  expireEvidenceWorkflow: (params: {
    indicatorId: string;
    evidenceId: string;
    actorName: string;
  }) => void;
  introduceRegulatoryChangeWorkflow: (params: {
    frameworkCode: string;
    clauseRef: string;
    jurisdiction: string;
    title: string;
    description: string;
    linkedControlCode: string;
    actorName: string;
  }) => void;
  approveTrustDisclosureWorkflow: (disclosureId: string, approverName: string) => void;
  updateGovernanceDomainLevel: (
    domainId: string,
    newLevel: GovernanceMaturityLevel,
    ownerName: string,
    evidenceSummary: string
  ) => void;
  updateUnifiedActionStatus: (
    actionId: string,
    status: UnifiedRemediationAction['status'],
    actorName: string
  ) => void;
  updateStakeholderRequestStatus: (
    requestId: string,
    status: StakeholderInfoRequest['status'],
    actorName: string
  ) => void;
  resetScenarios: () => void;
  reinitializeForOrganization: (orgId: string, orgName: string, orgSlug: string) => void;
}

const GramAssessmentContext = createContext<GramAssessmentContextType | undefined>(undefined);

export const GramAssessmentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authMode, schemaInitialized, currentOrg } = useAuthSession();
  const isDemoMode = authMode === 'ISOLATED_DEMO';
  const dataSourceMode: GreDataSourceMode = isDemoMode
    ? 'ISOLATED_DEMO_FIXTURE'
    : schemaInitialized
    ? 'LIVE_SUPABASE'
    : 'LIVE_DB_PENDING_INITIALIZATION';

  const [scenarios, setScenarios] = useState<Record<string, GramAssessmentRecord>>(() =>
    buildDemonstrationScenarios()
  );
  const [activeScenarioKey, setActiveScenarioKey] = useState<string>('CRITICAL_FAILURE');
  const [activeScope, setActiveScope] = useState<string>('ENTERPRISE');
  const [methodologyConfig, setMethodologyConfig] = useState<MethodologyVersionConfig>(
    DEFAULT_METHODOLOGY_CONFIG
  );
  const [methodologyChangeLog, setMethodologyChangeLog] = useState<MethodologyChangeLogEntry[]>(
    INITIAL_METHODOLOGY_CHANGELOG
  );

  // Shared Organizational Infrastructure State (Isolated Demo Fixtures; empty in LIVE_SUPABASE mode until DB populated)
  const [policies, setPolicies] = useState<PolicyRecord[]>(INITIAL_POLICIES);
  const [committees] = useState<GovernanceCommittee[]>(INITIAL_COMMITTEES);
  const [trainingRequirements] = useState<TrainingRequirement[]>(INITIAL_TRAINING_REQUIREMENTS);
  const [governanceDomains, setGovernanceDomains] = useState<GovernanceDomainAssessment[]>(
    INITIAL_GOVERNANCE_DOMAINS
  );
  const [vendors, setVendors] = useState<VendorRecord[]>(INITIAL_VENDORS);
  const [obligations, setObligations] = useState<RegulatoryObligationRecord[]>(INITIAL_OBLIGATIONS);
  const [trustDisclosures, setTrustDisclosures] = useState<TrustDisclosure[]>(INITIAL_TRUST_DISCLOSURES);
  const [certifications] = useState<ExternalCertificationRecord[]>(INITIAL_CERTIFICATIONS);
  const [infoRequests, setInfoRequests] = useState<StakeholderInfoRequest[]>(INITIAL_INFO_REQUESTS);
  const [evidenceRequests, setEvidenceRequests] = useState<EvidenceRequestRecord[]>(INITIAL_EVIDENCE_REQUESTS);
  const [observations, setObservations] = useState<AssessmentObservation[]>(INITIAL_OBSERVATIONS);
  const [events, setEvents] = useState<PlatformEventRecord[]>(INITIAL_EVENTS);
  const [unifiedActions, setUnifiedActions] = useState<UnifiedRemediationAction[]>(INITIAL_UNIFIED_ACTIONS);

  const liveEmptyAssessment = useMemo(
    () => buildEmptyLiveAssessment(currentOrg.id, currentOrg.name, currentOrg.slug),
    [currentOrg.id, currentOrg.name, currentOrg.slug]
  );

  const activeAssessment = isDemoMode
    ? scenarios[activeScenarioKey] || scenarios.CRITICAL_FAILURE
    : liveEmptyAssessment;

  const updateActiveAssessment = useCallback(
    (updater: (prev: GramAssessmentRecord) => GramAssessmentRecord) => {
      setScenarios((prev) => {
        const current = prev[activeScenarioKey];
        if (!current) return prev;
        return {
          ...prev,
          [activeScenarioKey]: {
            ...updater(current),
            lastAssessmentDate: new Date().toISOString().slice(0, 10),
          },
        };
      });
    },
    [activeScenarioKey]
  );

  // Centralized Idempotent Event Recorder (prevents duplicate rapid events)
  const recordPlatformEvent = useCallback(
    (params: {
      dedupeKey: string;
      eventType: GreEventType;
      originatingModule: ProductModuleId | 'ADVISOR_CONSOLE' | 'SYSTEM';
      actor: string;
      title: string;
      description: string;
      affectedControlCodes?: string[];
      affectedFrameworks?: string[];
      affectedDimensions?: GramDimensionId[];
      triggeredRecalculation: boolean;
      gatesReevaluated: boolean;
    }) => {
      setEvents((prev) => {
        if (prev.length > 0 && prev[0].dedupeKey === params.dedupeKey) {
          return prev;
        }
        const entry: PlatformEventRecord = {
          id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          dedupeKey: params.dedupeKey,
          eventType: params.eventType,
          timestamp: new Date().toISOString(),
          originatingModule: params.originatingModule,
          actor: params.actor,
          title: params.title,
          description: params.description,
          affectedControlCodes: params.affectedControlCodes || [],
          affectedFrameworks: params.affectedFrameworks || [],
          affectedDimensions: params.affectedDimensions || [],
          triggeredRecalculation: params.triggeredRecalculation,
          gatesReevaluated: params.gatesReevaluated,
        };
        return [entry, ...prev].slice(0, 40);
      });
    },
    []
  );

  // Helper: Upsert deduplicated unified remediation action (never creates duplicate tasks)
  const upsertUnifiedAction = useCallback(
    (action: Omit<UnifiedRemediationAction, 'id' | 'createdAt'>) => {
      setUnifiedActions((prev) => {
        const existingIdx = prev.findIndex((a) => a.dedupeKey === action.dedupeKey);
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const merged: UnifiedRemediationAction = {
            ...existing,
            title: action.title,
            description: action.description,
            originatingModules: Array.from(new Set([...existing.originatingModules, ...action.originatingModules])),
            linkedControlCodes: Array.from(new Set([...existing.linkedControlCodes, ...action.linkedControlCodes])),
            linkedRiskCodes: Array.from(new Set([...existing.linkedRiskCodes, ...action.linkedRiskCodes])),
            linkedObligationRefs: Array.from(new Set([...existing.linkedObligationRefs, ...action.linkedObligationRefs])),
            frameworkCodes: Array.from(new Set([...existing.frameworkCodes, ...action.frameworkCodes])),
            dimensionIds: Array.from(new Set([...existing.dimensionIds, ...action.dimensionIds])),
            priority: action.priority,
            isGateBlocker: existing.isGateBlocker || action.isGateBlocker,
            status: action.status,
          };
          const next = [...prev];
          next[existingIdx] = merged;
          return next;
        }
        return [
          {
            ...action,
            id: `uact-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ];
      });
    },
    []
  );

  const appendObservation = useCallback(
    (obs: Omit<AssessmentObservation, 'id' | 'organizationId' | 'assessmentId' | 'observationDate' | 'assessmentPeriod' | 'methodologyVersion'>) => {
      const record: AssessmentObservation = {
        ...obs,
        id: `obs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        organizationId: activeAssessment.organizationId,
        assessmentId: activeAssessment.assessmentId,
        observationDate: new Date().toISOString().slice(0, 10),
        assessmentPeriod: activeAssessment.assessmentPeriod,
        methodologyVersion: methodologyConfig.version,
      };
      setObservations((prev) => [record, ...prev].slice(0, 50));
    },
    [activeAssessment.assessmentId, activeAssessment.assessmentPeriod, activeAssessment.organizationId, methodologyConfig.version]
  );

  const switchScenario = useCallback((key: string) => {
    setActiveScenarioKey(key);
    setActiveScope('ENTERPRISE');
  }, []);

  const updateClientSelfAssessment = useCallback(
    (indicatorId: string, score: number | null, comments?: string) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId) return ind;
          const nextState: AssessmentState = score === null ? 'NOT_ASSESSED' : 'SELF_ASSESSED';
          return {
            ...ind,
            clientReportedScore: score,
            rawScore: score,
            assessmentState: nextState,
            clientComments: comments !== undefined ? comments : ind.clientComments,
            lastAssessedAt: new Date().toISOString().slice(0, 10),
          };
        }),
      }));
      recordPlatformEvent({
        dedupeKey: `self-assess-${indicatorId}-${score}`,
        eventType: 'ControlUpdated',
        originatingModule: 'ASSESS',
        actor: 'Client Admin',
        title: `Self-Assessment Updated (${indicatorId})`,
        description: `Client recorded self-assessment rubric score ${score ?? 'Not Assessed'}/4. Pending advisor verification.`,
        affectedDimensions: ['CONTROL_IMPLEMENTATION'],
        triggeredRecalculation: true,
        gatesReevaluated: false,
      });
    },
    [updateActiveAssessment, recordPlatformEvent]
  );

  const advisorAdjustIndicator = useCallback(
    ({
      indicatorId,
      newScore,
      newState,
      justification,
      advisorObservations,
      reviewerName = 'Caroline Ikiriinya',
    }: {
      indicatorId: string;
      newScore: number | null;
      newState: AssessmentState;
      justification: string;
      advisorObservations?: string;
      reviewerName?: string;
    }) => {
      if (!justification.trim()) {
        return { ok: false, error: 'A documented justification is required for all advisor score adjustments.' };
      }

      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId) return ind;
          const record = {
            id: `adj-${Date.now()}`,
            timestamp: new Date().toISOString(),
            reviewerName,
            reviewerRole: 'ADVISOR' as const,
            previousScore: ind.rawScore,
            newScore,
            previousState: ind.assessmentState,
            newState,
            justification: justification.trim(),
          };
          return {
            ...ind,
            rawScore: newScore,
            assessmentState: newState,
            advisorObservations:
              advisorObservations !== undefined ? advisorObservations : ind.advisorObservations,
            lastReviewedBy: reviewerName,
            lastReviewedAt: new Date().toISOString().slice(0, 10),
            adjustmentHistory: [record, ...ind.adjustmentHistory],
          };
        }),
      }));

      recordPlatformEvent({
        dedupeKey: `advisor-adj-${indicatorId}-${newScore}-${newState}`,
        eventType: 'AdvisorReviewCompleted',
        originatingModule: 'ADVISOR_CONSOLE',
        actor: reviewerName,
        title: `Advisor Validation Adjustment (${indicatorId})`,
        description: `Score adjusted to ${newScore ?? 'N/A'}/4 (${newState}). Justification: ${justification.trim()}`,
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });

      return { ok: true };
    },
    [updateActiveAssessment, recordPlatformEvent]
  );

  const updateIndicatorCriticality = useCallback(
    (indicatorId: string, criticality: ControlCriticality) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) =>
          ind.id === indicatorId
            ? { ...ind, criticality, indicatorWeight: CRITICALITY_WEIGHTS[criticality] }
            : ind
        ),
      }));
    },
    [updateActiveAssessment]
  );

  const requestApplicabilityExclusion = useCallback(
    (indicatorId: string, justification: string, requestedBy: string) => {
      if (!justification.trim()) return;
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) =>
          ind.id === indicatorId
            ? {
                ...ind,
                exclusion: {
                  requested: true,
                  justification: justification.trim(),
                  requestedBy,
                  requestedAt: new Date().toISOString(),
                  approvalStatus: 'PENDING',
                },
              }
            : ind
        ),
      }));
    },
    [updateActiveAssessment]
  );

  const reviewApplicabilityExclusion = useCallback(
    (
      indicatorId: string,
      decision: 'APPROVED' | 'REJECTED',
      reviewNote: string,
      reviewedBy: string
    ) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId || !ind.exclusion) return ind;
          return {
            ...ind,
            assessmentState: decision === 'APPROVED' ? 'NOT_APPLICABLE' : ind.assessmentState,
            rawScore: decision === 'APPROVED' ? null : ind.rawScore,
            exclusion: {
              ...ind.exclusion,
              approvalStatus: decision,
              reviewedBy,
              reviewedAt: new Date().toISOString(),
              reviewNote,
            },
          };
        }),
      }));

      recordPlatformEvent({
        dedupeKey: `exclusion-${indicatorId}-${decision}`,
        eventType: 'ApplicabilityApproved',
        originatingModule: 'ADVISOR_CONSOLE',
        actor: reviewedBy,
        title: `Applicability Exclusion ${decision} (${indicatorId})`,
        description: reviewNote || `Exclusion request ${decision.toLowerCase()} by ${reviewedBy}.`,
        affectedDimensions: ['REGULATORY_COVERAGE', 'CONTROL_IMPLEMENTATION'],
        triggeredRecalculation: true,
        gatesReevaluated: false,
      });
    },
    [updateActiveAssessment, recordPlatformEvent]
  );

  const uploadEvidenceToIndicator = useCallback(
    ({
      indicatorId,
      filename,
      uploadedBy,
    }: {
      indicatorId: string;
      filename: string;
      uploadedBy: string;
    }) => {
      // Critically: Uploading NEVER auto-verifies the evidence or increases readiness!
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId) return ind;
          return {
            ...ind,
            evidenceRefs: [
              {
                id: `ev-${Date.now()}`,
                filename,
                s3Key: `${prev.organizationSlug}/controls/${ind.controlCode || ind.code}/${filename}`,
                classification: 'SUBMITTED',
                verificationAuthority: 'CLIENT_SELF_REPORTED',
                uploadedBy,
                uploadedAt: new Date().toISOString(),
                validUntil: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
              },
              ...ind.evidenceRefs,
            ],
          };
        }),
      }));

      appendObservation({
        originatingModule: 'ASSURANCE',
        dimensionId: 'EVIDENCE_ASSURANCE',
        indicatorId,
        observationType: 'EVIDENCE_REVIEW',
        resultSummary: `Evidence artifact "${filename}" submitted (status: SUBMITTED, unverified).`,
        verificationStatus: 'CLIENT_SELF_REPORTED',
        reviewer: uploadedBy,
        comments: 'Awaiting authorized Grimsky Advisor or Independent Auditor verification.',
        convertedToScore: false,
      });

      recordPlatformEvent({
        dedupeKey: `ev-upload-${indicatorId}-${filename}`,
        eventType: 'EvidenceSubmitted',
        originatingModule: 'ASSURANCE',
        actor: uploadedBy,
        title: `Evidence Submitted — ${filename}`,
        description: 'Document stored in hierarchical S3 vault as SUBMITTED (unverified). Verification required before Evidence Assurance score increases.',
        affectedDimensions: ['EVIDENCE_ASSURANCE'],
        triggeredRecalculation: false,
        gatesReevaluated: false,
      });
    },
    [updateActiveAssessment, appendObservation, recordPlatformEvent]
  );

  const verifyEvidenceArtifact = useCallback(
    ({
      indicatorId,
      evidenceId,
      classification,
      authority,
      reviewerName,
      reviewNotes,
    }: {
      indicatorId: string;
      evidenceId: string;
      classification: GramEvidenceClassification;
      authority: VerificationAuthority;
      reviewerName: string;
      reviewNotes?: string;
    }) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId) return ind;
          const updatedRefs = ind.evidenceRefs.map((ev) =>
            ev.id === evidenceId
              ? {
                  ...ev,
                  classification,
                  verificationAuthority: authority,
                  verifiedBy: reviewerName,
                  verifiedAt: new Date().toISOString(),
                  reviewNotes: reviewNotes ?? ev.reviewNotes,
                }
              : ev
          );
          const hasVerified = updatedRefs.some(
            (e) =>
              e.classification === 'VERIFIED' &&
              (e.verificationAuthority === 'GRIMSKY_ADVISOR' ||
                e.verificationAuthority === 'INDEPENDENT_AUDITOR')
          );
          const nextScore =
            classification === 'VERIFIED' && ind.dimensionId === 'EVIDENCE_ASSURANCE'
              ? Math.max(ind.rawScore ?? 0, authority === 'INDEPENDENT_AUDITOR' ? 4 : 3)
              : classification === 'REJECTED' || classification === 'EXPIRED'
              ? Math.min(ind.rawScore ?? 1, 1)
              : ind.rawScore;

          return {
            ...ind,
            evidenceRefs: updatedRefs,
            rawScore: nextScore,
            assessmentState:
              classification === 'VERIFIED' && hasVerified
                ? 'VERIFIED'
                : classification === 'REJECTED'
                ? 'ADVISOR_REVIEWED'
                : ind.assessmentState,
            lastReviewedBy: reviewerName,
            lastReviewedAt: new Date().toISOString().slice(0, 10),
          };
        }),
      }));

      appendObservation({
        originatingModule: 'ASSURANCE',
        dimensionId: 'EVIDENCE_ASSURANCE',
        indicatorId,
        evidenceRefId: evidenceId,
        observationType: 'EVIDENCE_REVIEW',
        resultSummary: `Evidence classified as ${classification} by ${reviewerName} (${authority.replace(/_/g, ' ')}).`,
        verificationStatus: authority,
        reviewer: reviewerName,
        comments: reviewNotes || 'Evidence review completed in Grimsky Assurance.',
        convertedToScore: true,
      });

      recordPlatformEvent({
        dedupeKey: `ev-verify-${evidenceId}-${classification}`,
        eventType:
          classification === 'VERIFIED'
            ? 'EvidenceVerified'
            : classification === 'EXPIRED'
            ? 'EvidenceExpired'
            : 'EvidenceRejected',
        originatingModule: 'ASSURANCE',
        actor: reviewerName,
        title: `Evidence ${classification} (${indicatorId})`,
        description: `Verified via ${authority.replace(/_/g, ' ')}. Evidence Assurance dimension recalculated by central Readiness Engine.`,
        affectedDimensions: ['EVIDENCE_ASSURANCE'],
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [updateActiveAssessment, appendObservation, recordPlatformEvent]
  );

  const updateTestingRecord = useCallback(
    ({
      indicatorId,
      classification,
      testingMethod,
      reviewerName,
      exceptionsFound,
      summary,
    }: {
      indicatorId: string;
      classification: TestingClassification;
      testingMethod: NonNullable<GramAssessmentRecord['indicators'][number]['testingRecord']>['testingMethod'];
      reviewerName: string;
      exceptionsFound: number;
      summary: string;
    }) => {
      const scoreMap: Record<TestingClassification, number | null> = {
        NOT_TESTED: null,
        INEFFECTIVE: 0,
        INCONSISTENT: 1,
        MATERIAL_DEFICIENCIES: 2,
        OPERATES_AS_INTENDED: 3,
        DEMONSTRATED_OVER_PERIOD: 4,
      };
      const mappedScore = scoreMap[classification];

      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) => {
          if (ind.id !== indicatorId) return ind;
          return {
            ...ind,
            rawScore: mappedScore,
            assessmentState: mappedScore === null ? 'NOT_ASSESSED' : 'ADVISOR_REVIEWED',
            testingRecord: {
              ...ind.testingRecord,
              classification,
              lastTestedDate: new Date().toISOString().slice(0, 10),
              testingMethod,
              reviewerName,
              exceptionsFound,
              unresolvedExceptions: exceptionsFound > 0 ? [summary] : [],
              summary,
            },
            lastReviewedBy: reviewerName,
            lastReviewedAt: new Date().toISOString().slice(0, 10),
          };
        }),
      }));

      recordPlatformEvent({
        dedupeKey: `test-${indicatorId}-${classification}-${exceptionsFound}`,
        eventType: classification === 'INEFFECTIVE' ? 'CriticalControlFailed' : 'ControlTestCompleted',
        originatingModule: 'ASSURANCE',
        actor: reviewerName,
        title: `Control Test Recorded — ${classification.replace(/_/g, ' ')}`,
        description: summary,
        affectedDimensions: ['OPERATIONAL_EFFECTIVENESS'],
        triggeredRecalculation: true,
        gatesReevaluated: classification === 'INEFFECTIVE' || exceptionsFound > 0,
      });
    },
    [updateActiveAssessment, recordPlatformEvent]
  );

  const updateReadinessGate = useCallback(
    ({
      gateId,
      status,
      verifiedBy,
      authority,
      note,
    }: {
      gateId: string;
      status: ReadinessGateStatus;
      verifiedBy: string;
      authority: VerificationAuthority;
      note?: string;
    }) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        readinessGates: prev.readinessGates.map((g) => {
          if (g.id !== gateId) return g;
          return {
            ...g,
            status,
            verificationStatus: authority,
            verifiedBy,
            verifiedAt: new Date().toISOString().slice(0, 10),
            failureReason: status === 'PASSED' || status === 'NOT_APPLICABLE' ? undefined : note || g.failureReason,
            exclusionJustification: status === 'NOT_APPLICABLE' ? note || g.exclusionJustification : g.exclusionJustification,
          };
        }),
      }));

      recordPlatformEvent({
        dedupeKey: `gate-${gateId}-${status}`,
        eventType: 'AdvisorReviewCompleted',
        originatingModule: 'ADVISOR_CONSOLE',
        actor: verifiedBy,
        title: `Mandatory Readiness Gate Updated → ${status}`,
        description: note || `Gate ${gateId} updated to ${status} by ${verifiedBy}.`,
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [updateActiveAssessment, recordPlatformEvent]
  );

  const updateRiskEntry = useCallback(
    (riskId: string, updates: Partial<ExpandedRiskEntry>) => {
      let resolvedRiskCode = '';
      let isResolvedNow = false;
      let linkedControls: string[] = [];
      let linkedFws: string[] = [];

      updateActiveAssessment((prev) => {
        const updatedRisks = prev.risks.map((r) => {
          if (r.id !== riskId) return r;
          const next = { ...r, ...updates };
          next.inherentRiskScore = next.inherentLikelihood * next.inherentImpact;
          next.residualRiskScore = next.residualLikelihood * next.residualImpact;
          next.withinTolerance = next.residualRiskScore <= next.riskAppetiteThreshold;
          if (
            next.treatmentStatus === 'ACCEPTED_WITH_APPROVAL' &&
            next.mandatoryRegulatoryObligation &&
            !next.withinTolerance
          ) {
            next.acceptanceOverridesMandatoryBlocked = true;
          } else {
            next.acceptanceOverridesMandatoryBlocked = false;
          }
          resolvedRiskCode = next.code;
          isResolvedNow = next.withinTolerance && (next.treatmentStatus === 'RESOLVED' || next.treatmentStatus === 'MITIGATING');
          linkedControls = next.linkedControlCodes;
          linkedFws = next.applicableFrameworks;
          return next;
        });

        // Reevaluate UNACCEPTABLE_RISK readiness gates if all risks are now within tolerance
        const hasUnacceptableRisk = updatedRisks.some((r) => !r.withinTolerance);
        const updatedGates = prev.readinessGates.map((g) => {
          if (g.category !== 'UNACCEPTABLE_RISK') return g;
          if (!hasUnacceptableRisk && g.status === 'FAILED') {
            return {
              ...g,
              status: 'PENDING_VERIFICATION' as ReadinessGateStatus,
              failureReason: 'Risk treatment completed; residual risk reduced within appetite tolerance. Awaiting advisor verification.',
            };
          }
          if (hasUnacceptableRisk && g.status === 'PASSED') {
            return {
              ...g,
              status: 'FAILED' as ReadinessGateStatus,
              failureReason: 'Unacceptable residual risk exceeds approved organizational tolerance.',
            };
          }
          return g;
        });

        return {
          ...prev,
          risks: updatedRisks,
          readinessGates: updatedGates,
        };
      });

      if (resolvedRiskCode) {
        appendObservation({
          originatingModule: 'RISK',
          dimensionId: 'RISK_MANAGEMENT',
          controlCode: linkedControls[0],
          observationType: 'RISK_EVALUATION',
          resultSummary: `Risk ${resolvedRiskCode} updated (${updates.treatmentStatus || 'reassessed'}).`,
          verificationStatus: 'GRIMSKY_ADVISOR',
          reviewer: 'Risk Manager',
          comments: isResolvedNow
            ? 'Residual risk reduced within approved appetite; associated readiness gates reevaluated.'
            : 'Residual risk exposure updated in enterprise risk register.',
          convertedToScore: true,
        });

        recordPlatformEvent({
          dedupeKey: `risk-${riskId}-${updates.treatmentStatus || updates.residualLikelihood || 'upd'}`,
          eventType: isResolvedNow ? 'RiskTreatmentCompleted' : 'RiskIdentified',
          originatingModule: 'RISK',
          actor: 'Chief Risk Officer',
          title: `Risk ${resolvedRiskCode} Reassessed`,
          description: isResolvedNow
            ? `Treatment lowered residual risk within appetite tolerance. Associated mandatory risk gates reevaluated.`
            : `Updated inherent/residual exposure for ${resolvedRiskCode}.`,
          affectedControlCodes: linkedControls,
          affectedFrameworks: linkedFws,
          affectedDimensions: ['RISK_MANAGEMENT'],
          triggeredRecalculation: true,
          gatesReevaluated: true,
        });
      }
    },
    [updateActiveAssessment, appendObservation, recordPlatformEvent]
  );

  const updateRiskIdentificationAdequacy = useCallback(
    (score: number, notes: string) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        riskIdentificationAdequacyScore: Math.max(0, Math.min(4, score)),
        riskIdentificationNotes: notes,
      }));
    },
    [updateActiveAssessment]
  );

  const finalizeAdvisorSignOff = useCallback(
    (
      recommendation: PreparationRecommendation,
      executiveObservations: string,
      advisorName: string
    ) => {
      updateActiveAssessment((prev) => ({
        ...prev,
        advisorSignOff: {
          approvedRecommendation: recommendation,
          executiveObservations,
          advisorName,
          signedOffAt: new Date().toISOString(),
          isFinalized: true,
        },
      }));
      recordPlatformEvent({
        dedupeKey: `signoff-${activeScenarioKey}-${recommendation}`,
        eventType: 'AdvisorReviewCompleted',
        originatingModule: 'ADVISOR_CONSOLE',
        actor: advisorName,
        title: `Advisor Sign-Off Finalized — ${recommendation}`,
        description: executiveObservations || 'Formal advisor validation recorded on active assessment.',
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [updateActiveAssessment, recordPlatformEvent, activeScenarioKey]
  );

  const updateMethodologyWeights = useCallback(
    (
      newWeights: Record<GramDimensionId, number>,
      thresholds: {
        minCompletenessThreshold: number;
        auditReadyCompletenessThreshold: number;
        auditReadyAssuranceThreshold: number;
        auditReadyMinGri: number;
        auditReadyMinDimension: number;
      },
      summary: string,
      author: string
    ) => {
      if (!validateWeightsSum(newWeights)) {
        return { ok: false, error: 'Total dimension weights must equal exactly 100%.' };
      }

      const nextMinor = methodologyChangeLog.length + 1;
      const newVersion = `GRAM v2.${nextMinor} (Custom Calibrated)`;

      const logEntry: MethodologyChangeLogEntry = {
        id: `mcl-${Date.now()}`,
        version: newVersion,
        timestamp: new Date().toISOString(),
        author,
        summary: summary.trim() || 'Updated dimension weights and readiness eligibility thresholds.',
        previousWeights: { ...methodologyConfig.weights },
        newWeights: { ...newWeights },
        impactNote: 'Historical snapshots retain their original methodology version and weights.',
      };

      setMethodologyConfig((prev) => ({
        ...prev,
        version: newVersion,
        effectiveDate: new Date().toISOString().slice(0, 10),
        authoredBy: author,
        weights: { ...newWeights },
        ...thresholds,
        changeNotes: summary.trim() || prev.changeNotes,
      }));

      setMethodologyChangeLog((prev) => [logEntry, ...prev]);
      return { ok: true };
    },
    [methodologyConfig.weights, methodologyChangeLog.length]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 1: Policy Approval (Grimsky Govern -> Assess/Assurance/Engine)
  // ============================================================================
  const approvePolicyWorkflow = useCallback(
    (policyId: string, approverName: string) => {
      const target = policies.find((p) => p.id === policyId);
      if (!target) return;
      const today = new Date().toISOString().slice(0, 10);
      const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
      const bumpedVersion = target.version.replace('-draft', '');

      setPolicies((prev) =>
        prev.map((p) =>
          p.id === policyId
            ? {
                ...p,
                status: 'APPROVED',
                version: bumpedVersion,
                approverName,
                lastReviewedDate: today,
                nextReviewDate: nextYear,
                versionHistory: [
                  {
                    version: bumpedVersion,
                    approvedAt: today,
                    approvedBy: approverName,
                    summary: 'Approved via Grimsky Govern workflow; triggered linked control reassessment.',
                  },
                  ...p.versionHistory,
                ],
              }
            : p
        )
      );

      // Create an evidence request if supporting implementation evidence is needed (does NOT auto-inflate score!)
      setEvidenceRequests((prev) => [
        {
          id: `evr-pol-${Date.now()}`,
          title: `Workforce Acknowledgment & Implementation Proof for ${target.code}`,
          controlCode: target.linkedControlCodes[0] || 'GOV-01',
          frameworkCode: 'SOC2',
          indicatorId: target.linkedIndicatorIds[0] || 'ind-d5-policy',
          requestedBy: 'Grimsky Readiness Engine (Auto-Workflow)',
          assignedTo: target.ownerName,
          dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
          status: 'OPEN',
          reason: `Policy ${target.code} approved; verification evidence required before readiness score increases.`,
          classification: 'MISSING',
        },
        ...prev,
      ]);

      appendObservation({
        originatingModule: 'GOVERN',
        dimensionId: 'INSTITUTIONAL_MATURITY',
        indicatorId: target.linkedIndicatorIds[0],
        controlCode: target.linkedControlCodes[0],
        obligationRef: target.linkedObligations[0],
        observationType: 'POLICY_REASSESSMENT',
        resultSummary: `Policy ${target.code} (${bumpedVersion}) approved by ${approverName}. Reassessment requested for ${target.linkedControlCodes.join(', ')}.`,
        verificationStatus: 'GRIMSKY_ADVISOR',
        reviewer: approverName,
        comments: 'Policy approval initiated reassessment workflow rather than automatically increasing scores.',
        convertedToScore: false,
      });

      recordPlatformEvent({
        dedupeKey: `policy-approved-${policyId}-${bumpedVersion}`,
        eventType: 'PolicyApproved',
        originatingModule: 'GOVERN',
        actor: approverName,
        title: `Policy Approved — ${target.code}: ${target.title}`,
        description: `Identified controls (${target.linkedControlCodes.join(', ')}) and obligations (${target.linkedObligations.join(', ')}). Created reassessment observation and evidence request without artificial score inflation.`,
        affectedControlCodes: target.linkedControlCodes,
        affectedDimensions: ['INSTITUTIONAL_MATURITY', 'CONTROL_IMPLEMENTATION'],
        triggeredRecalculation: false,
        gatesReevaluated: false,
      });
    },
    [policies, appendObservation, recordPlatformEvent]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 2: Critical Control Test Failure (Assurance -> Risk -> Gates -> Action Center)
  // ============================================================================
  const recordCriticalTestFailureWorkflow = useCallback(
    ({
      indicatorId,
      reviewerName,
      findingSummary,
    }: {
      indicatorId: string;
      reviewerName: string;
      findingSummary: string;
    }) => {
      const ind = activeAssessment.indicators.find((i) => i.id === indicatorId);
      const ctrlCode = ind?.controlCode || 'CC8.1';
      const affectedFws = Array.from(new Set(ind?.frameworkMappings.map((m) => m.frameworkCode) || ['SOC2']));

      updateActiveAssessment((prev) => {
        const nextIndicators = prev.indicators.map((i) =>
          i.id === indicatorId
            ? {
                ...i,
                rawScore: 0,
                assessmentState: 'ADVISOR_REVIEWED' as AssessmentState,
                deficiencies: [findingSummary, ...i.deficiencies.filter((d) => d !== findingSummary)],
                testingRecord: {
                  ...i.testingRecord,
                  classification: 'INEFFECTIVE' as TestingClassification,
                  lastTestedDate: new Date().toISOString().slice(0, 10),
                  testingMethod: 'Sample Inspection' as const,
                  reviewerName,
                  exceptionsFound: (i.testingRecord?.exceptionsFound || 0) + 1,
                  unresolvedExceptions: [findingSummary],
                  summary: findingSummary,
                },
                lastReviewedBy: reviewerName,
                lastReviewedAt: new Date().toISOString().slice(0, 10),
              }
            : i
        );

        // Trip matching readiness gate OR insert a new FAILED critical control gate
        const hasMatchingGate = prev.readinessGates.some(
          (g) => g.controlCode === ctrlCode || g.category === 'OPERATIONAL_FAILURE'
        );
        const nextGates = hasMatchingGate
          ? prev.readinessGates.map((g) =>
              g.controlCode === ctrlCode || g.category === 'OPERATIONAL_FAILURE'
                ? {
                    ...g,
                    status: 'FAILED' as ReadinessGateStatus,
                    failureReason: findingSummary,
                    verifiedBy: reviewerName,
                    verifiedAt: new Date().toISOString().slice(0, 10),
                  }
                : g
            )
          : [
              {
                id: `gate-fail-${Date.now()}`,
                code: `GATE-${ctrlCode}`,
                name: `Critical Operational Effectiveness Failure (${ctrlCode})`,
                category: 'OPERATIONAL_FAILURE' as const,
                frameworkCode: affectedFws[0] || 'SOC2',
                controlCode: ctrlCode,
                requirementRef: `${affectedFws[0] || 'SOC2'} ${ctrlCode}`,
                status: 'FAILED' as ReadinessGateStatus,
                failureReason: findingSummary,
                regulatoryImplication: 'Failed critical operational control blocks independent audit preparation recommendation.',
                assignedOwner: ind?.ownerName || 'Control Owner',
                recommendedRemediation: 'Remediate control deficiency, collect clean operating evidence, and re-test.',
                dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
                verificationStatus: 'GRIMSKY_ADVISOR' as VerificationAuthority,
                verifiedBy: reviewerName,
                verifiedAt: new Date().toISOString().slice(0, 10),
              },
              ...prev.readinessGates,
            ];

        // Update or add linked Risk Register entry
        const existingRisk = prev.risks.find((r) => r.linkedControlCodes.includes(ctrlCode));
        const nextRisks = existingRisk
          ? prev.risks.map((r) =>
              r.id === existingRisk.id
                ? {
                    ...r,
                    residualLikelihood: Math.max(r.residualLikelihood, 4),
                    residualImpact: Math.max(r.residualImpact, 4),
                    residualRiskScore: Math.max(r.residualLikelihood, 4) * Math.max(r.residualImpact, 4),
                    withinTolerance: false,
                    treatmentStatus: 'MITIGATING' as const,
                  }
                : r
            )
          : [
              {
                id: `rsk-fail-${Date.now()}`,
                code: `RSK-00${prev.risks.length + 1}`,
                title: `Operational Control Failure on ${ctrlCode}`,
                category: 'Operational & Compliance',
                linkedControlCodes: [ctrlCode],
                applicableFrameworks: affectedFws,
                mandatoryRegulatoryObligation: true,
                inherentLikelihood: 4,
                inherentImpact: 5,
                inherentRiskScore: 20,
                existingMitigations: findingSummary,
                residualLikelihood: 4,
                residualImpact: 4,
                residualRiskScore: 16,
                targetRiskScore: 6,
                riskAppetiteThreshold: 9,
                withinTolerance: false,
                treatmentStatus: 'IDENTIFIED' as const,
                ownerName: ind?.ownerName || 'Control Owner',
                nextReviewDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
              },
              ...prev.risks,
            ];

        return {
          ...prev,
          indicators: nextIndicators,
          readinessGates: nextGates,
          risks: nextRisks,
        };
      });

      upsertUnifiedAction({
        dedupeKey: `ctrl-fail-${ctrlCode}`,
        title: `Remediate Critical Control Test Failure (${ctrlCode})`,
        description: findingSummary,
        originatingModules: ['ASSURANCE', 'RISK'],
        linkedControlCodes: [ctrlCode],
        linkedRiskCodes: ['RSK-002'],
        linkedObligationRefs: affectedFws.map((f) => `${f} ${ctrlCode}`),
        frameworkCodes: affectedFws,
        dimensionIds: ['OPERATIONAL_EFFECTIVENESS', 'RISK_MANAGEMENT'],
        priority: 'CRITICAL',
        horizon: 'IMMEDIATE_ACTION',
        status: 'OPEN',
        ownerName: ind?.ownerName || 'VP of Engineering',
        dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        isGateBlocker: true,
        expectedGriLift: 4.2,
      });

      appendObservation({
        originatingModule: 'ASSURANCE',
        dimensionId: 'OPERATIONAL_EFFECTIVENESS',
        indicatorId,
        controlCode: ctrlCode,
        observationType: 'EFFECTIVENESS_TEST',
        resultSummary: `CRITICAL TEST FAILURE on ${ctrlCode}: ${findingSummary}`,
        suggestedRubricScore: 0,
        verificationStatus: 'GRIMSKY_ADVISOR',
        reviewer: reviewerName,
        comments: 'Updated operational effectiveness, elevated risk exposure, failed mandatory readiness gate, and created unified remediation action.',
        convertedToScore: true,
      });

      recordPlatformEvent({
        dedupeKey: `crit-fail-${indicatorId}-${findingSummary.slice(0, 20)}`,
        eventType: 'CriticalControlFailed',
        originatingModule: 'ASSURANCE',
        actor: reviewerName,
        title: `Critical Control Test Failure — ${ctrlCode}`,
        description: `${findingSummary} Mandatory readiness gate marked FAILED and external-review recommendation blocked.`,
        affectedControlCodes: [ctrlCode],
        affectedFrameworks: affectedFws,
        affectedDimensions: ['OPERATIONAL_EFFECTIVENESS', 'RISK_MANAGEMENT'],
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [activeAssessment.indicators, updateActiveAssessment, upsertUnifiedAction, appendObservation, recordPlatformEvent]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 3: Vendor Risk Assessment (Grimsky Risk -> Controls/Obligations/Actions)
  // ============================================================================
  const completeVendorAssessmentWorkflow = useCallback(
    ({
      vendorId,
      newResidualScore,
      dpaSigned,
      soc2OrIsoVerified,
      reviewerName,
    }: {
      vendorId: string;
      newResidualScore: number;
      dpaSigned: boolean;
      soc2OrIsoVerified: boolean;
      reviewerName: string;
    }) => {
      const target = vendors.find((v) => v.id === vendorId);
      if (!target) return;
      const today = new Date().toISOString().slice(0, 10);
      const isAcceptable = newResidualScore <= 9 && dpaSigned && soc2OrIsoVerified;

      setVendors((prev) =>
        prev.map((v) =>
          v.id === vendorId
            ? {
                ...v,
                residualRiskScore: newResidualScore,
                dpaSigned,
                soc2OrIsoVerified,
                assessmentStatus: isAcceptable ? 'ASSESSED_APPROVED' : 'REMEDIATION_REQUIRED',
                lastAssessmentDate: today,
                openDeficiencies: isAcceptable
                  ? []
                  : [
                      ...(!dpaSigned ? ['Signed Data Processing Addendum (DPA) missing.'] : []),
                      ...(!soc2OrIsoVerified ? ['Current independent SOC 2 / ISO 27001 / PCI attestation missing.'] : []),
                      ...(newResidualScore > 9 ? [`Residual risk score (${newResidualScore}/25) exceeds vendor appetite (9).`] : []),
                    ],
              }
            : v
        )
      );

      if (!isAcceptable) {
        upsertUnifiedAction({
          dedupeKey: `vendor-rem-${vendorId}`,
          title: `Vendor Risk Remediation — ${target.name}`,
          description: `Resolve vendor deficiencies (Residual Risk ${newResidualScore}/25, DPA: ${dpaSigned ? 'Signed' : 'Missing'}, Attestation: ${soc2OrIsoVerified ? 'Verified' : 'Missing'}).`,
          originatingModules: ['RISK', 'ASSESS'],
          linkedControlCodes: target.linkedControlCodes,
          linkedRiskCodes: ['RSK-003'],
          linkedObligationRefs: target.linkedObligations,
          frameworkCodes: target.linkedFrameworks,
          dimensionIds: ['RISK_MANAGEMENT', 'REGULATORY_COVERAGE'],
          priority: newResidualScore >= 15 ? 'CRITICAL' : 'HIGH',
          horizon: 'IMMEDIATE_ACTION',
          status: 'OPEN',
          ownerName: target.ownerName,
          dueDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
          isGateBlocker: newResidualScore >= 15,
          expectedGriLift: 2.8,
        });
      }

      appendObservation({
        originatingModule: 'RISK',
        dimensionId: 'RISK_MANAGEMENT',
        controlCode: target.linkedControlCodes[0],
        obligationRef: target.linkedObligations[0],
        observationType: 'VENDOR_ASSESSMENT',
        resultSummary: `Vendor assessment completed for ${target.name}: Residual Risk ${newResidualScore}/25 (${isAcceptable ? 'Approved' : 'Remediation Required'}).`,
        suggestedRubricScore: isAcceptable ? 3 : 2,
        verificationStatus: 'GRIMSKY_ADVISOR',
        reviewer: reviewerName,
        comments: `Linked controls: ${target.linkedControlCodes.join(', ')}.`,
        convertedToScore: true,
      });

      recordPlatformEvent({
        dedupeKey: `vendor-assess-${vendorId}-${newResidualScore}-${dpaSigned}`,
        eventType: 'VendorAssessed',
        originatingModule: 'RISK',
        actor: reviewerName,
        title: `Third-Party Assessment Completed — ${target.name}`,
        description: `Residual risk scored ${newResidualScore}/25 across ${target.linkedFrameworks.join(', ')}. ${isAcceptable ? 'Approved within risk tolerance.' : 'Unified treatment action generated.'}`,
        affectedControlCodes: target.linkedControlCodes,
        affectedFrameworks: target.linkedFrameworks,
        affectedDimensions: ['RISK_MANAGEMENT', 'REGULATORY_COVERAGE'],
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [vendors, upsertUnifiedAction, appendObservation, recordPlatformEvent]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 4: Evidence Expiration (Assurance -> Evidence Assurance & Gates)
  // ============================================================================
  const expireEvidenceWorkflow = useCallback(
    ({
      indicatorId,
      evidenceId,
      actorName,
    }: {
      indicatorId: string;
      evidenceId: string;
      actorName: string;
    }) => {
      const ind = activeAssessment.indicators.find((i) => i.id === indicatorId);
      const ev = ind?.evidenceRefs.find((e) => e.id === evidenceId);
      const ctrlCode = ind?.controlCode || 'CC6.1';

      updateActiveAssessment((prev) => {
        const nextIndicators = prev.indicators.map((i) => {
          if (i.id !== indicatorId) return i;
          return {
            ...i,
            rawScore: Math.min(i.rawScore ?? 1, 1),
            assessmentState: 'ADVISOR_REVIEWED' as AssessmentState,
            deficiencies: [
              `Mandatory evidence "${ev?.filename || evidenceId}" expired and requires renewal.`,
              ...i.deficiencies.filter((d) => !d.includes('expired')),
            ],
            evidenceRefs: i.evidenceRefs.map((e) =>
              e.id === evidenceId
                ? {
                    ...e,
                    classification: 'EXPIRED' as GramEvidenceClassification,
                    validUntil: '2025-12-31',
                    reviewNotes: 'Evidence validity window elapsed; renewal required.',
                  }
                : e
            ),
          };
        });

        const nextGates = prev.readinessGates.map((g) =>
          g.category === 'MANDATORY_EVIDENCE' || g.controlCode === ctrlCode
            ? {
                ...g,
                status: 'FAILED' as ReadinessGateStatus,
                failureReason: `Previously verified mandatory evidence "${ev?.filename || evidenceId}" expired.`,
              }
            : g
        );

        return {
          ...prev,
          indicators: nextIndicators,
          readinessGates: nextGates,
        };
      });

      setEvidenceRequests((prev) => [
        {
          id: `evr-exp-${Date.now()}`,
          title: `Evidence Renewal Required — ${ev?.filename || ctrlCode}`,
          controlCode: ctrlCode,
          frameworkCode: ind?.frameworkMappings[0]?.frameworkCode || 'SOC2',
          indicatorId,
          requestedBy: 'Grimsky Assurance Automated Expiration Monitor',
          assignedTo: ind?.ownerName || 'Control Owner',
          dueDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
          status: 'OPEN',
          reason: 'Previously verified evidence expired; must upload fresh artifact for re-verification.',
          classification: 'EXPIRED',
        },
        ...prev,
      ]);

      upsertUnifiedAction({
        dedupeKey: `ev-expire-${evidenceId}`,
        title: `Renew Expired Mandatory Evidence (${ctrlCode})`,
        description: `Artifact "${ev?.filename || evidenceId}" has expired, lowering Evidence Assurance and re-opening mandatory readiness gate.`,
        originatingModules: ['ASSURANCE'],
        linkedControlCodes: [ctrlCode],
        linkedRiskCodes: [],
        linkedObligationRefs: ind?.frameworkMappings.map((m) => `${m.frameworkCode} ${m.clauseSection}`) || [],
        frameworkCodes: Array.from(new Set(ind?.frameworkMappings.map((m) => m.frameworkCode) || ['SOC2'])),
        dimensionIds: ['EVIDENCE_ASSURANCE'],
        priority: 'CRITICAL',
        horizon: 'IMMEDIATE_ACTION',
        status: 'OPEN',
        ownerName: ind?.ownerName || 'Control Owner',
        dueDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
        isGateBlocker: true,
        expectedGriLift: 3.1,
      });

      recordPlatformEvent({
        dedupeKey: `ev-expired-${evidenceId}`,
        eventType: 'EvidenceExpired',
        originatingModule: 'ASSURANCE',
        actor: actorName,
        title: `Mandatory Evidence Expired — ${ev?.filename || ctrlCode}`,
        description: 'Status updated to EXPIRED. Evidence Assurance score reduced, mandatory readiness gate reevaluated, and renewal request issued.',
        affectedControlCodes: [ctrlCode],
        affectedDimensions: ['EVIDENCE_ASSURANCE'],
        triggeredRecalculation: true,
        gatesReevaluated: true,
      });
    },
    [activeAssessment.indicators, updateActiveAssessment, upsertUnifiedAction, recordPlatformEvent]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 5: Regulatory Change (Grimsky Assess -> Coverage & Actions)
  // ============================================================================
  const introduceRegulatoryChangeWorkflow = useCallback(
    ({
      frameworkCode,
      clauseRef,
      jurisdiction,
      title,
      description,
      linkedControlCode,
      actorName,
    }: {
      frameworkCode: string;
      clauseRef: string;
      jurisdiction: string;
      title: string;
      description: string;
      linkedControlCode: string;
      actorName: string;
    }) => {
      const newObl: RegulatoryObligationRecord = {
        id: `obl-chg-${Date.now()}`,
        frameworkCode,
        clauseRef,
        jurisdiction,
        title,
        description,
        version: '2026 Regulatory Update',
        effectiveDate: new Date().toISOString().slice(0, 10),
        mandatory: true,
        applicabilityStatus: 'APPLICABLE',
        linkedControlCodes: linkedControlCode ? [linkedControlCode] : [],
        coverageStatus: linkedControlCode ? 'PARTIALLY_MAPPED' : 'UNMAPPED',
        ownerName: 'Data Protection Officer',
        isRecentRegulatoryChange: true,
      };

      setObligations((prev) => [newObl, ...prev]);

      upsertUnifiedAction({
        dedupeKey: `reg-chg-${frameworkCode}-${clauseRef}`,
        title: `Assess Regulatory Change: ${frameworkCode} ${clauseRef}`,
        description: `${title} — Verify control mapping, applicability, and evidence requirements under ${jurisdiction}.`,
        originatingModules: ['ASSESS'],
        linkedControlCodes: linkedControlCode ? [linkedControlCode] : [],
        linkedRiskCodes: [],
        linkedObligationRefs: [`${frameworkCode} ${clauseRef}`],
        frameworkCodes: [frameworkCode],
        dimensionIds: ['REGULATORY_COVERAGE', 'CONTROL_IMPLEMENTATION'],
        priority: 'HIGH',
        horizon: 'SHORT_TERM_REMEDIATION',
        status: 'OPEN',
        ownerName: 'Data Protection Officer',
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        isGateBlocker: false,
        expectedGriLift: 1.5,
      });

      appendObservation({
        originatingModule: 'ASSESS',
        dimensionId: 'REGULATORY_COVERAGE',
        controlCode: linkedControlCode || undefined,
        obligationRef: `${frameworkCode} ${clauseRef}`,
        observationType: 'REGULATORY_CHANGE',
        resultSummary: `New versioned regulatory obligation introduced: ${frameworkCode} ${clauseRef} (${title}).`,
        verificationStatus: 'GRIMSKY_ADVISOR',
        reviewer: actorName,
        comments: 'Regulatory coverage review & remediation action created.',
        convertedToScore: false,
      });

      recordPlatformEvent({
        dedupeKey: `obl-upd-${frameworkCode}-${clauseRef}`,
        eventType: 'ObligationUpdated',
        originatingModule: 'ASSESS',
        actor: actorName,
        title: `Regulatory Change Logged — ${frameworkCode} ${clauseRef}`,
        description: `Versioned obligation added for ${jurisdiction}. Coverage assessment requirement generated.`,
        affectedControlCodes: linkedControlCode ? [linkedControlCode] : [],
        affectedFrameworks: [frameworkCode],
        affectedDimensions: ['REGULATORY_COVERAGE'],
        triggeredRecalculation: true,
        gatesReevaluated: false,
      });
    },
    [upsertUnifiedAction, appendObservation, recordPlatformEvent]
  );

  // ============================================================================
  // CROSS-MODULE WORKFLOW 6: Trust Disclosure Approval (Grimsky Trust — ZERO GRI change!)
  // ============================================================================
  const approveTrustDisclosureWorkflow = useCallback(
    (disclosureId: string, approverName: string) => {
      const target = trustDisclosures.find((d) => d.id === disclosureId);
      if (!target) return;
      const today = new Date().toISOString().slice(0, 10);
      const nextVersion = target.version.replace('-draft', '');

      setTrustDisclosures((prev) =>
        prev.map((d) =>
          d.id === disclosureId
            ? {
                ...d,
                approvalStatus: 'APPROVED_PUBLISHED',
                approvedBy: approverName,
                approvedAt: today,
                version: nextVersion,
              }
            : d
        )
      );

      // Explicitly does NOT modify any indicator or inflate GRI!
      recordPlatformEvent({
        dedupeKey: `trust-pub-${disclosureId}-${nextVersion}`,
        eventType: 'TrustDisclosureApproved',
        originatingModule: 'TRUST',
        actor: approverName,
        title: `Trust Disclosure Approved & Published — ${target.title}`,
        description: `Version ${nextVersion} published (${target.provenance.replace(/_/g, ' ')}). External publication strictly does not increase organizational GRI score.`,
        triggeredRecalculation: false,
        gatesReevaluated: false,
      });
    },
    [trustDisclosures, recordPlatformEvent]
  );

  // ============================================================================
  // GOVERNANCE DOMAIN MATURITY UPDATE (Grimsky Govern -> Institutional Maturity D5)
  // ============================================================================
  const updateGovernanceDomainLevel = useCallback(
    (
      domainId: string,
      newLevel: GovernanceMaturityLevel,
      ownerName: string,
      evidenceSummary: string
    ) => {
      const updatedDomains = governanceDomains.map((d) =>
        d.id === domainId
          ? {
              ...d,
              level: newLevel,
              ownerName,
              evidenceSummary,
              lastReviewedDate: new Date().toISOString().slice(0, 10),
            }
          : d
      );
      setGovernanceDomains(updatedDomains);

      const changedDomain = updatedDomains.find((d) => d.id === domainId);
      if (!changedDomain) return;

      // Recalculate linked D5 indicator average from its constituent governance domains
      const linkedDomains = updatedDomains.filter(
        (d) => d.linkedIndicatorId === changedDomain.linkedIndicatorId
      );
      const avgLevel = Math.round(
        linkedDomains.reduce((sum, d) => sum + d.level, 0) / (linkedDomains.length || 1)
      );

      updateActiveAssessment((prev) => ({
        ...prev,
        indicators: prev.indicators.map((ind) =>
          ind.id === changedDomain.linkedIndicatorId
            ? {
                ...ind,
                rawScore: avgLevel,
                assessmentState: 'ADVISOR_REVIEWED',
                advisorObservations: `Reassessed from Grimsky Govern domain "${changedDomain.name}" (Level ${newLevel}/4).`,
                lastReviewedBy: ownerName,
                lastReviewedAt: new Date().toISOString().slice(0, 10),
              }
            : ind
        ),
      }));

      appendObservation({
        originatingModule: 'GOVERN',
        dimensionId: 'INSTITUTIONAL_MATURITY',
        indicatorId: changedDomain.linkedIndicatorId,
        observationType: 'GOVERNANCE_REVIEW',
        resultSummary: `Governance domain "${changedDomain.name}" updated to Level ${newLevel}/4.`,
        suggestedRubricScore: avgLevel,
        verificationStatus: 'GRIMSKY_ADVISOR',
        reviewer: ownerName,
        comments: evidenceSummary,
        convertedToScore: true,
      });

      recordPlatformEvent({
        dedupeKey: `gov-dom-${domainId}-${newLevel}`,
        eventType: 'GovernanceDomainUpdated',
        originatingModule: 'GOVERN',
        actor: ownerName,
        title: `Institutional Maturity Reassessed — ${changedDomain.name} (Level ${newLevel}/4)`,
        description: `Updated institutional governance sustainability indicator (${changedDomain.linkedIndicatorId}) in the central Readiness Engine.`,
        affectedDimensions: ['INSTITUTIONAL_MATURITY'],
        triggeredRecalculation: true,
        gatesReevaluated: false,
      });
    },
    [governanceDomains, updateActiveAssessment, appendObservation, recordPlatformEvent]
  );

  const updateUnifiedActionStatus = useCallback(
    (actionId: string, status: UnifiedRemediationAction['status'], actorName: string) => {
      const target = unifiedActions.find((a) => a.id === actionId);
      setUnifiedActions((prev) =>
        prev.map((a) => (a.id === actionId ? { ...a, status } : a))
      );
      if (target) {
        recordPlatformEvent({
          dedupeKey: `uact-${actionId}-${status}`,
          eventType: 'ControlUpdated',
          originatingModule: target.originatingModules[0] || 'ASSESS',
          actor: actorName,
          title: `Action Status Updated → ${status.replace(/_/g, ' ')}`,
          description: target.title,
          affectedControlCodes: target.linkedControlCodes,
          affectedFrameworks: target.frameworkCodes,
          affectedDimensions: target.dimensionIds,
          triggeredRecalculation: false,
          gatesReevaluated: false,
        });
      }
    },
    [unifiedActions, recordPlatformEvent]
  );

  const updateStakeholderRequestStatus = useCallback(
    (requestId: string, status: StakeholderInfoRequest['status'], actorName: string) => {
      setInfoRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status } : r))
      );
      recordPlatformEvent({
        dedupeKey: `info-req-${requestId}-${status}`,
        eventType: 'TrustDisclosureApproved',
        originatingModule: 'TRUST',
        actor: actorName,
        title: `Stakeholder Information Request ${status.replace(/_/g, ' ')}`,
        description: `Request ${requestId} reviewed in Grimsky Trust.`,
        triggeredRecalculation: false,
        gatesReevaluated: false,
      });
    },
    [recordPlatformEvent]
  );

  const resetScenarios = useCallback(() => {
    setScenarios(buildDemonstrationScenarios());
    setMethodologyConfig(DEFAULT_METHODOLOGY_CONFIG);
    setMethodologyChangeLog(INITIAL_METHODOLOGY_CHANGELOG);
    setPolicies(INITIAL_POLICIES);
    setGovernanceDomains(INITIAL_GOVERNANCE_DOMAINS);
    setVendors(INITIAL_VENDORS);
    setObligations(INITIAL_OBLIGATIONS);
    setTrustDisclosures(INITIAL_TRUST_DISCLOSURES);
    setInfoRequests(INITIAL_INFO_REQUESTS);
    setEvidenceRequests(INITIAL_EVIDENCE_REQUESTS);
    setObservations(INITIAL_OBSERVATIONS);
    setEvents(INITIAL_EVENTS);
    setUnifiedActions(INITIAL_UNIFIED_ACTIONS);
  }, []);

  const reinitializeForOrganization = useCallback(
    (orgId: string, orgName: string, orgSlug: string) => {
      if (!isDemoMode) {
        // In LIVE_SUPABASE mode, never inject demonstration scenario scores into a live workspace
        setActiveScope('ENTERPRISE');
        return;
      }
      const fresh = buildDemonstrationScenarios();
      const orgScopedScenarios: Record<string, GramAssessmentRecord> = {};
      Object.entries(fresh).forEach(([key, rec]) => {
        orgScopedScenarios[key] = {
          ...rec,
          organizationId: orgId,
          organizationName: orgName,
          organizationSlug: orgSlug,
        };
      });
      setScenarios(orgScopedScenarios);
      setActiveScope('ENTERPRISE');
      setPolicies(INITIAL_POLICIES);
      setGovernanceDomains(INITIAL_GOVERNANCE_DOMAINS);
      setVendors(INITIAL_VENDORS);
      setObligations(INITIAL_OBLIGATIONS);
      setTrustDisclosures(INITIAL_TRUST_DISCLOSURES);
      setInfoRequests(INITIAL_INFO_REQUESTS);
      setEvidenceRequests(INITIAL_EVIDENCE_REQUESTS);
      setObservations(INITIAL_OBSERVATIONS);
      setEvents(INITIAL_EVENTS);
      setUnifiedActions(INITIAL_UNIFIED_ACTIONS);
    },
    [isDemoMode]
  );

  const evaluation = useMemo(
    () => evaluateGramAssessment(activeAssessment, methodologyConfig, activeScope),
    [activeAssessment, methodologyConfig, activeScope]
  );

  const enterpriseEvaluation = useMemo(
    () => evaluateGramAssessment(activeAssessment, methodologyConfig, 'ENTERPRISE'),
    [activeAssessment, methodologyConfig]
  );

  return (
    <GramAssessmentContext.Provider
      value={{
        dataSourceMode,
        isDemoFixtureData: isDemoMode,
        scenarios: isDemoMode ? scenarios : { LIVE_PENDING: liveEmptyAssessment },
        activeScenarioKey: isDemoMode ? activeScenarioKey : 'LIVE_PENDING',
        switchScenario,
        activeAssessment,
        activeScope,
        setActiveScope,
        methodologyConfig,
        methodologyChangeLog,
        evaluation,
        enterpriseEvaluation,
        policies: isDemoMode ? policies : [],
        committees: isDemoMode ? committees : [],
        trainingRequirements: isDemoMode ? trainingRequirements : [],
        governanceDomains: isDemoMode ? governanceDomains : [],
        vendors: isDemoMode ? vendors : [],
        obligations: isDemoMode ? obligations : [],
        trustDisclosures: isDemoMode ? trustDisclosures : [],
        certifications: isDemoMode ? certifications : [],
        infoRequests: isDemoMode ? infoRequests : [],
        evidenceRequests: isDemoMode ? evidenceRequests : [],
        observations: isDemoMode ? observations : [],
        events: isDemoMode ? events : [],
        unifiedActions: isDemoMode ? unifiedActions : [],
        updateClientSelfAssessment,
        advisorAdjustIndicator,
        updateIndicatorCriticality,
        requestApplicabilityExclusion,
        reviewApplicabilityExclusion,
        verifyEvidenceArtifact,
        uploadEvidenceToIndicator,
        updateTestingRecord,
        updateReadinessGate,
        updateRiskEntry,
        updateRiskIdentificationAdequacy,
        finalizeAdvisorSignOff,
        updateMethodologyWeights,
        approvePolicyWorkflow,
        recordCriticalTestFailureWorkflow,
        completeVendorAssessmentWorkflow,
        expireEvidenceWorkflow,
        introduceRegulatoryChangeWorkflow,
        approveTrustDisclosureWorkflow,
        updateGovernanceDomainLevel,
        updateUnifiedActionStatus,
        updateStakeholderRequestStatus,
        resetScenarios,
        reinitializeForOrganization,
      }}
    >
      {children}
    </GramAssessmentContext.Provider>
  );
};

export function useGramAssessment() {
  const ctx = useContext(GramAssessmentContext);
  if (!ctx) {
    throw new Error('useGramAssessment must be used within GramAssessmentProvider');
  }
  return ctx;
}
