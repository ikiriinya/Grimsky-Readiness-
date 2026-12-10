// ==============================================================================
// GRIMSKY READINESS — Centralized Platform Architecture & Repository API Routes
// Founder & Lead Architect: Caroline Ikiriinya
//
// Exposes typed, authenticated, organization-scoped v1 REST endpoints for:
// - Three-Tier Administrative Boundaries & Environment Policy
// - Global Knowledge Registry (frameworks, obligations, controls, methodologies)
// - Centralized Business Rules Registry (all 16 rules)
// - Idempotent Workflow Engine & Remediation Tasks
// - Common Approval Infrastructure (9 states + Separation of Duties + Concurrency)
// - Immutable Historical Assessment Snapshots
// - Unified Notifications (in-app + email queue metadata, confidential-safe)
// - Shared Document/Evidence Architecture & Data Governance
// - Centralized Commercial Catalog & Append-Only Audit Events
// ==============================================================================

import { Router, Response } from 'express';
import { z } from 'zod';
import {
  GrimskyAuthenticatedRequest,
  requireAuthenticated,
  requirePermission,
} from '../middleware/authMiddleware';
import {
  ADMINISTRATIVE_BOUNDARIES,
  deriveAdministrativeTier,
} from '../config/rbacPolicy';
import {
  COMMERCIAL_PLAN_CATALOG,
  resolveCommercialModuleEntitlements,
} from '../config/commercialConfig';
import {
  JURISDICTIONS_REGISTRY,
  REGULATORY_AUTHORITIES_REGISTRY,
  SUPPORTED_CURRENCIES,
  INDUSTRY_CLASSIFICATIONS,
  ASSESSMENT_PERIOD_TEMPLATES,
} from '../config/internationalConfig';
import { globalKnowledgeRegistry } from './globalKnowledgeRegistry';
import { BUSINESS_RULES_REGISTRY } from './businessRulesRegistry';
import { workflowEngine } from './workflowEngine';
import { approvalAndVersioningService } from './approvalAndVersioningService';
import {
  ACTUAL_INFRASTRUCTURE_REGION,
  dataGovernanceAndDocumentsService,
} from './dataGovernanceAndDocumentsService';
import { masterDataRegistry } from './masterDataRegistry';
import { organizationalLifecycleService } from './organizationalLifecycleService';
import {
  RECORD_LIFECYCLE_DEFINITIONS,
  validateRecordLifecycleTransition,
  LifecycleEntityType,
} from '../config/recordLifecyclePolicy';
import { enterpriseConfigRegistry } from '../config/enterpriseConfigRegistry';
import { assessmentScopeService } from './assessmentScopeService';
import { sharedReportingService, SharedReportType } from './sharedReportingService';
import { externalIntegrationArchitecture } from './externalIntegrationArchitecture';
import {
  DeploymentEnvironment,
  EnvironmentPolicy,
  StandardApiResponse,
} from '../types/platformArchitecture';
import { guardLiveSupabaseNotConfigured } from '../repositories/repositoryContracts';

const DispatchWorkflowEventSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(160),
  eventType: z.enum([
    'REGULATORY_AMENDMENT_PUBLISHED',
    'CONTROL_IMPLEMENTATION_CHANGED',
    'CRITICAL_CONTROL_FAILED',
    'EVIDENCE_EXPIRED',
    'EVIDENCE_REJECTED',
    'POLICY_APPROVED',
    'POLICY_AMENDED',
    'EMPLOYEE_ONBOARDED',
    'EMPLOYEE_DEPARTED',
    'RISK_ESCALATED',
    'RISK_ACCEPTED',
    'ADVISOR_ASSIGNED',
    'ADVISOR_REVOKED',
    'AUDITOR_ACCESS_EXPIRED',
    'SUBSCRIPTION_CHANGED',
    'ASSESSMENT_APPROVED',
    'READINESS_GATE_FAILED',
    'TRUST_DISCLOSURE_INVALIDATED',
  ]),
  sourceModule: z.enum(['ASSESS', 'RISK', 'GOVERN', 'ASSURANCE', 'TRUST', 'PLATFORM', 'IAM', 'COMMERCIAL']),
  sourceEntityType: z.string().trim().min(2).max(80),
  sourceEntityId: z.string().trim().min(1).max(120),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
});

const SubmitApprovalSchema = z.object({
  entityCategory: z.enum([
    'REGULATORY_CHANGE',
    'EVIDENCE_VERIFICATION',
    'POLICY_APPROVAL',
    'RISK_ACCEPTANCE',
    'ASSESSMENT_VALIDATION',
    'TRUST_DISCLOSURE',
    'METHODOLOGY_CHANGE',
  ]),
  entityId: z.string().trim().min(1).max(120),
  entityTitle: z.string().trim().min(3).max(200),
  entityVersion: z.number().int().min(1).default(1),
});

const DecideApprovalSchema = z.object({
  decision: z.enum([
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'RETURNED_FOR_CORRECTION',
    'EFFECTIVE',
    'SUPERSEDED',
    'ARCHIVED',
  ]),
  expectedRecordVersion: z.number().int().min(1).optional(),
  criteriaEvaluated: z.array(z.string().trim().min(2).max(200)).default([]),
  justification: z.string().trim().min(5).max(1000),
});

const CreateSnapshotSchema = z.object({
  assessmentId: z.string().trim().min(1).max(120),
  assessmentTitle: z.string().trim().min(3).max(200),
  methodologyVersion: z.string().trim().min(2).max(60),
  frameworkVersions: z.record(z.string(), z.string()),
  obligationVersionHashes: z.array(z.string()).default([]),
  evidenceVersionIds: z.array(z.string()).default([]),
  scopeSummary: z.string().trim().min(3).max(500),
  readinessScore: z.number().min(0).max(100),
  readinessBand: z.string().trim().min(2).max(64),
  passedGatesCount: z.number().int().min(0),
  failedGatesCount: z.number().int().min(0),
});

const VerifyDocumentSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  justification: z.string().trim().min(5).max(800),
});

const UpdateDataGovernanceSchema = z.object({
  defaultClassification: z
    .enum(['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED_CLIENT_DATA'])
    .optional(),
  retentionPolicyDays: z.number().int().min(90).max(3650).optional(),
  legalHoldActive: z.boolean().optional(),
  legalHoldReason: z.string().trim().max(400).nullable().optional(),
  requestedContractualResidency: z.string().trim().min(2).max(160).optional(),
  offboardingRetentionGraceDays: z.number().int().min(30).max(365).optional(),
});

function sendOk<T>(
  res: Response,
  data: T,
  meta?: Omit<NonNullable<StandardApiResponse<T>['meta']>, 'timestamp'>,
  statusCode: number = 200
) {
  const envelope: StandardApiResponse<T> = {
    success: true,
    apiVersion: 'v1',
    data,
    meta: {
      ...meta,
      timestamp: new Date().toISOString(),
    },
  };
  return res.status(statusCode).json(envelope);
}

function sendErr(res: Response, statusCode: number, code: string, message: string, details?: unknown) {
  const envelope: StandardApiResponse<never> = {
    success: false,
    apiVersion: 'v1',
    error: { code, message, details },
    meta: { timestamp: new Date().toISOString() },
  };
  return res.status(statusCode).json(envelope);
}

export function resolveRuntimeEnvironmentPolicy(): EnvironmentPolicy {
  const rawEnv = (process.env.GRIMSKY_ENV || process.env.NODE_ENV || 'development').toLowerCase();
  const hasSupabaseUrl = Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);

  let environment: DeploymentEnvironment = 'LOCAL_DEMO';
  if (rawEnv === 'production') {
    environment = 'PRODUCTION';
  } else if (rawEnv === 'staging') {
    environment = 'STAGING';
  } else if (hasSupabaseUrl) {
    environment = 'DB_CONNECTED_DEV';
  }

  return {
    environment,
    allowDemoFallback: environment === 'LOCAL_DEMO' || (environment === 'DB_CONNECTED_DEV' && process.env.ALLOW_DEMO_MODE === 'true'),
    allowSeedDataInjection: environment === 'LOCAL_DEMO',
    requireLiveSupabaseAuth: environment === 'STAGING' || environment === 'PRODUCTION',
    requireCustomSmtp: environment === 'PRODUCTION',
    actualInfrastructureRegion: ACTUAL_INFRASTRUCTURE_REGION,
    actualHostingProvider: 'Google Cloud Run / Supabase PostgreSQL (us-west-2)',
  };
}

export function createPlatformCoreRouter(): Router {
  const router = Router();

  // 1. Administrative Hierarchy & Environment Policy
  router.get('/admin-boundaries', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    const callerTier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });
    return sendOk(
      res,
      {
        callerTier,
        boundaries: ADMINISTRATIVE_BOUNDARIES,
        environmentPolicy: resolveRuntimeEnvironmentPolicy(),
      },
      {
        organizationId: auth.organizationId,
        adapterMode: auth.authMode === 'LIVE_SUPABASE' ? 'LIVE_SUPABASE' : 'DEVELOPMENT_PREVIEW',
      }
    );
  });

  // 2. Centralized Global Knowledge Registry (Read for authenticated; Amend for Global Admin + MFA)
  router.get('/knowledge', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    return sendOk(res, globalKnowledgeRegistry.getSnapshot(), {
      organizationId: auth.organizationId,
      adapterMode: auth.authMode === 'LIVE_SUPABASE' ? 'LIVE_SUPABASE' : 'DEVELOPMENT_PREVIEW',
    });
  });

  router.post(
    '/knowledge/obligations/:id/amend',
    requirePermission('platform.admin', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      if (
        guardLiveSupabaseNotConfigured(req, res, {
          domain: 'global_knowledge_registry',
          requiredMigrations: ['20261209050000_002_global_knowledge_and_master_data.sql'],
        })
      ) {
        return;
      }
      const auth = req.grimskyAuth!;
      if (!auth.isPlatformAdmin) {
        return sendErr(
          res,
          403,
          'GLOBAL_ADMIN_REQUIRED',
          'Only Grimsky Global Administration may publish amendments to the Global Knowledge Registry.'
        );
      }
      const schema = z.object({
        newSemanticVersion: z.string().trim().min(3).max(40),
        changeSummary: z.string().trim().min(5).max(500),
        updatedSummary: z.string().trim().max(1000).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return sendErr(res, 400, 'INVALID_AMENDMENT', 'Invalid obligation amendment payload.', parsed.error.flatten());
      }

      try {
        const result = globalKnowledgeRegistry.publishObligationAmendment({
          obligationId: req.params.id,
          newSemanticVersion: parsed.data.newSemanticVersion,
          changeSummary: parsed.data.changeSummary,
          updatedSummary: parsed.data.updatedSummary,
          authoredBy: auth.fullName,
          approvedBy: auth.fullName,
        });

        // Trigger BR-001 review workflow for active org without overwriting historical snapshots
        if (auth.organizationId) {
          workflowEngine.processEvent(
            {
              eventId: `evt-reg-${Date.now()}`,
              idempotencyKey: `reg-amend:${result.newVersion.id}`,
              eventType: 'REGULATORY_AMENDMENT_PUBLISHED',
              actorUserId: auth.userProfileId || auth.authUserId,
              actorEmail: auth.email,
              actorRole: 'PLATFORM_ADMIN',
              organizationId: auth.organizationId,
              sourceModule: 'PLATFORM',
              sourceEntityType: 'GlobalObligationVersion',
              sourceEntityId: result.newVersion.id,
              payload: { semanticVersion: result.newVersion.version.semanticVersion },
              occurredAt: new Date().toISOString(),
            },
            'GRIMSKY_GLOBAL_ADMIN'
          );
        }

        return sendOk(res, result, { organizationId: null }, 201);
      } catch (err) {
        return sendErr(res, 404, 'OBLIGATION_NOT_FOUND', err instanceof Error ? err.message : 'Not found');
      }
    }
  );

  // 3. Centralized Business Rules Registry
  router.get('/business-rules', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    return sendOk(
      res,
      {
        totalRules: BUSINESS_RULES_REGISTRY.length,
        clientModifiable: false,
        rules: BUSINESS_RULES_REGISTRY,
      },
      { total: BUSINESS_RULES_REGISTRY.length }
    );
  });

  // 4. Workflow Engine (Events & Idempotent Remediation Tasks)
  router.get('/workflows', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'workflow_engine',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const tasks = workflowEngine.listTasksForOrg(orgId);
    const events = workflowEngine.listRecentEvents(orgId);
    return sendOk(
      res,
      {
        adapterMode: 'ISOLATED_DEMO_IN_MEMORY_ADAPTER',
        tasks,
        recentEvents: events,
      },
      { organizationId: orgId, total: tasks.length }
    );
  });

  router.post(
    '/workflows/events',
    requireAuthenticated,
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      if (
        guardLiveSupabaseNotConfigured(req, res, {
          domain: 'workflow_engine',
          requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
        })
      ) {
        return;
      }
      const auth = req.grimskyAuth!;
      if (auth.legacyRole === 'VIEWER' || auth.legacyRole === 'AUDITOR') {
        return sendErr(
          res,
          403,
          'FORBIDDEN_WORKFLOW_DISPATCH',
          'Read-only and external auditor roles cannot dispatch operational workflow events.'
        );
      }
      const parsed = DispatchWorkflowEventSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendErr(res, 400, 'INVALID_WORKFLOW_EVENT', 'Invalid workflow event payload.', parsed.error.flatten());
      }

      const orgId = auth.organizationId;
      const tier = deriveAdministrativeTier({
        isPlatformAdmin: auth.isPlatformAdmin,
        isGrimskyAdvisor: auth.isGrimskyAdvisor,
        userCategory: auth.userCategory,
      });

      const result = workflowEngine.processEvent(
        {
          eventId: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          idempotencyKey: `${orgId}:${parsed.data.idempotencyKey}`,
          eventType: parsed.data.eventType,
          actorUserId: auth.userProfileId || auth.authUserId,
          actorEmail: auth.email,
          actorRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
          organizationId: orgId,
          sourceModule: parsed.data.sourceModule,
          sourceEntityType: parsed.data.sourceEntityType,
          sourceEntityId: parsed.data.sourceEntityId,
          payload: parsed.data.payload,
          occurredAt: new Date().toISOString(),
        },
        tier
      );

      return sendOk(res, result, { organizationId: orgId }, result.deduplicated ? 200 : 201);
    }
  );

  // 5. Common Approval Infrastructure (9 States + Separation of Duties + Optimistic Concurrency)
  router.get('/approvals', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'approval_requests',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const records = approvalAndVersioningService.listApprovals({
      organizationId: auth.organizationId,
      isGlobalAdmin: auth.isPlatformAdmin,
    });
    return sendOk(res, { approvals: records }, { organizationId: auth.organizationId, total: records.length });
  });

  router.post('/approvals', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'approval_requests',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    if (auth.legacyRole === 'VIEWER' || auth.legacyRole === 'AUDITOR') {
      return sendErr(res, 403, 'FORBIDDEN_APPROVAL_SUBMIT', 'Read-only roles cannot submit approval requests.');
    }
    const parsed = SubmitApprovalSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_APPROVAL_REQUEST', 'Invalid approval submission.', parsed.error.flatten());
    }
    const record = approvalAndVersioningService.submitForApproval({
      organizationId:
        parsed.data.entityCategory === 'REGULATORY_CHANGE' ||
        parsed.data.entityCategory === 'METHODOLOGY_CHANGE'
          ? null
          : auth.organizationId,
      entityCategory: parsed.data.entityCategory,
      entityId: parsed.data.entityId,
      entityTitle: parsed.data.entityTitle,
      entityVersion: parsed.data.entityVersion,
      submittedByUserId: auth.userProfileId || auth.authUserId,
      submittedByEmail: auth.email,
    });
    return sendOk(res, { approval: record }, { organizationId: record.organizationId }, 201);
  });

  router.post('/approvals/:id/decide', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'approval_requests',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const parsed = DecideApprovalSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_APPROVAL_DECISION', 'Invalid decision payload.', parsed.error.flatten());
    }
    const tier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });
    const decision = approvalAndVersioningService.decideApproval({
      approvalId: req.params.id,
      expectedRecordVersion: parsed.data.expectedRecordVersion,
      decision: parsed.data.decision,
      reviewerUserId: auth.userProfileId || auth.authUserId,
      reviewerEmail: auth.email,
      reviewerRole: auth.isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
      reviewerTier: tier,
      criteriaEvaluated: parsed.data.criteriaEvaluated,
      justification: parsed.data.justification,
    });

    if (!decision.ok) {
      return sendErr(res, decision.status, decision.code, decision.message);
    }

    workflowEngine.recordAuditEvent({
      domain: 'ASSESSMENT_FINDINGS',
      eventType: `APPROVAL_${decision.record.status}`,
      actorUserId: auth.userProfileId || auth.authUserId,
      actorEmail: auth.email,
      actorRole: auth.effectiveRole,
      actorTier: tier,
      organizationId: decision.record.organizationId,
      entityType: decision.record.entityCategory,
      entityId: decision.record.entityId,
      changesSummary: `Approval ${decision.record.id} transitioned to ${decision.record.status} (v${decision.record.recordVersion}).`,
      reason: parsed.data.justification,
    });

    return sendOk(res, { approval: decision.record }, { organizationId: decision.record.organizationId });
  });

  // 6. Immutable Assessment Snapshots
  router.get('/snapshots', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'assessment_snapshots',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const snapshots = approvalAndVersioningService.listAssessmentSnapshots(orgId);
    return sendOk(res, { snapshots }, { organizationId: orgId, total: snapshots.length });
  });

  router.post('/snapshots', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'assessment_snapshots',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    if (auth.legacyRole !== 'OWNER' && !auth.isPlatformAdmin && !auth.isGrimskyAdvisor) {
      return sendErr(
        res,
        403,
        'SNAPSHOT_APPROVER_REQUIRED',
        'Only an authorized Organization Owner or Grimsky Advisor may lock an immutable assessment snapshot.'
      );
    }
    const parsed = CreateSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_SNAPSHOT', 'Invalid assessment snapshot payload.', parsed.error.flatten());
    }
    const orgId = auth.organizationId;
    const snapshot = approvalAndVersioningService.createImmutableAssessmentSnapshot({
      ...parsed.data,
      organizationId: orgId,
      approvedByUserId: auth.userProfileId || auth.authUserId,
      approvedByEmail: auth.email,
    });
    return sendOk(res, { snapshot }, { organizationId: orgId }, 201);
  });

  // 7. Unified Notifications (Redacted Confidential-Safe Summaries)
  router.get('/notifications', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'notifications',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const notifications = workflowEngine.listNotificationsForOrg({
      organizationId: orgId,
      recipientRole: auth.effectiveRole,
      isGlobalAdmin: auth.isPlatformAdmin,
    });
    return sendOk(
      res,
      {
        unreadCount: notifications.filter((n) => n.readStatus === 'UNREAD').length,
        notifications,
      },
      { organizationId: orgId, total: notifications.length }
    );
  });

  router.post('/notifications/:id/read', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'notifications',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const updated = workflowEngine.markNotificationRead(req.params.id, orgId);
    if (!updated) {
      return sendErr(res, 404, 'NOTIFICATION_NOT_FOUND', 'Notification not found in authorized organization.');
    }
    return sendOk(res, { notification: updated }, { organizationId: orgId });
  });

  // 8. Shared Document/Evidence & Data Governance
  router.get('/documents', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'shared_documents',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const tier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });
    const breakGlassTicket =
      typeof req.headers['x-break-glass-ticket'] === 'string'
        ? req.headers['x-break-glass-ticket']
        : null;

    const result = dataGovernanceAndDocumentsService.listDocumentsAuthorized({
      organizationId: orgId,
      tier,
      hasActiveOrgMembership: auth.authorizedOrganizationIds.includes(orgId),
      hasFormalAdvisorAssignment: auth.isGrimskyAdvisor && auth.authorizedOrganizationIds.includes(orgId),
      hasActiveAuditorEngagementScope: auth.userCategory === 'EXTERNAL_AUDITOR',
      auditedBreakGlassTicketId: breakGlassTicket,
    });

    if (!result.ok) {
      return sendErr(res, result.status, 'CONFIDENTIAL_DOCUMENT_ACCESS_DENIED', result.reason);
    }

    return sendOk(res, { documents: result.documents }, { organizationId: orgId, total: result.documents.length });
  });

  router.post('/documents/:id/verify', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'shared_documents',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    if (auth.legacyRole === 'VIEWER' || auth.legacyRole === 'AUDITOR') {
      return sendErr(res, 403, 'FORBIDDEN_VERIFICATION', 'External auditors and viewers cannot verify evidence.');
    }
    const parsed = VerifyDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_VERIFICATION', 'Invalid verification decision.', parsed.error.flatten());
    }
    const orgId = auth.organizationId;
    const tier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });

    const outcome = dataGovernanceAndDocumentsService.verifyDocumentIndependently({
      documentId: req.params.id,
      organizationId: orgId,
      reviewerUserId: auth.userProfileId || auth.authUserId,
      reviewerEmail: auth.email,
      reviewerRole: auth.effectiveRole,
      reviewerTier: tier,
      decision: parsed.data.decision,
      justification: parsed.data.justification,
    });

    if (!outcome.ok) {
      return sendErr(res, outcome.status, outcome.code, outcome.message);
    }
    return sendOk(res, { document: outcome.document }, { organizationId: orgId });
  });

  router.get('/data-governance', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'data_governance_profiles',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    return sendOk(
      res,
      {
        profile: dataGovernanceAndDocumentsService.getGovernanceProfile(orgId),
        internationalConfig: {
          jurisdictions: JURISDICTIONS_REGISTRY,
          authorities: REGULATORY_AUTHORITIES_REGISTRY,
          currencies: SUPPORTED_CURRENCIES,
          industries: INDUSTRY_CLASSIFICATIONS,
          assessmentPeriods: ASSESSMENT_PERIOD_TEMPLATES,
        },
      },
      { organizationId: orgId }
    );
  });

  router.patch(
    '/data-governance',
    requirePermission('organization.update', { requireMfa: true }),
    (req: GrimskyAuthenticatedRequest, res: Response) => {
      if (
        guardLiveSupabaseNotConfigured(req, res, {
          domain: 'data_governance_profiles',
          requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
        })
      ) {
        return;
      }
      const auth = req.grimskyAuth!;
      const parsed = UpdateDataGovernanceSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendErr(res, 400, 'INVALID_GOVERNANCE_PATCH', 'Invalid governance update.', parsed.error.flatten());
      }
      const orgId = auth.organizationId;
      const updated = dataGovernanceAndDocumentsService.updateGovernanceProfile(orgId, parsed.data);
      workflowEngine.recordAuditEvent({
        domain: 'DATA_GOVERNANCE',
        eventType: 'DATA_GOVERNANCE_UPDATED',
        actorUserId: auth.userProfileId || auth.authUserId,
        actorEmail: auth.email,
        actorRole: auth.effectiveRole,
        actorTier: deriveAdministrativeTier({
          isPlatformAdmin: auth.isPlatformAdmin,
          isGrimskyAdvisor: auth.isGrimskyAdvisor,
          userCategory: auth.userCategory,
        }),
        organizationId: orgId,
        entityType: 'DataGovernanceProfile',
        entityId: orgId,
        changesSummary: `Updated retention (${updated.retentionPolicyDays}d), legalHold=${updated.legalHoldActive}, requestedResidency=${updated.requestedContractualResidency}.`,
      });
      return sendOk(res, { profile: updated }, { organizationId: orgId });
    }
  );

  // 9. Centralized Commercial Configuration & Entitlements
  router.get('/commercial', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    const planCode = typeof req.query.plan === 'string' ? req.query.plan : 'ENTERPRISE_ANNUAL';
    const resolved = resolveCommercialModuleEntitlements({
      planCode,
      subscriptionStatus: 'ACTIVE',
    });
    return sendOk(
      res,
      {
        plans: COMMERCIAL_PLAN_CATALOG,
        resolvedEntitlements: resolved,
        commercialMutationTier: 'GRIMSKY_GLOBAL_ADMIN',
      },
      { organizationId: auth.organizationId }
    );
  });

  // 10. Append-Only Platform Audit Events
  router.get('/audit-events', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'platform_audit_events',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    if (auth.legacyRole === 'AUDITOR') {
      return sendErr(res, 403, 'AUDITOR_AUDIT_LOG_RESTRICTED', 'External auditors cannot inspect internal tenant audit streams.');
    }
    const events = workflowEngine.listAuditEvents({
      organizationId: auth.organizationId,
      isGlobalAdmin: auth.isPlatformAdmin,
    });
    return sendOk(res, { events }, { organizationId: auth.organizationId, total: events.length });
  });

  // 11. Authoritative Master Data Catalog (18 Domains)
  router.get('/master-data', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    return sendOk(res, masterDataRegistry.getMasterCatalogSnapshot(), {
      organizationId: auth.organizationId,
    });
  });

  // 12. Organizational & Record Lifecycle Policies
  router.get('/lifecycles', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'organization_lifecycle',
        requiredMigrations: ['20261209024800_001_organizational_identity.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    return sendOk(
      res,
      {
        organizationRecord: organizationalLifecycleService.getRecord(orgId),
        organizationalPolicies: organizationalLifecycleService.getLifecyclePolicies(),
        recordLifecycleDefinitions: RECORD_LIFECYCLE_DEFINITIONS,
      },
      { organizationId: orgId }
    );
  });

  router.post('/lifecycles/validate-transition', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    const schema = z.object({
      entityType: z.string().min(2),
      fromStatus: z.string().min(2),
      toStatus: z.string().min(2),
      approvalSatisfied: z.boolean().default(false),
      sameActorAsSubmitter: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_TRANSITION_CHECK', 'Invalid transition payload.', parsed.error.flatten());
    }
    if (!(parsed.data.entityType in RECORD_LIFECYCLE_DEFINITIONS)) {
      return sendErr(res, 400, 'UNKNOWN_ENTITY_TYPE', 'Unsupported lifecycle entity type.');
    }
    const check = validateRecordLifecycleTransition({
      entityType: parsed.data.entityType as LifecycleEntityType,
      fromStatus: parsed.data.fromStatus,
      toStatus: parsed.data.toStatus,
      callerPermissions: auth.permissions,
      approvalSatisfied: parsed.data.approvalSatisfied,
      sameActorAsSubmitter: parsed.data.sameActorAsSubmitter,
    });
    if (!check.allowed) {
      return sendErr(res, check.status, check.code, check.message);
    }
    return sendOk(res, { permitted: true, rule: check.rule }, { organizationId: auth.organizationId });
  });

  // 13. Enterprise Configuration Domains (13 Domains)
  router.get('/enterprise-config', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    return sendOk(
      res,
      {
        domains: enterpriseConfigRegistry.listDomains(),
        changeLog: enterpriseConfigRegistry.getChangeLog(),
      },
      { organizationId: auth.organizationId }
    );
  });

  // 14. Multi-Scope GRAM Assessments & Safe Aggregation
  router.get('/assessment-scopes', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'assessment_instances',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const assessments = assessmentScopeService.listAssessmentsForOrg(orgId);
    return sendOk(res, { assessments }, { organizationId: orgId, total: assessments.length });
  });

  router.post('/assessment-scopes/aggregate', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'assessment_instances',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const schema = z.object({
      assessmentIds: z.array(z.string().min(1)).min(2),
      aggregationMethod: z.enum([
        'NONE',
        'WEIGHTED_CONTROL_DEDUPLICATED',
        'MINIMUM_READINESS_CONSERVATIVE',
        'EXPLICIT_SUBSIDIARY_ROLLUP',
      ]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_AGGREGATION_REQUEST', 'Invalid aggregation payload.', parsed.error.flatten());
    }
    const result = assessmentScopeService.aggregateAssessmentsSafely({
      organizationId: orgId,
      assessmentIds: parsed.data.assessmentIds,
      aggregationMethod: parsed.data.aggregationMethod,
    });
    if (!result.ok) {
      return sendErr(res, result.status, result.code, result.message);
    }
    return sendOk(res, result, { organizationId: orgId });
  });

  // 15. Shared Enterprise Reporting (14 Standardized Report Templates)
  router.get('/reports/catalog', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    return sendOk(
      res,
      { templates: sharedReportingService.listCatalog() },
      { organizationId: auth.organizationId, total: sharedReportingService.listCatalog().length }
    );
  });

  router.post('/reports/generate', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'enterprise_reports',
        requiredMigrations: [
          '20261209060000_003_assessments_controls_and_readiness_engine.sql',
          '20261209080000_005_risks_governance_workforce_and_trust.sql',
        ],
      })
    ) {
      return;
    }
    const auth = req.grimskyAuth!;
    const orgId = auth.organizationId;
    const schema = z.object({
      reportType: z.enum([
        'EXECUTIVE_READINESS',
        'FRAMEWORK_COVERAGE',
        'REGULATORY_OBLIGATION_COVERAGE',
        'CONTROL_EFFECTIVENESS',
        'RISK_EXPOSURE',
        'EVIDENCE_ASSURANCE',
        'GOVERNANCE_MATURITY',
        'WORKFORCE_COMPLIANCE',
        'AUDIT_FINDINGS',
        'REMEDIATION_PERFORMANCE',
        'HISTORICAL_READINESS_TRENDS',
        'ADVISOR_PORTFOLIO_PERFORMANCE',
        'APPROVED_TRUST_DISCLOSURES',
        'COMMERCIAL_AND_PLATFORM_OPERATIONS',
      ]),
      assessmentScopeId: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return sendErr(res, 400, 'INVALID_REPORT_REQUEST', 'Invalid report request.', parsed.error.flatten());
    }
    const tier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });
    const generated = sharedReportingService.generateReport({
      reportType: parsed.data.reportType as SharedReportType,
      organizationId: orgId,
      assessmentScopeId: parsed.data.assessmentScopeId,
      callerTier: tier,
      callerUserId: auth.userProfileId || auth.authUserId,
      callerEmail: auth.email,
    });
    if (!generated.ok) {
      return sendErr(res, generated.status, generated.code, generated.message);
    }
    return sendOk(res, { report: generated.report }, { organizationId: orgId });
  });

  // 16. External Integration Architecture Contracts (9 Categories — Honest Non-Fabricated Status)
  router.get('/integrations/contracts', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    const contracts = externalIntegrationArchitecture.listContracts();
    return sendOk(res, { contracts }, { organizationId: auth.organizationId, total: contracts.length });
  });

  return router;
}
