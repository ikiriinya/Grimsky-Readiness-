// ==============================================================================
// GRIMSKY READINESS — Enterprise Full-Stack Server & REST API Routes
// Founder & Lead Architect: Caroline Ikiriinya
// Framework: Node.js / Express with Vite Middlewares, Zod & Supabase RLS
// ==============================================================================

import 'dotenv/config';
import express, { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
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

  // Helper: Extract tenant and role from request headers
  const getAuthContext = (req: Request) => {
    const authHeader = req.headers['authorization'] || '';
    const orgId = (req.headers['x-organization-id'] as string) || serverOrganizations[0].id;
    const role = (req.headers['x-user-role'] as string) || 'VIEWER';
    const perspective = (req.headers['x-user-perspective'] as string) || 'STAFF';

    return {
      authHeader,
      orgId,
      role,
      perspective,
    };
  };

  // ============================================================================
  // SESSION & PROFILE ROUTE
  // ============================================================================
  app.get('/api/v1/session', (req: Request, res: Response) => {
    const { orgId, role, perspective, authHeader } = getAuthContext(req);
    const org = serverOrganizations.find((o) => o.id === orgId) || serverOrganizations[0];

    return res.json({
      success: true,
      activeUser: {
        id: `usr-${perspective.toLowerCase()}-01`,
        perspective,
        backendRole: role,
        tenantId: org.id,
        tenantName: org.name,
      },
      jwtClaims: {
        sub: `usr-${perspective.toLowerCase()}-01`,
        role: role,
        user_perspective: perspective,
        org_id: org.id,
        aud: 'authenticated',
        iss: 'https://grimsky-readiness.supabase.co/auth/v1',
      },
    });
  });

  // ============================================================================
  // ORGANIZATIONS ROUTES
  // ============================================================================
  app.get('/api/v1/organizations', (req: Request, res: Response) => {
    return res.json({
      success: true,
      organizations: serverOrganizations,
    });
  });

  // ============================================================================
  // CONTROLS & DYNAMIC COMPLIANCE MAPPING ROUTES
  // ============================================================================
  app.get('/api/v1/controls', (req: Request, res: Response) => {
    const { orgId } = getAuthContext(req);
    // Return controls with evidence count calculation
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
      count: controlsWithCounts.length,
      controls: controlsWithCounts,
    });
  });

  app.patch('/api/v1/controls/:id', (req: Request, res: Response) => {
    const { role, orgId, perspective } = getAuthContext(req);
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

    const { status, implementationNotes } = req.body;
    const ctrlIndex = serverControls.findIndex((c) => c.id === controlId);

    if (ctrlIndex === -1) {
      return res.status(404).json({ success: false, error: 'Control not found' });
    }

    serverControls[ctrlIndex] = {
      ...serverControls[ctrlIndex],
      ...(status ? { status } : {}),
      lastTestedAt: new Date().toISOString().slice(0, 10),
    };

    // Log mutation in audit trail
    serverAuditLogs.unshift({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      actorName: `${perspective} User`,
      actorRole: role as any,
      action: 'CONTROL_STATUS_CHANGED',
      entityType: 'OrganizationControl',
      entityId: controlId,
      ipAddress: '127.0.0.1',
      details: `Updated control ${serverControls[ctrlIndex].code.toUpperCase()} status to ${status}.`,
    });

    return res.json({
      success: true,
      message: 'Control status updated successfully.',
      control: serverControls[ctrlIndex],
    });
  });

  // ============================================================================
  // EVIDENCE LOCKER ROUTES (Hierarchical S3)
  // ============================================================================
  app.get('/api/v1/evidence', (req: Request, res: Response) => {
    const { orgId } = getAuthContext(req);
    const tenantEvidence = serverEvidence.filter((e) => e.organizationId === orgId);
    return res.json({
      success: true,
      count: tenantEvidence.length,
      evidence: tenantEvidence,
    });
  });

  app.post(
    '/api/v1/evidence/upload',
    evidenceLockerMiddleware,
    (req: AuthenticatedEvidenceRequest, res: Response) => {
      const validatedData = req.validatedEvidence;
      const { role, perspective } = getAuthContext(req);

      const targetControl = serverControls.find((c) => c.id === validatedData.controlId);

      const newEvidenceItem = {
        id: `ev-${Date.now()}`,
        organizationId: validatedData.organizationId,
        controlId: validatedData.controlId,
        controlCode: targetControl ? targetControl.code : 'ctrl',
        controlTitle: targetControl ? targetControl.title : 'Security Artifact',
        s3Bucket: 'grimsky-compliance-evidence',
        s3Key: validatedData.s3Key,
        originalFilename: validatedData.originalFilename,
        mimeType: validatedData.mimeType,
        fileSizeBytes: validatedData.fileSizeBytes,
        sha256Checksum: validatedData.sha256Checksum,
        version: validatedData.version,
        status: 'APPROVED' as const,
        validFrom: new Date().toISOString().slice(0, 10),
        validUntil: validatedData.validUntil || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
        uploadedBy: `${perspective} (Caroline Ikiriinya)`,
        uploadedAt: new Date().toISOString(),
      };

      serverEvidence.unshift(newEvidenceItem);

      // Increment control evidence count
      if (targetControl) {
        targetControl.evidenceCount += 1;
      }

      // Record audit log
      serverAuditLogs.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actorName: `${perspective} User`,
        actorRole: role as any,
        action: 'EVIDENCE_UPLOADED',
        entityType: 'EvidenceLocker',
        entityId: newEvidenceItem.id,
        ipAddress: '127.0.0.1',
        details: `Uploaded S3 artifact ${newEvidenceItem.s3Key} with verified SHA-256 digest.`,
      });

      return res.status(201).json({
        success: true,
        message: 'Evidence successfully ingested into S3 vault.',
        evidence: newEvidenceItem,
        s3Coordinates: {
          bucket: 'grimsky-compliance-evidence',
          key: validatedData.s3Key,
          checksumValidated: true,
        },
      });
    }
  );

  // ============================================================================
  // CONTINUOUS TELEMETRY & AUTOMATED WORKERS
  // ============================================================================
  app.get('/api/v1/telemetry', (req: Request, res: Response) => {
    const { orgId } = getAuthContext(req);
    const checks = serverTelemetry.filter((t) => t.organizationId === orgId);
    return res.json({
      success: true,
      count: checks.length,
      checks,
    });
  });

  app.post('/api/v1/telemetry/sync', async (req: Request, res: Response) => {
    try {
      const { role, perspective } = getAuthContext(req);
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
  // GEMINI AI COMPLIANCE RISK SUMMARY & NATURAL LANGUAGE REMEDIATION
  // ============================================================================
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const riskSummaryCache = new Map<string, { expiresAt: number; payload: any }>();

  app.post('/api/v1/compliance/risk-summary', async (req: Request, res: Response) => {
    const {
      failingControls = [],
      organizationName = 'Acme Corp',
      activeFrameworks = ['SOC2', 'ISO27001', 'GDPR'],
      force = false,
    } = req.body;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        code: 'API_KEY_MISSING',
        error: 'Gemini API key is not configured. Please check your API key in Settings > Secrets.',
      });
    }

    const cacheKey = JSON.stringify({
      organizationName,
      activeFrameworks,
      controlCodes: failingControls.map((c: any) => `${c.code}:${c.primaryFailureStatus}`),
    });

    if (!force) {
      const cached = riskSummaryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({
          success: true,
          cached: true,
          data: cached.payload,
        });
      }
    }

    const prompt = `You are the Lead Compliance & Risk Intelligence Architect for Grimsky Readiness (founded by Caroline Ikiriinya).
Analyze the following high-priority failing compliance controls and telemetry check exceptions for the client organization:

Organization Name: ${organizationName}
Active Frameworks: ${activeFrameworks.join(', ')}

Failing Controls & Telemetry Check Findings:
${JSON.stringify(failingControls, null, 2)}

Provide an authoritative, executive-ready analysis:
1. "summary": A cohesive, authoritative, and concise executive "Risk Summary" paragraph (approx. 90-120 words) analyzing the systemic root cause, cross-framework exposure (citing relevant controls like SOC 2 CC6.1, ISO 27001, GDPR Art 28), and audit impact. Write in crisp corporate advisory prose (no filler, no markdown inside the string).
2. "executiveHeadline": A sharp, concise risk headline (under 12 words).
3. "urgencyLevel": "CRITICAL" | "HIGH" | "ELEVATED"
4. "estimatedRemediationDays": integer number of days to remediate (e.g., 2 to 5).
5. "overallRiskScore": integer between 60 and 95 reflecting audit exception likelihood.
6. "remediationSuggestions": An array containing one object for each failing control provided:
   - "controlCode": matching control code (e.g. cld1, ven1, ai1)
   - "controlTitle": control title
   - "priority": "CRITICAL" | "HIGH" | "MEDIUM"
   - "actionTitle": actionable imperative action title
   - "steps": clear step-by-step natural language engineering remediation instructions explaining exactly how an engineer should fix the issue in AWS, GitHub, or vendor policies.
   - "auditSafeguard": relevant compliance standards satisfied (e.g. SOC 2 CC6.1 / ISO 27001 A.9.4)
`;

    const requestConfig = {
      systemInstruction:
        'You are Grimsky Readiness Lead Compliance Architect (founded by Caroline Ikiriinya). You produce authoritative, technically rigorous audit risk assessments and actionable natural language engineering remediations for Fortune 500 and high-growth compliance audits.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: 'Cohesive executive risk summary paragraph analyzing root causes and audit exposure.',
          },
          executiveHeadline: {
            type: Type.STRING,
            description: 'Sharp risk headline under 12 words.',
          },
          urgencyLevel: {
            type: Type.STRING,
            description: 'Urgency: CRITICAL, HIGH, or ELEVATED.',
          },
          estimatedRemediationDays: {
            type: Type.INTEGER,
            description: 'Estimated remediation time in days.',
          },
          overallRiskScore: {
            type: Type.INTEGER,
            description: 'Audit risk index score from 1 to 100.',
          },
          remediationSuggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                controlCode: { type: Type.STRING },
                controlTitle: { type: Type.STRING },
                priority: { type: Type.STRING },
                actionTitle: { type: Type.STRING },
                steps: { type: Type.STRING },
                auditSafeguard: { type: Type.STRING },
              },
              required: ['controlCode', 'controlTitle', 'priority', 'actionTitle', 'steps', 'auditSafeguard'],
            },
          },
        },
        required: [
          'summary',
          'executiveHeadline',
          'urgencyLevel',
          'estimatedRemediationDays',
          'overallRiskScore',
          'remediationSuggestions',
        ],
      },
    };

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
    let lastError: any = null;

    for (const modelName of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: requestConfig,
        });

        const responseText = response.text;
        if (!responseText) {
          throw new Error('Empty response returned from Gemini API.');
        }

        const parsedData = JSON.parse(responseText);
        const payload = {
          ...parsedData,
          generatedAt: new Date().toISOString(),
          modelUsed: modelName,
          isFallback: false,
        };

        riskSummaryCache.set(cacheKey, {
          expiresAt: Date.now() + 15 * 60 * 1000,
          payload,
        });

        return res.json({
          success: true,
          data: payload,
        });
      } catch (apiErr: any) {
        lastError = apiErr;
        const msg = String(apiErr?.message || '');
        const status = apiErr?.status;
        const isQuotaOrRateLimit = status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        if (!isQuotaOrRateLimit) {
          break;
        }
      }
    }

    const errMsg = String(lastError?.message || 'Unable to generate risk summary.');
    const isQuota = lastError?.status === 429 || errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED');
    const isAuth =
      lastError?.status === 403 ||
      lastError?.status === 400 ||
      errMsg.includes('PERMISSION_DENIED') ||
      errMsg.includes('API_KEY_INVALID');

    if (isQuota) {
      return res.status(429).json({
        success: false,
        code: 'RESOURCE_EXHAUSTED',
        error:
          'Gemini API quota limit reached on the current tier. Wait briefly before retrying, or select a billing-enabled API key in Settings > Secrets to increase quota.',
      });
    }

    if (isAuth) {
      return res.status(403).json({
        success: false,
        code: 'API_KEY_INVALID',
        error: 'Gemini API authentication failed. Please check your API key in Settings > Secrets.',
      });
    }

    return res.status(502).json({
      success: false,
      code: 'UPSTREAM_ERROR',
      error: 'Unable to reach Gemini risk synthesis service right now. Please try again shortly.',
    });
  });

  // ============================================================================
  // AUDITOR TOKEN GATEWAY & SHARE TOKENS (/api/v1/auditor-share/:token)
  // ============================================================================
  app.get('/api/v1/auditor-tokens', (req: Request, res: Response) => {
    const { orgId, role } = getAuthContext(req);
    // Advisors and Clients can list all tokens
    const tokens = serverTokens.filter((t) => t.organizationId === orgId);
    return res.json({
      success: true,
      count: tokens.length,
      tokens,
    });
  });

  app.get('/api/v1/auditor-share/:token', (req: Request, res: Response) => {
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

  app.post('/api/v1/auditor-share', (req: Request, res: Response) => {
    const { role, perspective, orgId } = getAuthContext(req);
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
    const rawSecret = `grsk_aud_live_${Math.random().toString(36).substring(2, 12)}`;
    const randomHash = Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');

    const newToken = {
      id: `tok-${Date.now()}`,
      organizationId: data.organizationId || orgId,
      tokenHash: randomHash,
      tokenSecretDisplay: rawSecret,
      name: data.name,
      auditorFirm: data.auditorFirm,
      auditorEmail: data.auditorEmail,
      description: data.description || '',
      createdBy: `${perspective} (Caroline Ikiriinya)`,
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

  app.post('/api/v1/auditor-share/:id/revoke', (req: Request, res: Response) => {
    const { role, perspective } = getAuthContext(req);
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
  // BILLING & PLAN MANAGEMENT
  // ============================================================================
  app.post('/api/v1/billing/plan', (req: Request, res: Response) => {
    const { role, perspective } = getAuthContext(req);
    if (role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Only Advisor / Client owners can alter subscription billing plans.`,
        policyTriggered: 'org_update_owner_only',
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

    return res.json({
      success: true,
      message: `Subscription plan upgraded to ${plan} (${billingCycle}).`,
      organizationId,
      currentPlan: plan,
      billingCycle,
    });
  });

  // ============================================================================
  // RISKS REGISTRY & AUDIT LOGS
  // ============================================================================
  app.get('/api/v1/risks', (req: Request, res: Response) => {
    return res.json({ success: true, count: serverRisks.length, risks: serverRisks });
  });

  app.get('/api/v1/audit-logs', (req: Request, res: Response) => {
    return res.json({ success: true, count: serverAuditLogs.length, auditLogs: serverAuditLogs });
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

  app.get('/api/v1/admin/supabase/status', async (req: Request, res: Response) => {
    const { role, perspective } = getAuthContext(req);
    if (role !== 'OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Platform Administration Access Required)',
        message: `Role '${perspective}' (${role}) cannot inspect backend database connection diagnostics. Switch to Advisor or Client Admin.`,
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

  app.post('/api/v1/admin/supabase/diagnostics', async (req: Request, res: Response) => {
    const { role, perspective } = getAuthContext(req);
    if (role !== 'OWNER') {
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
