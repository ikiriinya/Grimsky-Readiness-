// ==============================================================================
// GRIMSKY READINESS — Automated Evidence-Locker Management Middleware
// Founder & Lead Architect: Caroline Ikiriinya
//
// Enforces:
// 1. Verified authentication & RBAC via req.grimskyAuth (never trusts raw role headers)
// 2. Multi-tenant isolation boundary against authorized organization IDs
// 3. Hierarchical storage path convention: {org_id}/controls/{control_id}/{filename}
// 4. Maximum file size (50 MB), MIME allowlist, and SHA-256 checksum validation
// ==============================================================================

import { Response, NextFunction } from 'express';
import { EvidenceUploadSchema } from '../schemas/validation';
import { GrimskyAuthenticatedRequest } from './authMiddleware';

export interface AuthenticatedEvidenceRequest extends GrimskyAuthenticatedRequest {
  tenantOrgId?: string;
  userRole?: string;
  validatedEvidence?: any;
}

export const evidenceLockerMiddleware = (
  req: AuthenticatedEvidenceRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const auth = req.grimskyAuth;
    if (!auth || !auth.authenticated) {
      return res.status(401).json({
        success: false,
        error: 'Authentication Required',
        message: 'A valid authenticated session is required to upload evidence artifacts.',
      });
    }

    // 1. Verified RBAC Guard: requires evidence.write or platform.admin (VIEWER/AUDITOR denied)
    const canUpload =
      auth.isPlatformAdmin ||
      auth.permissions.includes('evidence.write') ||
      auth.legacyRole === 'OWNER' ||
      auth.legacyRole === 'EDITOR';

    if (!canUpload || auth.effectiveRole === 'AUDITOR' || auth.effectiveRole === 'VIEWER') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Role '${auth.effectiveRole}' is not authorized to upload or mutate evidence locker artifacts.`,
        policyTriggered: 'evidence_insert_owner_editor',
      });
    }

    // 2. Validate request body against Zod EvidenceUploadSchema
    const parseResult = EvidenceUploadSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'Evidence Validation Error',
        details: parseResult.error.flatten(),
      });
    }

    const evidenceData = parseResult.data;

    // 3. Multi-Tenant Isolation: ensure target organization is authorized for caller
    const isAuthorizedOrg =
      auth.isPlatformAdmin ||
      auth.authorizedOrganizationIds.includes(evidenceData.organizationId) ||
      auth.organizationId === evidenceData.organizationId;

    if (!isAuthorizedOrg) {
      return res.status(403).json({
        success: false,
        error: 'Tenant Isolation Violation',
        message:
          'The organization ID in the payload is outside your authenticated organization memberships.',
      });
    }

    // 4. Verify S3/Storage Key follows canonical pattern: {org_id}/controls/{control_id}/{filename}
    const expectedPrefix = `${evidenceData.organizationId}/controls/${evidenceData.controlId}/`;
    if (!evidenceData.s3Key.startsWith(expectedPrefix)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid S3 Key Hierarchy',
        message: `Storage key must start with '${expectedPrefix}' to preserve Grimsky multi-tenant vault isolation.`,
        expectedPattern: '{org_id}/controls/{control_id}/{filename}',
        receivedKey: evidenceData.s3Key,
      });
    }

    req.tenantOrgId = evidenceData.organizationId;
    req.userRole = auth.legacyRole;
    req.validatedEvidence = evidenceData;

    next();
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: 'Evidence Locker Middleware Internal Error',
      message: err.message,
    });
  }
};
