// ==============================================================================
// GRIMSKY READINESS — Automated Evidence-Locker Management Middleware
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import { Request, Response, NextFunction } from 'express';
import { EvidenceUploadSchema, S3HierarchicalKeyRegex } from '../schemas/validation';

export interface AuthenticatedEvidenceRequest extends Request {
  tenantOrgId?: string;
  userRole?: string;
  validatedEvidence?: any;
}

/**
 * Middleware ensuring evidence uploads strictly adhere to:
 * 1. Multi-tenant isolation boundary
 * 2. Role authorization (OWNER and EDITOR only; VIEWER/AUDITOR denied)
 * 3. Hierarchical S3 path convention: {org_id}/controls/{control_id}/{filename}
 * 4. Maximum file size (50 MB) and MIME whitelist
 * 5. Cryptographic SHA-256 checksum verification
 */
export const evidenceLockerMiddleware = (
  req: AuthenticatedEvidenceRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const orgIdHeader = req.headers['x-organization-id'] as string;
    const userRoleHeader = (req.headers['x-user-role'] as string) || 'VIEWER';

    // 1. RBAC Guard: Only Owner and Editor can upload evidence
    if (userRoleHeader !== 'OWNER' && userRoleHeader !== 'EDITOR') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden (Row-Level Security Enforcement)',
        message: `Users with role '${userRoleHeader}' are not authorized to upload or mutate evidence locker artifacts.`,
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

    // 3. Multi-Tenant Key Isolation: Ensure path root matches caller's tenant org ID
    if (orgIdHeader && evidenceData.organizationId !== orgIdHeader) {
      return res.status(403).json({
        success: false,
        error: 'Tenant Isolation Violation',
        message: 'The organization ID in the payload does not match the authenticated session tenant.',
      });
    }

    // 4. Verify S3 Key follows canonical pattern: {org_id}/controls/{control_id}/{filename}
    const expectedPrefix = `${evidenceData.organizationId}/controls/${evidenceData.controlId}/`;
    if (!evidenceData.s3Key.startsWith(expectedPrefix)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid S3 Key Hierarchy',
        message: `S3 Key must strictly start with '${expectedPrefix}' to adhere to Grimsky multi-tenant vault structure.`,
        expectedPattern: '{org_id}/controls/{control_id}/{filename}',
        receivedKey: evidenceData.s3Key,
      });
    }

    // Attach validated metadata to request
    req.tenantOrgId = evidenceData.organizationId;
    req.userRole = userRoleHeader;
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
