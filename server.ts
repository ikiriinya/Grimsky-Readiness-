// ==============================================================================
// GRIMSKY READINESS — Enterprise Full-Stack Server & REST API Routes
// Founder & Lead Architect: Caroline Ikiriinya
// Framework: Node.js / Express with Vite Middlewares, Zod & Supabase RLS
// ==============================================================================

import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  readAndValidateSupabaseEnv,
  runSupabaseConnectionDiagnostics,
} from './src/services/supabaseConnectionService';
import {
  AuditorTokenParamSchema,
  CreateAuditorTokenSchema,
  TelemetrySyncSchema,
  BillingPlanUpdateSchema,
  ControlStatusUpdateSchema,
} from './src/schemas/validation';
import {
  evidenceLockerMiddleware,
  AuthenticatedEvidenceRequest,
} from './src/middleware/evidenceLockerMiddleware';
import {
  resolveServerAuthContext,
  requireAuthenticated,
  GrimskyAuthenticatedRequest,
} from './src/middleware/authMiddleware';
import { createIamRouter } from './src/services/iamRoutes';
import { createPlatformCoreRouter } from './src/services/platformCoreRoutes';
import { createExternalAssuranceRouter } from './src/services/externalAssuranceRoutes';
import { safeAiGovernanceService } from './src/services/aiGovernanceService';
import { workflowEngine } from './src/services/workflowEngine';
import { dataGovernanceAndDocumentsService } from './src/services/dataGovernanceAndDocumentsService';
import { deriveAdministrativeTier } from './src/config/rbacPolicy';
import {
  runAwsTelemetryWorker,
  runGitHubTelemetryWorker,
} from './src/workers/telemetryWorker';
import {
  ORGANIZATIONS,
  INITIAL_CONTROLS,
  INITIAL_EVIDENCE,
  INITIAL_TELEMETRY,
  INITIAL_AUDIT_TOKENS,
  INITIAL_RISKS,
  INITIAL_AUDIT_LOGS,
} from './src/data/complianceData';
import {
  DemoOrganizationRepository,
  LivePersistenceUnavailableError,
  SupabaseOrganizationRepository,
  guardLiveSupabaseNotConfigured,
} from './src/repositories/repositoryContracts';
import { isDemoModeEnabled } from './src/middleware/authMiddleware';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON Body Parser
  app.use(express.json({ limit: '50mb' }));

  // In-memory tenant data store for server runtime (seeded from complianceData)
  let serverOrganizations = [...ORGANIZATIONS];
  let serverTokens = [...INITIAL_AUDIT_TOKENS];
  let serverEvidence = [...INITIAL_EVIDENCE];
  let serverControls = [...INITIAL_CONTROLS];
  let serverTelemetry = [...INITIAL_TELEMETRY];
  let serverRisks = [...INITIAL_RISKS];
  let serverAuditLogs = [...INITIAL_AUDIT_LOGS];

  // Mount verified authentication context middleware across all /api/v1 endpoints
  app.use('/api/v1', resolveServerAuthContext);

  // Mount Identity & Access Management (IAM), Invitation & Access Request routes
  app.use('/api/v1', createIamRouter());

  // Mount Pre-Backend Stabilized Platform Core Services (Knowledge, Workflows, Approvals, Documents, Governance)
  app.use('/api/v1/platform', createPlatformCoreRouter());

  // Mount Independent External Assurance & Auditor Portal Services
  app.use('/api/v1/external-assurance', createExternalAssuranceRouter());

  const demoOrgRepo = new DemoOrganizationRepository(serverOrganizations);

  // Helper: Extract verified auth context (NEVER falls back to demo orgs in live mode)
  const getVerifiedAuth = (req: GrimskyAuthenticatedRequest) => {
    const auth = req.grimskyAuth;
    if (!auth || !auth.authenticated) {
      return {
        authenticated: false,
        authMode: 'LIVE_SUPABASE' as const,
        orgId: '',
        role: 'VIEWER' as const,
        perspective: 'STAFF' as const,
        isPlatformAdmin: false,
        email: '',
        fullName: 'Unauthenticated',
      };
    }
    return {
      authenticated: true,
      authMode: auth.authMode,
      orgId: auth.organizationId || '',
      role: auth.legacyRole,
      perspective: auth.perspective,
      isPlatformAdmin: auth.isPlatformAdmin,
      email: auth.email,
      fullName: auth.fullName,
    };
  };

  // ============================================================================
  // SESSION & PROFILE ROUTE
  // ============================================================================
  app.get('/api/v1/session', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth;
    if (!auth || !auth.authenticated) {
      return res.status(401).json({
        success: false,
        error: 'Authentication Required',
        message: 'Sign in with a valid Grimsky Readiness session.',
      });
    }
    const demoOrg =
      auth.authMode === 'ISOLATED_DEMO'
        ? serverOrganizations.find((o) => o.id === auth.organizationId) || serverOrganizations[0]
        : null;

    return res.json({
      success: true,
      authMode: auth.authMode,
      schemaInitialized: auth.schemaInitialized,
      activeUser: {
        id: auth.userProfileId || auth.authUserId,
        authUserId: auth.authUserId,
        email: auth.email,
        fullName: auth.fullName,
        perspective: auth.perspective,
        backendRole: auth.legacyRole,
        effectiveRole: auth.effectiveRole,
        isPlatformAdmin: auth.isPlatformAdmin,
        aal: auth.aal,
        tenantId: demoOrg ? demoOrg.id : auth.organizationId,
        tenantName: demoOrg
          ? demoOrg.name
          : auth.organizationId || 'Unassigned (Pending Authorization / Migration 001)',
      },
      jwtClaims: {
        sub: auth.authUserId,
        role: auth.effectiveRole,
        user_perspective: auth.perspective,
        org_id: demoOrg ? demoOrg.id : auth.organizationId,
        aal: auth.aal,
        aud: auth.authMode === 'LIVE_SUPABASE' ? 'authenticated' : 'demonstration',
      },
    });
  });

  // ============================================================================
  // ORGANIZATIONS ROUTES (AUTHORITATIVE SUPABASE REPO IN LIVE MODE; DEMO FIXTURES IN DEMO MODE)
  // ============================================================================
  app.get('/api/v1/organizations', requireAuthenticated, async (req: GrimskyAuthenticatedRequest, res: Response) => {
    const auth = req.grimskyAuth!;
    try {
      if (auth.authMode === 'ISOLATED_DEMO') {
        const allowedOrgs = await demoOrgRepo.listAuthorizedOrganizations(auth);
        return res.json({
          success: true,
          persistenceMode: 'ISOLATED_DEMO',
          organizations: allowedOrgs,
        });
      }

      if (!req.userSupabaseClient) {
        return res.status(503).json({
          success: false,
          code: 'REPOSITORY_NOT_CONFIGURED',
          error: 'User-scoped Supabase client unavailable.',
        });
      }

      const liveOrgRepo = new SupabaseOrganizationRepository(req.userSupabaseClient);
      const liveOrgs = await liveOrgRepo.listAuthorizedOrganizations(auth);
      return res.json({
        success: true,
        persistenceMode: 'LIVE_SUPABASE',
        organizations: liveOrgs,
      });
    } catch (err: any) {
      if (err instanceof LivePersistenceUnavailableError) {
        return res.status(503).json({
          success: false,
          code: err.code,
          error: 'Database Schema Not Initialized',
          domain: err.domain,
          requiredMigrations: err.requiredMigrations,
          message: err.message,
        });
      }
      return res.status(500).json({
        success: false,
        error: 'Organizations Query Failed',
        message: err?.message || 'Unable to fetch authorized organizations.',
      });
    }
  });

  // ============================================================================
  // CONTROLS & DYNAMIC COMPLIANCE MAPPING ROUTES (AUTHENTICATED & TENANT-SCOPED)
  // ============================================================================
  app.get('/api/v1/controls', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'organization_controls',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const { orgId } = getVerifiedAuth(req);
    const controlsWithCounts = serverControls.map((ctrl) => {
      const count = serverEvidence.filter(
        (e) => e.organizationId === orgId && e.controlId === ctrl.id
      ).length;
      return {
        ...ctrl,
        evidenceCount: count,
      };
    });

    return res.json({
      success: true,
      organizationId: orgId,
      count: controlsWithCounts.length,
      controls: controlsWithCounts,
    });
  });

  app.patch('/api/v1/controls/:id', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'organization_controls',
        requiredMigrations: ['20261209060000_003_assessments_controls_and_readiness_engine.sql'],
      })
    ) {
      return;
    }
    const { role, perspective, orgId, email, fullName } = getVerifiedAuth(req);
    const auth = req.grimskyAuth!;
    const controlId = req.params.id;

    // RBAC: STAFF (Viewer) and AUDITOR cannot mutate controls
    if (role === 'VIEWER' || role === 'AUDITOR') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Users in the '${perspective}' role (${role}) cannot mutate compliance controls. Only Advisor or Client roles have editing privileges.`,
        policyTriggered: 'org_controls_update',
      });
    }

    const parsedBody = ControlStatusUpdateSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid Control Status Update',
        details: parsedBody.error.flatten(),
      });
    }

    const { status } = parsedBody.data;
    const ctrlIndex = serverControls.findIndex((c) => c.id === controlId);

    if (ctrlIndex === -1) {
      return res.status(404).json({ success: false, error: 'Control not found' });
    }

    serverControls[ctrlIndex] = {
      ...serverControls[ctrlIndex],
      ...(status ? { status } : {}),
      lastTestedAt: new Date().toISOString().slice(0, 10),
    };

    const tier = deriveAdministrativeTier({
      isPlatformAdmin: auth.isPlatformAdmin,
      isGrimskyAdvisor: auth.isGrimskyAdvisor,
      userCategory: auth.userCategory,
    });

    // Coordinate cross-module impact through idempotent Workflow Engine
    workflowEngine.processEvent(
      {
        eventId: `evt-ctrl-${Date.now()}`,
        idempotencyKey: `ctrl-status:${orgId}:${controlId}:${status}:${new Date().toISOString().slice(0, 13)}`,
        eventType:
          status === 'NOT_STARTED' && serverControls[ctrlIndex].automatedHealth === 'FAILING'
            ? 'CRITICAL_CONTROL_FAILED'
            : 'CONTROL_IMPLEMENTATION_CHANGED',
        actorUserId: auth.userProfileId || auth.authUserId,
        actorEmail: email,
        actorRole: auth.effectiveRole,
        organizationId: orgId,
        sourceModule: 'ASSESS',
        sourceEntityType: 'OrganizationControl',
        sourceEntityId: controlId,
        payload: { code: serverControls[ctrlIndex].code, status },
        occurredAt: new Date().toISOString(),
      },
      tier
    );

    serverAuditLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorName: fullName || `${perspective} User`,
      actorRole: role as any,
      action: 'CONTROL_STATUS_CHANGED',
      entityType: 'OrganizationControl',
      entityId: controlId,
      ipAddress: 'server-verified',
      details: `Updated control ${serverControls[ctrlIndex].code.toUpperCase()} status to ${status}.`,
    });

    return res.json({
      success: true,
      message: 'Control status updated successfully.',
      control: serverControls[ctrlIndex],
    });
  });

  // ============================================================================
  // EVIDENCE LOCKER ROUTES (PRIVATE STORAGE & UPLOAD-VS-VERIFICATION SEPARATION)
  // ============================================================================
  app.get('/api/v1/evidence', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'shared_documents',
        requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
      })
    ) {
      return;
    }
    const { orgId, role } = getVerifiedAuth(req);
    let tenantEvidence = serverEvidence.filter((e) => e.organizationId === orgId);
    // External auditors only view independently verified/approved evidence artifacts
    if (role === 'AUDITOR') {
      tenantEvidence = tenantEvidence.filter((e) => e.status === 'APPROVED');
    }
    return res.json({
      success: true,
      organizationId: orgId,
      count: tenantEvidence.length,
      evidence: tenantEvidence,
    });
  });

  app.post(
    '/api/v1/evidence/upload',
    evidenceLockerMiddleware,
    (req: AuthenticatedEvidenceRequest, res: Response) => {
      if (
        guardLiveSupabaseNotConfigured(req, res, {
          domain: 'shared_documents',
          requiredMigrations: ['20261209070000_004_documents_evidence_and_approvals.sql'],
        })
      ) {
        return;
      }
      const validatedData = req.validatedEvidence;
      const { role, perspective, email, fullName } = getVerifiedAuth(req);
      const auth = req.grimskyAuth!;

      const targetControl = serverControls.find((c) => c.id === validatedData.controlId);

      // Strictly separate upload from independent verification (status starts PENDING_REVIEW)
      const registered = dataGovernanceAndDocumentsService.registerUploadedDocument({
        tenantId: validatedData.organizationId,
        organizationId: validatedData.organizationId,
        documentType: 'EVIDENCE_ARTIFACT',
        title: `${targetControl ? targetControl.code.toUpperCase() : 'CTRL'} — ${validatedData.originalFilename}`,
        originalFilename: validatedData.originalFilename,
        mimeType: validatedData.mimeType,
        fileSizeBytes: validatedData.fileSizeBytes,
        sha256Checksum: validatedData.sha256Checksum,
        ownerUserId: auth.userProfileId || auth.authUserId,
        ownerEmail: email,
        ownerName: fullName,
        relatedControlIds: [validatedData.controlId],
        expiresAt: validatedData.validUntil || new Date(Date.now() + 365 * 86400000).toISOString(),
      });

      const newEvidenceItem = {
        id: registered.document.id,
        organizationId: validatedData.organizationId,
        controlId: validatedData.controlId,
        controlCode: targetControl ? targetControl.code : 'ctrl',
        controlTitle: targetControl ? targetControl.title : 'Security Artifact',
        s3Bucket: registered.document.storageBucket,
        s3Key: registered.document.storagePath,
        originalFilename: validatedData.originalFilename,
        mimeType: validatedData.mimeType,
        fileSizeBytes: validatedData.fileSizeBytes,
        sha256Checksum: validatedData.sha256Checksum,
        version: validatedData.version,
        status: 'PENDING_REVIEW' as const,
        validFrom: new Date().toISOString().slice(0, 10),
        validUntil: validatedData.validUntil || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        uploadedBy: fullName || `${perspective} User`,
        uploadedAt: new Date().toISOString(),
      };

      serverEvidence.unshift(newEvidenceItem);

      if (targetControl) {
        targetControl.evidenceCount += 1;
      }

      serverAuditLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorName: fullName || `${perspective} User`,
        actorRole: role as any,
        action: 'EVIDENCE_UPLOADED',
        entityType: 'EvidenceLocker',
        entityId: newEvidenceItem.id,
        ipAddress: 'server-verified',
        details: `Uploaded private evidence artifact ${newEvidenceItem.s3Key} (PENDING_REVIEW — awaiting independent verification).`,
      });

      return res.status(201).json({
        success: true,
        message:
          'Evidence uploaded to private vault and queued for independent verification (Separation of Duties enforced).',
        evidence: newEvidenceItem,
        approvalId: registered.approvalId,
        s3Coordinates: {
          bucket: registered.document.storageBucket,
          key: registered.document.storagePath,
          publicAccessible: false,
          checksumValidated: true,
        },
      });
    }
  );

  // ============================================================================
  // CONTINUOUS TELEMETRY & AUTOMATED WORKERS
  // ============================================================================
  app.get('/api/v1/telemetry', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'integration_sync_logs',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const { orgId } = getVerifiedAuth(req);
    const checks = serverTelemetry.filter((t) => t.organizationId === orgId);
    return res.json({
      success: true,
      organizationId: orgId,
      count: checks.length,
      checks,
    });
  });

  app.post('/api/v1/telemetry/sync', async (req: GrimskyAuthenticatedRequest, res: Response) => {
    try {
      const { authenticated, role, perspective } = getVerifiedAuth(req);
      if (!authenticated) {
        return res.status(401).json({ success: false, error: 'Authentication Required' });
      }
      if (
        guardLiveSupabaseNotConfigured(req, res, {
          domain: 'integration_sync_logs',
          requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
        })
      ) {
        return;
      }
      if (role === 'VIEWER' || role === 'AUDITOR') {
        return res.status(403).json({
          success: false,
          error: 'Forbidden (Row-Level Security Enforcement)',
          message: `Role '${perspective}' (${role}) cannot trigger background telemetry worker syncs.`,
          policyTriggered: 'integrations_write_owner_only',
        });
      }

      const validation = TelemetrySyncSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Telemetry Sync Payload',
          details: validation.error.flatten(),
        });
      }

      const { organizationId, connectors } = validation.data;
      const results: any[] = [];

      if (connectors.includes('AWS')) {
        const awsResult = await runAwsTelemetryWorker(organizationId);
        results.push(awsResult);
      }

      if (connectors.includes('GITHUB')) {
        const githubResult = await runGitHubTelemetryWorker(organizationId);
        results.push(githubResult);
      }

      // Update telemetry items to PASS
      serverTelemetry = serverTelemetry.map((t) => {
        if (t.organizationId === organizationId) {
          return {
            ...t,
            lastRunAt: new Date().toISOString(),
            lastStatus: 'PASS',
          };
        }
        return t;
      });

      return res.json({
        success: true,
        message: `Successfully executed background telemetry workers for ${connectors.join(', ')}.`,
        syncTimestamp: new Date().toISOString(),
        results,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ============================================================================
  // CENTRALIZED SAFE GEMINI AI RISK SUMMARY (AUTHENTICATED & TENANT-SCOPED)
  // ============================================================================
  app.post(
    '/api/v1/compliance/risk-summary',
    requireAuthenticated,
    async (req: GrimskyAuthenticatedRequest, res: Response) => {
      const auth = req.grimskyAuth!;
      if (auth.legacyRole === 'AUDITOR') {
        return res.status(403).json({
          success: false,
          code: 'AUDITOR_AI_RESTRICTED',
          error: 'External auditor sessions cannot invoke AI risk synthesis endpoints.',
        });
      }

      const orgId = auth.organizationId;
      if (!orgId) {
        return res.status(403).json({
          success: false,
          code: 'NO_AUTHORIZED_ORGANIZATION',
          error: 'An active authorized organization context is required for risk synthesis.',
        });
      }
      const orgRecord =
        auth.authMode === 'ISOLATED_DEMO'
          ? serverOrganizations.find((o) => o.id === orgId)
          : undefined;
      const {
        failingControls = [],
        organizationName = orgRecord?.name || 'Authorized Organization',
        activeFrameworks = orgRecord?.activeFrameworks || ['SOC2', 'ISO27001'],
        force = false,
      } = req.body || {};

      const tier = deriveAdministrativeTier({
        isPlatformAdmin: auth.isPlatformAdmin,
        isGrimskyAdvisor: auth.isGrimskyAdvisor,
        userCategory: auth.userCategory,
      });

      const outcome = await safeAiGovernanceService.generateSafeRiskSummary({
        useCase: 'RISK_SUMMARY_AND_REMEDIATION',
        organizationId: orgId,
        organizationName,
        actorUserId: auth.userProfileId || auth.authUserId,
        actorEmail: auth.email,
        actorRole: auth.effectiveRole,
        actorTier: tier,
        activeFrameworks: Array.isArray(activeFrameworks) ? activeFrameworks : [],
        failingControls: Array.isArray(failingControls) ? failingControls : [],
        force: Boolean(force),
      });

      if (!outcome.ok) {
        return res.status(outcome.status).json({
          success: false,
          code: outcome.code,
          error: outcome.error,
        });
      }

      return res.json({
        success: true,
        cached: outcome.cached,
        data: outcome.data,
      });
    }
  );

  // ============================================================================
  // AUDITOR TOKEN GATEWAY & SHARE TOKENS (/api/v1/auditor-share/:token)
  // ============================================================================
  app.get('/api/v1/auditor-tokens', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'external_audit_engagements',
        requiredMigrations: ['20261209040000_001c_external_assurance_and_auditor_portal.sql'],
      })
    ) {
      return;
    }
    const { orgId, role } = getVerifiedAuth(req);
    if (role === 'AUDITOR') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'External auditors cannot enumerate organization auditor tokens.',
      });
    }
    const tokens = serverTokens.filter((t) => t.organizationId === orgId);
    return res.json({
      success: true,
      organizationId: orgId,
      count: tokens.length,
      tokens,
    });
  });

  app.get('/api/v1/auditor-share/:token', (req: Request, res: Response) => {
    if (!isDemoModeEnabled() || req.headers['x-grimsky-demo-mode'] !== 'true') {
      return res.status(503).json({
        success: false,
        code: 'DATABASE_NOT_INITIALIZED',
        domain: 'external_audit_engagements',
        requiredMigrations: ['20261209040000_001c_external_assurance_and_auditor_portal.sql'],
        error: 'Live Auditor Share Gateway Requires Initialized Supabase Assurance Schema',
        message:
          'In-memory demonstration auditor tokens are disabled outside explicit non-production demonstration mode.',
      });
    }
    try {
      const paramValidation = AuditorTokenParamSchema.safeParse(req.params);
      if (!paramValidation.success) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Token Parameter',
          details: paramValidation.error.flatten(),
        });
      }

      const tokenParam = paramValidation.data.token;
      const tokenRecord = serverTokens.find(
        (t) => t.tokenSecretDisplay === tokenParam || t.tokenHash === tokenParam
      );

      if (!tokenRecord) {
        return res.status(404).json({
          success: false,
          error: 'Audit Share Token Not Found',
          message: 'The requested auditor share token does not exist or has expired.',
        });
      }

      if (tokenRecord.isRevoked) {
        return res.status(403).json({
          success: false,
          error: 'Audit Share Token Revoked',
          message: 'This audit package link was explicitly revoked by the organization owner.',
          revoked: true,
        });
      }

      if (new Date(tokenRecord.expiresAt) < new Date()) {
        return res.status(401).json({
          success: false,
          error: 'Audit Share Token Expired',
          message: `This audit package expired on ${tokenRecord.expiresAt}.`,
          expired: true,
        });
      }

      tokenRecord.accessCount += 1;
      tokenRecord.lastAccessedAt = new Date().toISOString();

      const org = serverOrganizations.find((o) => o.id === tokenRecord.organizationId) || serverOrganizations[0];
      const allowedFws = tokenRecord.allowedFrameworks || ['ALL'];
      const scopedControls = serverControls.filter((ctrl) => {
        if (allowedFws.includes('ALL')) return true;
        return ctrl.mappings.some((m) => allowedFws.includes(m.frameworkCode));
      });

      const scopedControlIds = scopedControls.map((c) => c.id);
      const scopedEvidence = serverEvidence.filter(
        (e) => e.organizationId === org.id && scopedControlIds.includes(e.controlId)
      );

      const watermarkMetadata = {
        enforced: tokenRecord.watermarkDownloads,
        watermarkText: `CONFIDENTIAL AUDIT EVIDENCE — PREPARED FOR ${tokenRecord.auditorFirm?.toUpperCase() || 'AUDITOR'} — TOKEN #${tokenRecord.tokenSecretDisplay}`,
        auditorFirm: tokenRecord.auditorFirm,
        auditorEmail: tokenRecord.auditorEmail,
        accessTimestamp: new Date().toISOString(),
        clientTenant: org.name,
        sessionRestrictions: [
          'READ_ONLY_ACCESS_ONLY',
          'MUTATIONS_BLOCKED_BY_ROW_LEVEL_SECURITY',
          'NO_ACCESS_TO_BILLING_OR_USER_MANAGEMENT',
        ],
      };

      return res.status(200).json({
        success: true,
        sessionType: 'AUDITOR_PORTAL_READ_ONLY',
        tokenInfo: {
          id: tokenRecord.id,
          name: tokenRecord.name,
          auditorFirm: tokenRecord.auditorFirm,
          expiresAt: tokenRecord.expiresAt,
          accessCount: tokenRecord.accessCount,
          allowedFrameworks: tokenRecord.allowedFrameworks,
        },
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          industry: org.industry,
        },
        watermark: watermarkMetadata,
        data: {
          controls: scopedControls,
          evidenceCount: scopedEvidence.length,
          evidenceLockers: scopedEvidence.map((e) => ({
            id: e.id,
            controlCode: e.controlCode,
            controlTitle: e.controlTitle,
            originalFilename: e.originalFilename,
            s3Key: e.s3Key,
            sha256Checksum: e.sha256Checksum,
            fileSizeBytes: e.fileSizeBytes,
            mimeType: e.mimeType,
            status: e.status,
            validUntil: e.validUntil,
          })),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/v1/auditor-share', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const { authenticated, role, perspective, orgId } = getVerifiedAuth(req);
    if (!authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication Required' });
    }
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'external_audit_engagements',
        requiredMigrations: ['20261209040000_001c_external_assurance_and_auditor_portal.sql'],
      })
    ) {
      return;
    }
    // Only Advisor or Client (with Owner role) can generate auditor tokens
    if (role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Users in the '${perspective}' role (${role}) cannot generate auditor share tokens.`,
        policyTriggered: 'tokens_insert_owner_only',
      });
    }

    const validation = CreateAuditorTokenSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid Auditor Token Payload',
        details: validation.error.flatten(),
      });
    }

    const data = validation.data;
    const rawSecret = `grsk_aud_${crypto.randomBytes(18).toString('base64url')}`;
    const randomHash = crypto.createHash('sha256').update(rawSecret).digest('hex');

    const newToken = {
      id: `tok-${Date.now()}`,
      organizationId: data.organizationId || orgId,
      tokenHash: randomHash,
      tokenSecretDisplay: rawSecret,
      name: data.name,
      auditorFirm: data.auditorFirm,
      auditorEmail: data.auditorEmail,
      description: data.description || '',
      createdBy: req.grimskyAuth?.fullName || `${perspective} User`,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + data.expiresInDays * 86400000).toISOString(),
      accessCount: 0,
      isRevoked: false,
      allowedFrameworks: data.allowedFrameworkCodes,
      watermarkDownloads: data.watermarkDownloads,
    };

    serverTokens.unshift(newToken);

    return res.status(201).json({
      success: true,
      message: 'Auditor share token generated successfully.',
      token: newToken,
      endpointUrl: `/api/v1/auditor-share/${newToken.tokenSecretDisplay}`,
    });
  });

  app.post('/api/v1/auditor-share/:id/revoke', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const { authenticated, role } = getVerifiedAuth(req);
    if (!authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication Required' });
    }
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'external_audit_engagements',
        requiredMigrations: ['20261209040000_001c_external_assurance_and_auditor_portal.sql'],
      })
    ) {
      return;
    }
    if (role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Only Advisor / Client owners can revoke tokens.`,
        policyTriggered: 'tokens_update_owner_only',
      });
    }

    const token = serverTokens.find((t) => t.id === req.params.id);
    if (!token) {
      return res.status(404).json({ success: false, error: 'Token not found' });
    }

    token.isRevoked = true;
    return res.json({ success: true, message: `Token ${token.name} revoked.` });
  });

  // ============================================================================
  // BILLING & COMMERCIAL ADMINISTRATION (GRIMSKY GLOBAL ADMIN BOUNDARY)
  // ============================================================================
  app.post('/api/v1/billing/plan', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'commercial_billing',
        requiredMigrations: ['20261209024800_001_organizational_identity.sql'],
      })
    ) {
      return;
    }
    const { role, isPlatformAdmin, authMode, email } = getVerifiedAuth(req);
    const auth = req.grimskyAuth!;
    // Commercial subscription mutations require Grimsky Global Administration in live mode
    if ((authMode === 'LIVE_SUPABASE' && !isPlatformAdmin) || role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Grimsky Global Commercial Administration Required)',
        message:
          'Commercial plans, seat limits, and module entitlements are managed strictly by Grimsky Global Administration.',
        policyTriggered: 'admin_update_organization_commercial',
      });
    }

    const validation = BillingPlanUpdateSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid Billing Payload',
        details: validation.error.flatten(),
      });
    }

    const { organizationId, plan, billingCycle } = validation.data;
    const org = serverOrganizations.find((o) => o.id === organizationId);
    if (org) {
      org.plan = plan as any;
    }

    workflowEngine.processEvent(
      {
        eventId: `evt-sub-${Date.now()}`,
        idempotencyKey: `sub-change:${organizationId}:${plan}:${billingCycle}:${Date.now()}`,
        eventType: 'SUBSCRIPTION_CHANGED',
        actorUserId: auth.userProfileId || auth.authUserId,
        actorEmail: email,
        actorRole: isPlatformAdmin ? 'PLATFORM_ADMIN' : auth.effectiveRole,
        organizationId,
        sourceModule: 'COMMERCIAL',
        sourceEntityType: 'CommercialSubscription',
        sourceEntityId: organizationId,
        payload: { plan, billingCycle },
        occurredAt: new Date().toISOString(),
      },
      isPlatformAdmin ? 'GRIMSKY_GLOBAL_ADMIN' : 'CLIENT_ORG_ADMIN'
    );

    return res.json({
      success: true,
      message: `Subscription plan updated to ${plan} (${billingCycle}). Historical readiness scores remain unaffected.`,
      organizationId,
      currentPlan: plan,
      billingCycle,
    });
  });

  // ============================================================================
  // RISKS REGISTRY & AUDIT LOGS (AUTHENTICATED & TENANT-SCOPED)
  // ============================================================================
  app.get('/api/v1/risks', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'risk_register_items',
        requiredMigrations: ['20261209080000_005_risks_governance_workforce_and_trust.sql'],
      })
    ) {
      return;
    }
    const { orgId } = getVerifiedAuth(req);
    const scopedRisks = serverRisks.filter(
      (r: any) => !r.organizationId || r.organizationId === orgId
    );
    return res.json({ success: true, organizationId: orgId, count: scopedRisks.length, risks: scopedRisks });
  });

  app.get('/api/v1/audit-logs', requireAuthenticated, (req: GrimskyAuthenticatedRequest, res: Response) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'platform_audit_events',
        requiredMigrations: ['20261209090000_006_workflows_notifications_integrations_and_governance.sql'],
      })
    ) {
      return;
    }
    const { orgId, role } = getVerifiedAuth(req);
    if (role === 'AUDITOR') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'External auditors cannot inspect internal tenant audit log streams.',
      });
    }
    return res.json({ success: true, organizationId: orgId, count: serverAuditLogs.length, auditLogs: serverAuditLogs });
  });

  // ============================================================================
  // GRIMSKY READINESS ASSESSMENT METHODOLOGY (GRAM) API ENDPOINTS
  // ============================================================================
  app.get('/api/v1/gram/methodology', (_req: Request, res: Response) => {
    return res.json({
      success: true,
      methodology: 'Grimsky Readiness Assessment Methodology (GRAM)',
      version: 'GRAM v2.1 (Provisional)',
      authoredBy: 'Caroline Ikiriinya',
      dimensions: [
        { id: 'CONTROL_IMPLEMENTATION', weight: 25 },
        { id: 'EVIDENCE_ASSURANCE', weight: 20 },
        { id: 'OPERATIONAL_EFFECTIVENESS', weight: 20 },
        { id: 'RISK_MANAGEMENT', weight: 15 },
        { id: 'INSTITUTIONAL_MATURITY', weight: 10 },
        { id: 'REGULATORY_COVERAGE', weight: 10 },
      ],
      nonCompensatoryGatesEnabled: true,
    });
  });

  // ============================================================================
  // SUPABASE CONNECTION SERVICE & PLATFORM ADMINISTRATION DIAGNOSTICS
  // ============================================================================
  app.get('/api/v1/system/supabase-public-config', (_req: Request, res: Response) => {
    const env = readAndValidateSupabaseEnv();
    // Strictly allow only validated publishable / anon keys to reach the browser
    if (
      env.valid &&
      env.url &&
      env.publishableKey &&
      (env.keyClassification === 'PUBLISHABLE' || env.keyClassification === 'ANON_JWT')
    ) {
      return res.json({
        success: true,
        configured: true,
        url: env.url,
        publishableKey: env.publishableKey,
        projectHost: env.projectHost,
      });
    }

    return res.json({
      success: true,
      configured: false,
      mode: 'DEMONSTRATION_MODE',
    });
  });

  app.get('/api/v1/admin/supabase/status', async (req: GrimskyAuthenticatedRequest, res: Response) => {
    const { authenticated, role, perspective, isPlatformAdmin } = getVerifiedAuth(req);
    if (!authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication Required' });
    }
    if (!isPlatformAdmin && role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Platform Administration Access Required)',
        message: `Role '${perspective}' (${role}) cannot inspect backend database connection diagnostics.`,
        policyTriggered: 'admin_supabase_diagnostics_owner_only',
      });
    }

    try {
      const report = await runSupabaseConnectionDiagnostics({ includeMigrationSql: true });
      return res.json({
        success: true,
        report,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        mode: 'DATABASE_DEGRADED',
        error: err?.message || 'Backend connection diagnostic failed unexpectedly.',
      });
    }
  });

  app.post('/api/v1/admin/supabase/diagnostics', async (req: GrimskyAuthenticatedRequest, res: Response) => {
    const { authenticated, role, perspective, isPlatformAdmin } = getVerifiedAuth(req);
    if (!authenticated) {
      return res.status(401).json({ success: false, error: 'Authentication Required' });
    }
    if (!isPlatformAdmin && role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Platform Administration Access Required)',
        message: `Role '${perspective}' (${role}) cannot run live backend connection diagnostics.`,
        policyTriggered: 'admin_supabase_diagnostics_owner_only',
      });
    }

    try {
      const report = await runSupabaseConnectionDiagnostics({ includeMigrationSql: true });
      return res.json({
        success: true,
        report,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        mode: 'DATABASE_DEGRADED',
        error: err?.message || 'Unable to execute live Supabase diagnostic probe.',
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    const supabaseEnv = readAndValidateSupabaseEnv();
    res.json({
      status: 'UP',
      service: 'Grimsky Readiness Backend API',
      version: '7.1.0',
      supabaseConfigPresent: supabaseEnv.valid,
      projectHost: supabaseEnv.projectHost,
      timestamp: new Date().toISOString(),
    });
  });

  // Mount Vite SPA middlewares in development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Grimsky Readiness] Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
