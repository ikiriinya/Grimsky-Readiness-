// ==============================================================================
// GRIMSKY READINESS — Zod Validation Schemas
// Founder & Lead Architect: Caroline Ikiriinya
// ==============================================================================

import { z } from 'zod';

// 1. Auditor Token Schemas
export const AuditorTokenParamSchema = z.object({
  token: z
    .string()
    .min(10, 'Token must be at least 10 characters')
    .max(128, 'Token cannot exceed 128 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Token contains invalid characters'),
});

export const CreateAuditorTokenSchema = z.object({
  organizationId: z.string().uuid('Invalid organization UUID'),
  name: z.string().min(3).max(128),
  auditorFirm: z.string().min(2).max(128),
  auditorEmail: z.string().email('Invalid auditor email address'),
  description: z.string().max(500).optional(),
  expiresInDays: z.number().int().min(1).max(365).default(90),
  allowedFrameworkCodes: z.array(z.string()).min(1, 'Must select at least one framework'),
  watermarkDownloads: z.boolean().default(true),
  canDownloadEvidence: z.boolean().default(true),
  canViewTelemetry: z.boolean().default(true),
  ipAllowlist: z.array(z.string()).default([]),
});

// 2. Hierarchical S3 Evidence Locker Schemas
// Convention: {org_id}/controls/{control_id}/{filename}
export const S3HierarchicalKeyRegex = /^[0-9a-fA-F-]{36}\/controls\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/;

export const EvidenceUploadSchema = z.object({
  organizationId: z.string().uuid('Invalid organization UUID'),
  controlId: z.string().min(3).max(64),
  originalFilename: z
    .string()
    .min(1)
    .max(255)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Filename must contain only alphanumeric, underscores, dots or hyphens'),
  mimeType: z.enum([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'application/json',
    'text/csv',
    'application/zip',
  ]),
  fileSizeBytes: z.number().int().positive().max(52428800, 'File size exceeds 50MB limit'),
  sha256Checksum: z
    .string()
    .length(64, 'SHA-256 must be a 64-character hexadecimal digest')
    .regex(/^[a-fA-F0-9]{64}$/, 'Invalid SHA-256 hex string'),
  s3Key: z.string().regex(S3HierarchicalKeyRegex, 'S3 Key must follow pattern: {org_id}/controls/{control_id}/{filename}'),
  version: z.number().int().min(1).default(1),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid until must be YYYY-MM-DD').optional(),
});

// 3. Telemetry Worker Trigger Schema
export const TelemetrySyncSchema = z.object({
  organizationId: z.string().uuid('Invalid organization UUID'),
  connectors: z
    .array(z.enum(['AWS', 'GITHUB', 'GOOGLE_WORKSPACE', 'MDM_FLEET', 'OKTA']))
    .min(1, 'Must specify at least one connector to sync'),
  forceFullScan: z.boolean().default(false),
});

// 4. Billing & Plan Management Schema
export const BillingPlanUpdateSchema = z.object({
  organizationId: z.string().uuid('Invalid organization UUID'),
  plan: z.enum(['STARTER', 'GROWTH_TIER', 'ENTERPRISE_ANNUAL', 'CUSTOM_AUDIT_READY']),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']).default('ANNUAL'),
  billingEmail: z.string().email().optional(),
});

// 5. Control Status Update Schema
export const ControlStatusUpdateSchema = z.object({
  organizationId: z.string().uuid('Invalid organization UUID'),
  controlId: z.string().min(3),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'IMPLEMENTED', 'EXCLUDED']),
  implementationNotes: z.string().max(2000).optional(),
});
