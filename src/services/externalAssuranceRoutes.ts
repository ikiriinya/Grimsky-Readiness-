// ==============================================================================
// GRIMSKY READINESS — External Assurance & Auditor Portal REST API Routes
// Founder & Lead Architect: Caroline Ikiriinya
//
// Mounted at /api/v1/external-assurance. Every endpoint enforces verified
// authentication, server-derived administrative tier, engagement-scoped
// authorization, auditor independence, and workpapers isolation.
// ==============================================================================

import { Router, Response } from 'express';
import { z } from 'zod';
import {
  GrimskyAuthenticatedRequest,
  requireAuthenticated,
} from '../middleware/authMiddleware';
import { deriveAdministrativeTier } from '../config/rbacPolicy';
import {
  ExternalAssuranceActor,
  externalAssuranceService,
} from './externalAssuranceService';
import { guardLiveSupabaseNotConfigured } from '../repositories/repositoryContracts';

const RegisterAuditFirmSchema = z.object({
  legalName: z.string().trim().min(3).max(200),
  registrationNumber: z.string().trim().min(3).max(100),
  accreditations: z.array(z.string().trim().min(2).max(120)).min(1),
  primaryJurisdiction: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email(),
});

const InitiateEngagementSchema = z.object({
  organizationId: z.string().trim().min(1).max(120),
  organizationName: z.string().trim().min(2).max(160),
  auditFirmId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(4).max(200),
  engagementType: z.enum([
    'SOC2_TYPE_I',
    'SOC2_TYPE_II',
    'ISO27001_CERTIFICATION',
    'ISO27001_SURVEILLANCE',
    'HIPAA_INDEPENDENT_ASSESSMENT',
    'PCI_DSS_ROC',
    'GDPR_DPIA_ASSURANCE',
    'KDPA_COMPLIANCE_AUDIT',
    'CUSTOM_INDEPENDENT_ASSURANCE',
  ]),
  frameworkCode: z.string().trim().min(2).max(32),
  frameworkVersion: z.string().trim().min(1).max(64),
  assessmentPeriodStart: z.string().trim().min(8).max(32),
  assessmentPeriodEnd: z.string().trim().min(8).max(32),
  includedOrganizationalUnits: z.array(z.string().trim().min(1).max(120)).default(['Core Operations']),
  includedSystemsAndEnvironments: z.array(z.string().trim().min(1).max(120)).default(['Production Cloud']),
  authorizedControlIds: z.array(z.string().trim().min(1).max(120)).default([]),
  expiresInDays: z.number().int().min(7).max(365).default(90),
  leadAuditorEmail: z.string().trim().email().optional(),
  leadAuditorName: z.string().trim().min(2).max(120).optional(),
});

const RevokeEngagementSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

const GrantEvidenceSchema = z.object({
  evidenceId: z.string().trim().min(1).max(120),
  controlId: z.string().trim().min(1).max(120),
  controlCode: z.string().trim().min(1).max(40),
  originalFilename: z.string().trim().min(1).max(200),
});

const CreateEvidenceRequestSchema = z.object({
  controlId: z.string().trim().min(1).max(120),
  controlCode: z.string().trim().min(1).max(40),
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().min(5).max(1200),
  dueDate: z.string().trim().min(8).max(32),
});

const RecordControlTestSchema = z.object({
  controlId: z.string().trim().min(1).max(120),
  controlCode: z.string().trim().min(1).max(40),
  controlTitle: z.string().trim().min(2).max(200),
  testProcedure: z.string().trim().min(5).max(1000),
  sampleSize: z.number().int().min(1).max(1000),
  exceptionsObserved: z.number().int().min(0).max(1000),
  conclusion: z.enum(['OPERATING_EFFECTIVELY', 'EXCEPTION_NOTED', 'DEFICIENCY', 'MATERIAL_WEAKNESS', 'NOT_TESTED']),
  notes: z.string().trim().min(3).max(1200),
});

const AuthorFindingSchema = z.object({
  controlId: z.string().trim().min(1).max(120),
  controlCode: z.string().trim().min(1).max(40),
  obligationRef: z.string().trim().max(80).optional(),
  severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'OBSERVATION']),
  title: z.string().trim().min(4).max(200),
  findingText: z.string().trim().min(10).max(2000),
  recommendation: z.string().trim().min(5).max(1500),
});

const ReviseFindingSchema = z.object({
  newStatus: z.enum([
    'OPEN',
    'MANAGEMENT_RESPONSE_SUBMITTED',
    'REMEDIATION_UNDER_AUDITOR_REVIEW',
    'VERIFIED_RESOLVED',
    'UNRESOLVED_CARRIED_TO_REPORT',
  ]),
  revisionSummary: z.string().trim().min(5).max(1000),
  currentAssessmentNote: z.string().trim().max(1500).optional(),
});

const ManagementResponseSchema = z.object({
  responseText: z.string().trim().min(5).max(2000),
  correctiveActionPlan: z.string().trim().min(5).max(2000),
  targetRemediationDate: z.string().trim().min(8).max(32),
  supplementaryEvidenceIds: z.array(z.string().trim().min(1).max(120)).optional(),
});

const CreateWorkpaperSchema = z.object({
  title: z.string().trim().min(4).max(200),
  category: z.enum(['PLANNING', 'SAMPLING_WORKSHEET', 'WALKTHROUGH_NOTES', 'TESTING_EVALUATION', 'QUALITY_REVIEW']),
  contentSummary: z.string().trim().min(5).max(2500),
  linkedControlIds: z.array(z.string().trim().min(1).max(120)).optional(),
});

const IssueReportSchema = z.object({
  title: z.string().trim().min(4).max(200),
  opinionType: z.enum([
    'UNQUALIFIED_OPINION',
    'QUALIFIED_OPINION',
    'ADVERSE_OPINION',
    'ATTESTATION_ISSUED',
    'DRAFT_IN_PROGRESS',
  ]),
  executiveSummary: z.string().trim().min(10).max(3000),
});

function toActor(req: GrimskyAuthenticatedRequest): ExternalAssuranceActor {
  const auth = req.grimskyAuth!;
  const tier = deriveAdministrativeTier({
    isPlatformAdmin: auth.isPlatformAdmin,
    isGrimskyAdvisor: auth.isGrimskyAdvisor,
    userCategory: auth.userCategory,
  });
  return {
    userId: auth.userProfileId || auth.authUserId,
    email: auth.email,
    fullName: auth.fullName,
    role: auth.effectiveRole,
    tier,
    organizationId: auth.organizationId,
    authorizedOrganizationIds: auth.authorizedOrganizationIds,
    isPlatformAdmin: auth.isPlatformAdmin,
    isGrimskyAdvisor: auth.isGrimskyAdvisor,
    mfaSatisfied: auth.mfaSatisfied,
    authMode: auth.authMode,
  };
}

export function createExternalAssuranceRouter(): Router {
  const router = Router();
  router.use(requireAuthenticated);
  router.use((req: GrimskyAuthenticatedRequest, res: Response, next) => {
    if (
      guardLiveSupabaseNotConfigured(req, res, {
        domain: 'external_assurance',
        requiredMigrations: ['20261209040000_001c_external_assurance_and_auditor_portal.sql'],
      })
    ) {
      return;
    }
    return next();
  });

  // 1. Audit Firms
  router.get('/firms', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const actor = toActor(req);
    return res.json({
      success: true,
      firms: externalAssuranceService.listAuditFirms(),
      callerFirmAffiliations: externalAssuranceService.getAuditorFirmAffiliations(actor),
    });
  });

  router.post('/firms', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = RegisterAuditFirmSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.registerAuditFirm(toActor(req), parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, firm: result.data });
  });

  // 2. Engagements (Scoped List, 10-Step Initiation, Revocation)
  router.get('/engagements', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const actor = toActor(req);
    return res.json({
      success: true,
      engagements: externalAssuranceService.listEngagementsForActor(actor),
      callerTier: actor.tier,
      callerFirmAffiliations: externalAssuranceService.getAuditorFirmAffiliations(actor),
    });
  });

  router.post('/engagements', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = InitiateEngagementSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.initiateEngagement(toActor(req), parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, ...result.data });
  });

  router.post('/engagements/:engagementId/revoke', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = RevokeEngagementSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.revokeEngagement(toActor(req), req.params.engagementId, parsed.data.reason);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, engagement: result.data });
  });

  // 3. Record-Level Evidence Access Permissions
  router.get('/engagements/:engagementId/evidence', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listEvidencePermissions(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, evidencePermissions: result.data });
  });

  router.post('/engagements/:engagementId/evidence/grant', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = GrantEvidenceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.grantEvidenceAccess(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, permission: result.data });
  });

  // 4. Evidence Requests & Control Testing
  router.get('/engagements/:engagementId/evidence-requests', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listEvidenceRequests(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, requests: result.data });
  });

  router.post('/engagements/:engagementId/evidence-requests', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = CreateEvidenceRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.createEvidenceRequest(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, request: result.data });
  });

  router.get('/engagements/:engagementId/control-tests', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listControlTests(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, controlTests: result.data });
  });

  router.post('/engagements/:engagementId/control-tests', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = RecordControlTestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.recordControlTest(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, controlTest: result.data });
  });

  // 5. Independent Audit Findings, Management Responses & Remediation Verification
  router.get('/engagements/:engagementId/findings', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listFindingsAndResponses(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, ...result.data });
  });

  router.post('/engagements/:engagementId/findings', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = AuthorFindingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.authorIndependentFinding(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, finding: result.data });
  });

  router.patch('/findings/:findingId/verify', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = ReviseFindingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.reviseOrVerifyFinding(toActor(req), req.params.findingId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, finding: result.data });
  });

  router.post('/findings/:findingId/management-response', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = ManagementResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.submitManagementResponse(toActor(req), req.params.findingId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, managementResponse: result.data });
  });

  // 6. Confidential Audit Workpapers (Strictly External Auditor Engagement Team Only)
  router.get('/engagements/:engagementId/workpapers', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listConfidentialWorkpapers(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, workpapers: result.data });
  });

  router.post('/engagements/:engagementId/workpapers', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = CreateWorkpaperSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.createConfidentialWorkpaper(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, workpaper: result.data });
  });

  // 7. Independent Reports & Access Logs
  router.get('/engagements/:engagementId/reports', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listIndependentReports(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, reports: result.data });
  });

  router.post('/engagements/:engagementId/reports', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const parsed = IssueReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: 'Validation Error', details: parsed.error.issues });
    }
    const result = externalAssuranceService.issueIndependentReport(toActor(req), req.params.engagementId, parsed.data);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.status(201).json({ success: true, report: result.data });
  });

  router.get('/engagements/:engagementId/access-logs', (req: GrimskyAuthenticatedRequest, res: Response) => {
    const result = externalAssuranceService.listAccessLogs(toActor(req), req.params.engagementId);
    if (!result.ok) return res.status(result.status).json({ success: false, code: result.code, error: result.message });
    return res.json({ success: true, accessLogs: result.data });
  });

  return router;
}
