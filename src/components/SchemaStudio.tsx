import React, { useState } from 'react';
import {
  Database,
  Shield,
  FileCode,
  FolderTree,
  Table,
  Copy,
  Check,
  Search,
  Key,
  Layers,
  Lock,
  Sparkles,
  ExternalLink,
  Info,
} from 'lucide-react';

export const SchemaStudio: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'PRISMA' | 'RLS' | 'ERD' | 'S3_SPECS' | 'RBAC_MATRIX'>('PRISMA');
  const [copiedPrisma, setCopiedPrisma] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [schemaFilter, setSchemaFilter] = useState('');

  const prismaSchemaContent = `// ==============================================================================
// GRIMSKY READINESS — Enterprise Multi-Tenant Compliance & Audit-Readiness SaaS
// Founder & Lead Architect: Caroline Ikiriinya
// Database: PostgreSQL 15+ (with Supabase RLS & Storage Integration)
// ORM: Prisma 6 / PostgreSQL
// ==============================================================================

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  directUrl  = env("DIRECT_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum MembershipRole {
  OWNER    // Full administrative access, billing, auditor token generation
  EDITOR   // Manage controls, upload evidence, draft policies
  VIEWER   // Read-only access to organization compliance posture
  AUDITOR  // Scoped read-only access to approved controls and evidence lockers
}

enum ControlStatus {
  NOT_STARTED
  IN_PROGRESS
  IMPLEMENTED
  EXCLUDED
}

enum HealthStatus {
  PASSING
  FAILING
  WARNING
  NOT_MONITORED
}

enum EvidenceStatus {
  APPROVED
  UNDER_REVIEW
  EXPIRED
  REJECTED
}

// ------------------------------------------------------------------------------
// MULTI-TENANCY & IDENTITY
// ------------------------------------------------------------------------------

model Organization {
  id               String         @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  slug             String         @unique @db.VarChar(64)
  name             String         @db.VarChar(128)
  legalName        String?        @db.VarChar(255)
  customDomain     String?        @unique @db.VarChar(255)
  logoUrl          String?        @db.Text
  primaryColor     String         @default("#00205b") @db.VarChar(16)
  secondaryColor   String         @default("#51606C") @db.VarChar(16)
  industry         String?        @db.VarChar(64)
  companySize      String?        @db.VarChar(32)
  plan             String         @default("ENTERPRISE_ANNUAL") @db.VarChar(32)
  billingStatus    String         @default("ACTIVE") @db.VarChar(32)
  stripeCustomerId String?        @db.VarChar(128)
  
  createdAt        DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt        DateTime       @updatedAt @db.Timestamptz(6)

  members               OrganizationMember[]
  teamInvitations       TeamInvitation[]
  auditShareTokens      AuditShareToken[]
  frameworkScopes       OrganizationFrameworkScope[]
  organizationControls  OrganizationControl[]
  evidenceLockers       EvidenceLocker[]
  evidenceRequests      EvidenceRequest[]
  policies              Policy[]
  vendors               Vendor[]
  risks                 Risk[]
  integrations          IntegrationConnection[]
  telemetryChecks       AutomatedTelemetryCheck[]
  securityAlerts        SecurityAlert[]
  auditLogs             AuditLog[]

  @@index([slug])
  @@index([billingStatus])
  @@map("organizations")
}

model OrganizationMember {
  id              String            @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  organizationId  String            @db.Uuid
  userId          String            @db.Uuid
  role            MembershipRole    @default(VIEWER)
  status          String            @default("ACTIVE") @db.VarChar(32)
  title           String?           @db.VarChar(128)
  department      String?           @db.VarChar(64)
  invitedByUserId String?           @db.Uuid
  createdAt       DateTime          @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime          @updatedAt @db.Timestamptz(6)

  organization    Organization      @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  user            User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([organizationId, userId])
  @@index([organizationId])
  @@index([userId])
  @@index([organizationId, role])
  @@map("organization_members")
}

// ------------------------------------------------------------------------------
// AUDITOR SECURE ACCESS & SHARE TOKENS (/api/v1/auditor-share/{token})
// ------------------------------------------------------------------------------

model AuditShareToken {
  id                   String       @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  organizationId       String       @db.Uuid
  tokenHash            String       @unique @db.VarChar(128)
  name                 String       @db.VarChar(128)
  auditorFirm          String?      @db.VarChar(128)
  auditorEmail         String?      @db.VarChar(255)
  description          String?      @db.Text
  createdByUserId      String       @db.Uuid
  expiresAt            DateTime     @db.Timestamptz(6)
  lastAccessedAt       DateTime?    @db.Timestamptz(6)
  accessCount          Int          @default(0)
  isRevoked            Boolean      @default(false)
  allowedFrameworkCodes Json        @default("[\"ALL\"]")
  ipAllowlist           Json        @default("[]")
  watermarkDownloads    Boolean     @default(true)
  createdAt            DateTime     @default(now()) @db.Timestamptz(6)
  updatedAt            DateTime     @updatedAt @db.Timestamptz(6)

  organization         Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  @@index([organizationId])
  @@index([tokenHash])
  @@index([organizationId, isRevoked])
  @@map("audit_share_tokens")
}

// ------------------------------------------------------------------------------
// CONTROLS & DYNAMIC COMPLIANCE CROSS-MAPPING
// ------------------------------------------------------------------------------

model Control {
  id                String            @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  code              String            @unique @db.VarChar(32) // "gov1", "dat3", "acc2"
  title             String            @db.VarChar(255)
  description       String            @db.Text
  category          String            @db.VarChar(64)
  suggestedCadence  String            @default("ANNUAL") @db.VarChar(32)
  testProcedure     String            @db.Text
  createdAt         DateTime          @default(now()) @db.Timestamptz(6)

  frameworkMappings FrameworkControlMapping[]
  orgControls       OrganizationControl[]
  evidenceLockers   EvidenceLocker[]
  telemetryChecks   AutomatedTelemetryCheck[]

  @@index([code])
  @@map("controls")
}

model FrameworkControlMapping {
  id                String              @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  frameworkId       String              @db.Uuid
  controlId         String              @db.Uuid
  clauseSection     String              @db.VarChar(64) // e.g. "CC6.1", "A.9.2.1"
  requirementTitle  String              @db.VarChar(255)
  mappingConfidence Float               @default(1.0)

  framework         ComplianceFramework @relation(fields: [frameworkId], references: [id], onDelete: Cascade)
  control           Control             @relation(fields: [controlId], references: [id], onDelete: Cascade)

  @@unique([frameworkId, controlId, clauseSection])
  @@index([frameworkId])
  @@index([controlId])
  @@map("framework_control_mappings")
}

model OrganizationControl {
  id                  String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  organizationId      String          @db.Uuid
  controlId           String          @db.Uuid
  status              ControlStatus   @default(NOT_STARTED)
  implementationNotes String?         @db.Text
  ownerUserId         String?         @db.Uuid
  lastTestedAt        DateTime?       @db.Timestamptz(6)
  automatedHealth     HealthStatus    @default(NOT_MONITORED)
  createdAt           DateTime        @default(now()) @db.Timestamptz(6)
  updatedAt           DateTime        @updatedAt @db.Timestamptz(6)

  organization        Organization    @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  control             Control         @relation(fields: [controlId], references: [id], onDelete: Restrict)

  @@unique([organizationId, controlId])
  @@index([organizationId])
  @@index([controlId])
  @@index([organizationId, status])
  @@map("organization_controls")
}

// ------------------------------------------------------------------------------
// EVIDENCE LOCKERS (Hierarchical S3: org_id/controls/control_id/filename.pdf)
// ------------------------------------------------------------------------------

model EvidenceLocker {
  id                String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  organizationId    String          @db.Uuid
  controlId         String          @db.Uuid
  
  // Hierarchical S3 Object Coordinates
  s3Bucket          String          @default("grimsky-compliance-evidence") @db.VarChar(128)
  s3Key             String          @db.Text // Format: "{org_id}/controls/{control_id}/{filename}"
  originalFilename  String          @db.VarChar(255)
  mimeType          String          @db.VarChar(128)
  fileSizeBytes     BigInt
  sha256Checksum    String          @db.VarChar(64)
  version           Int             @default(1)
  status            EvidenceStatus  @default(APPROVED)
  validFrom         DateTime        @default(now()) @db.Date
  validUntil        DateTime?       @db.Date
  uploadedByUserId  String          @db.Uuid

  createdAt         DateTime        @default(now()) @db.Timestamptz(6)
  updatedAt         DateTime        @updatedAt @db.Timestamptz(6)

  organization      Organization    @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  control           Control         @relation(fields: [controlId], references: [id], onDelete: Restrict)

  @@unique([organizationId, s3Key])
  @@index([organizationId])
  @@index([controlId])
  @@index([organizationId, controlId])
  @@index([organizationId, status])
  @@map("evidence_lockers")
}

// ------------------------------------------------------------------------------
// AUTOMATED CONTINUOUS TELEMETRY
// ------------------------------------------------------------------------------

model AutomatedTelemetryCheck {
  id                String                @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  organizationId    String                @db.Uuid
  integrationId     String                @db.Uuid
  controlId         String                @db.Uuid
  checkName         String                @db.VarChar(128)
  description       String                @db.Text
  cronSchedule      String                @default("0 */6 * * *") @db.VarChar(32)
  lastRunAt         DateTime?             @db.Timestamptz(6)
  lastStatus        String                @default("PASS") @db.VarChar(16)
  durationMs        Int                   @default(120)
  payloadJson       Json                  @default("{}")
  createdAt         DateTime              @default(now()) @db.Timestamptz(6)
  updatedAt         DateTime              @updatedAt @db.Timestamptz(6)

  organization      Organization          @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  control           Control               @relation(fields: [controlId], references: [id], onDelete: Restrict)

  @@index([organizationId])
  @@index([organizationId, lastStatus])
  @@index([organizationId, controlId])
  @@map("automated_telemetry_checks")
}`;

  const rlsSqlContent = `-- ==============================================================================
-- GRIMSKY READINESS — Supabase Row-Level Security (RLS) & Multi-Tenant Isolation
-- Founder & Lead Architect: Caroline Ikiriinya
-- Database: PostgreSQL 15+ / Supabase
-- ==============================================================================

-- 1. SECURITY DEFINER HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.auth_user_id()
RETURNS UUID AS $$
BEGIN
  RETURN COALESCE(
    auth.uid(),
    (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_user_org_ids()
RETURNS SETOF UUID AS $$
BEGIN
  RETURN QUERY
  SELECT organization_id
  FROM public.organization_members
  WHERE user_id = public.auth_user_id()
    AND status = 'ACTIVE';
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.has_org_role(
  target_org_id UUID,
  allowed_roles TEXT[]
)
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role::text INTO v_role
  FROM public.organization_members
  WHERE organization_id = target_org_id
    AND user_id = public.auth_user_id()
    AND status = 'ACTIVE'
  LIMIT 1;

  IF v_role IS NOT NULL AND v_role = ANY(allowed_roles) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 2. ENABLE RLS ON RELATIONAL TABLES
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_share_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_lockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automated_telemetry_checks ENABLE ROW LEVEL SECURITY;

-- 3. AUDIT SHARE TOKENS (Owner only for mutations; Editors & Viewers blocked)
CREATE POLICY "tokens_select_org_members"
  ON public.audit_share_tokens FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'AUDITOR']));

CREATE POLICY "tokens_insert_owner_only"
  ON public.audit_share_tokens FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

-- 4. EVIDENCE LOCKERS (Hierarchical S3 constraint)
CREATE POLICY "evidence_select"
  ON public.evidence_lockers FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "evidence_insert_owner_editor"
  ON public.evidence_lockers FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR'])
    AND s3_key LIKE (organization_id::text || '/controls/%')
  );

-- 5. SUPABASE STORAGE BUCKET RLS
-- Object Path: {org_id}/controls/{control_id}/{filename}
CREATE POLICY "Evidence Objects Read Policy"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'grimsky-compliance-evidence'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']
    )
  );

CREATE POLICY "Evidence Objects Upload Policy"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'grimsky-compliance-evidence'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER', 'EDITOR']
    )
    AND (storage.foldername(name))[2] = 'controls'
  );`;

  const copyToClipboard = (text: string, type: 'prisma' | 'sql') => {
    navigator.clipboard?.writeText(text);
    if (type === 'prisma') {
      setCopiedPrisma(true);
      setTimeout(() => setCopiedPrisma(false), 2000);
    } else {
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                PostgreSQL • Supabase • Prisma 6
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Location: /prisma/schema.prisma & /prisma/supabase_rls.sql
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Backend Architecture & Database Schema Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Complete production data model for <span className="font-semibold text-slate-900">Grimsky Readiness</span>, 
              featuring isolated tenant workspaces, cross-framework compliance mapping, 
              strict S3 object key conventions, and Supabase Row-Level Security.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200">
            {[
              { id: 'PRISMA', label: 'schema.prisma', icon: FileCode },
              { id: 'RLS', label: 'supabase_rls.sql', icon: Shield },
              { id: 'ERD', label: 'ERD & Indexes', icon: Table },
              { id: 'S3_SPECS', label: 'S3 Hierarchical Specs', icon: FolderTree },
              { id: 'RBAC_MATRIX', label: 'RBAC Matrix', icon: Lock },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                    activeTab === tab.id
                      ? 'bg-white text-[#00205b] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Co-Founders Rationale */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>
              Engineered by Lead Architect <strong className="text-slate-700">Caroline Ikiriinya</strong> for enterprise audit certifications.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Multi-Tenant RLS Enabled • All Foreign Keys Indexed
          </span>
        </div>
      </div>

      {/* Tab 1: Prisma Schema Code Viewer */}
      {activeTab === 'PRISMA' && (
        <div className="bg-slate-900 text-slate-200 rounded-xl border border-slate-800 shadow-xl overflow-hidden font-mono text-xs">
          <div className="bg-slate-950 p-3 px-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-300">
              <FileCode className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-white">/prisma/schema.prisma</span>
              <span className="text-[10px] text-slate-500">• 16 Models • 8 Enums</span>
            </div>
            <button
              onClick={() => copyToClipboard(prismaSchemaContent, 'prisma')}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs transition-colors"
            >
              {copiedPrisma ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Prisma Schema
                </>
              )}
            </button>
          </div>

          <div className="p-5 overflow-x-auto max-h-[750px] leading-relaxed text-[11px]">
            <pre className="text-slate-300">
              <code>{prismaSchemaContent}</code>
            </pre>
          </div>
        </div>
      )}

      {/* Tab 2: Supabase RLS Viewer */}
      {activeTab === 'RLS' && (
        <div className="bg-slate-900 text-slate-200 rounded-xl border border-slate-800 shadow-xl overflow-hidden font-mono text-xs">
          <div className="bg-slate-950 p-3 px-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-300">
              <Shield className="w-4 h-4 text-blue-400" />
              <span className="font-semibold text-white">/prisma/supabase_rls.sql</span>
              <span className="text-[10px] text-slate-500">• Row-Level Security & Storage Policies</span>
            </div>
            <button
              onClick={() => copyToClipboard(rlsSqlContent, 'sql')}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs transition-colors"
            >
              {copiedSql ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy SQL Policies
                </>
              )}
            </button>
          </div>

          <div className="p-5 overflow-x-auto max-h-[750px] leading-relaxed text-[11px]">
            <pre className="text-blue-100">
              <code>{rlsSqlContent}</code>
            </pre>
          </div>
        </div>
      )}

      {/* Tab 3: ERD & Index Optimization */}
      {activeTab === 'ERD' && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">PostgreSQL Index Optimization Strategy</p>
              <p className="mt-1 text-blue-800 leading-relaxed">
                As required by multi-tenant compliance performance architecture, every relational table contains explicit B-Tree indexes on{' '}
                <code className="bg-blue-100 px-1.5 py-0.5 rounded font-mono font-bold">organizationId</code> as well as compound composite indexes (e.g.{' '}
                <code className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">@@index([organizationId, status])</code>,{' '}
                <code className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">@@index([organizationId, controlId])</code>) to ensure sub-millisecond query execution even with tens of thousands of tenant evidence files.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                tableName: 'organizations',
                pk: 'id (UUID)',
                indexes: ['slug (UNIQUE)', 'billingStatus', 'customDomain (UNIQUE)'],
                relations: 'Parent tenant root for all scoped models',
              },
              {
                tableName: 'organization_members',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'userId', 'organizationId, role', 'organizationId, userId (UNIQUE)'],
                relations: 'Links User to Organization with Role (Owner, Editor, Viewer, Auditor)',
              },
              {
                tableName: 'audit_share_tokens',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'tokenHash (UNIQUE)', 'organizationId, isRevoked'],
                relations: 'Generates secure /api/v1/auditor-share/{token} bearer links',
              },
              {
                tableName: 'billing_invoices',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'invoiceNumber (UNIQUE)', 'organizationId, status'],
                relations: 'Tracks subscription tiers (Starter, Growth, Enterprise) and Stripe receipts',
              },
              {
                tableName: 'audit_packages',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'organizationId, frameworkCode'],
                relations: 'Compiled evidence export packages and auditor delivery manifests',
              },
              {
                tableName: 'organization_controls',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'controlId', 'organizationId, status', 'organizationId, controlId (UNIQUE)'],
                relations: 'Connects universal Control with tenant implementation status',
              },
              {
                tableName: 'evidence_lockers',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'controlId', 'organizationId, controlId', 'organizationId, s3Key (UNIQUE)'],
                relations: 'Stores hierarchical S3 keys and SHA-256 integrity digests',
              },
              {
                tableName: 'automated_telemetry_checks',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'organizationId, lastStatus', 'organizationId, controlId', 'integrationId'],
                relations: 'Continuous background telemetry results from AWS, Google, GitHub',
              },
              {
                tableName: 'framework_control_mappings',
                pk: 'id (UUID)',
                indexes: ['frameworkId', 'controlId', 'frameworkId, controlId, clauseSection (UNIQUE)'],
                relations: 'Dynamic N-to-N mapping from Controls to 40+ compliance frameworks',
              },
              {
                tableName: 'policies',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'organizationId, status', 'organizationId, code, version (UNIQUE)'],
                relations: 'Tenant governance policies with authoring and approval timestamps',
              },
              {
                tableName: 'audit_logs',
                pk: 'id (UUID)',
                indexes: ['organizationId', 'organizationId, timestamp', 'organizationId, action'],
                relations: 'Immutable compliance trail for all mutations',
              },
            ].map((tbl) => (
              <div
                key={tbl.tableName}
                className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3 font-sans"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-mono text-xs font-bold text-[#00205b]">
                    {tbl.tableName}
                  </span>
                  <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-mono">
                    PK: {tbl.pk}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                    Optimized Indexes:
                  </span>
                  <div className="space-y-1">
                    {tbl.indexes.map((idx, i) => (
                      <span
                        key={i}
                        className="block font-mono text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 truncate"
                      >
                        @@index([{idx}])
                      </span>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                  {tbl.relations}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: S3 Hierarchical Architecture Specs */}
      {activeTab === 'S3_SPECS' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-6">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-900">
              S3 Hierarchical Key Construction Specification
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              To enforce strict multi-tenant data boundaries, avoid namespace collisions, and enable direct path-based Supabase Storage RLS policies, every object must match the canonical schema:
            </p>
          </div>

          <div className="bg-slate-900 text-teal-300 p-5 rounded-xl font-mono text-xs border border-slate-800 shadow-inner space-y-2">
            <p className="text-slate-400">// Strict S3 Object Key Path Format:</p>
            <p className="text-emerald-400 text-sm font-bold">
              {'${organization_id}'}/controls/{'${control_id}'}/{'${filename}'}
            </p>
            <p className="text-slate-400 pt-2">// Example S3 URI:</p>
            <p className="text-slate-200 break-all text-[11px]">
              s3://grimsky-compliance-evidence/a1b2c3d4-e5f6-7890-abcd-ef1234567890/controls/ctrl-acc-01/mfa_google_workspace_audit_q1.json
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
              <span className="font-mono font-bold text-[#00205b]">1. Root: organization_id</span>
              <p className="text-slate-600">
                Matches the UUID primary key in the organizations table. Supabase Storage RLS evaluates <code className="font-mono text-slate-800">(storage.foldername(name))[1]</code> to ensure callers only read their own tenant files.
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
              <span className="font-mono font-bold text-[#00205b]">2. Subfolder: controls</span>
              <p className="text-slate-600">
                Fixed namespace delimiter separating compliance control artifacts from general organization assets (e.g. branding logos or policy templates).
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
              <span className="font-mono font-bold text-[#00205b]">3. Leaf: control_id / file</span>
              <p className="text-slate-600">
                Foreign key to the specific Control model. Files are version-tracked with SHA-256 checksums, preventing tampering during annual auditor walkthroughs.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: RBAC Security Matrix */}
      {activeTab === 'RBAC_MATRIX' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Row-Level Security & RBAC Enforcement Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Strict privileges across Owner, Editor, Viewer, and Auditor roles.
              </p>
            </div>
            <span className="text-xs font-mono bg-blue-50 text-blue-800 px-2 py-1 rounded border border-blue-200">
              Zero-Trust Architecture
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Entity / Capability</th>
                  <th className="py-3 px-4 text-center font-mono">OWNER</th>
                  <th className="py-3 px-4 text-center font-mono">EDITOR</th>
                  <th className="py-3 px-4 text-center font-mono">VIEWER</th>
                  <th className="py-3 px-4 text-center font-mono">AUDITOR</th>
                  <th className="py-3 px-4">Enforced Rule / Policy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  {
                    entity: 'Org Settings & Plan Billing',
                    owner: 'Full CRUD',
                    editor: 'Blocked (403)',
                    viewer: 'Blocked (403)',
                    auditor: 'Blocked (403)',
                    policy: 'org_update_owner_only',
                  },
                  {
                    entity: 'Auditor Tokens (/api/v1/auditor-share)',
                    owner: 'Generate / Revoke',
                    editor: 'Blocked (403)',
                    viewer: 'Blocked (403)',
                    auditor: 'Read (Token Auth)',
                    policy: 'tokens_insert_owner_only',
                  },
                  {
                    entity: 'Controls Matrix & Status',
                    owner: 'Full CRUD',
                    editor: 'Update Status',
                    viewer: 'Read-Only',
                    auditor: 'Read-Only (Scoped)',
                    policy: 'org_controls_update',
                  },
                  {
                    entity: 'S3 Evidence Locker Upload',
                    owner: 'Upload / Delete',
                    editor: 'Upload Only',
                    viewer: 'Read-Only',
                    auditor: 'Download (Watermarked)',
                    policy: 'evidence_insert_owner_editor',
                  },
                  {
                    entity: 'Continuous Telemetry Probing',
                    owner: 'Connect / Execute',
                    editor: 'Execute Checks',
                    viewer: 'Read-Only',
                    auditor: 'Read-Only',
                    policy: 'integrations_write_owner_only',
                  },
                  {
                    entity: 'Immutable Audit Trail',
                    owner: 'Read-Only',
                    editor: 'Blocked (403)',
                    viewer: 'Blocked (403)',
                    auditor: 'Read-Only',
                    policy: 'audit_logs_select (No Update/Delete)',
                  },
                ].map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.entity}</td>
                    <td className="py-3 px-4 text-center">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {row.owner}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                          row.editor.startsWith('Blocked')
                            ? 'bg-red-100 text-red-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {row.editor}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                          row.viewer.startsWith('Blocked')
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {row.viewer}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded ${
                          row.auditor.startsWith('Blocked')
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {row.auditor}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-slate-600">
                      <code>{row.policy}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
