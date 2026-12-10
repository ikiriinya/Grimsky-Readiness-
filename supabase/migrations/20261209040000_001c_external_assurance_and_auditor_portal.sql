-- ==============================================================================
-- GRIMSKY READINESS — Migration 001c: Independent External Assurance,
-- Audit Firms, Grimsky Auditor Portal & Unified RBAC Permission Catalog
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 3rd (AFTER 001 and 001b).
-- Do NOT modify Migration 001. Do NOT auto-execute remotely without approval.
--
-- Architectural Guarantees Enforced at Database Layer:
--   - Establishes 13 dedicated External Assurance & Auditor Portal tables:
--       1.  public.audit_firms
--       2.  public.audit_firm_memberships
--       3.  public.external_audit_engagements
--       4.  public.audit_engagement_members
--       5.  public.audit_scopes
--       6.  public.evidence_access_permissions
--       7.  public.external_evidence_requests
--       8.  public.independent_control_tests
--       9.  public.independent_audit_findings
--       10. public.management_responses
--       11. public.confidential_audit_workpapers
--       12. public.independent_audit_reports
--       13. public.audit_access_logs
--   - Seeds canonical operational + assurance permissions using Migration 001
--     columns (code, resource, action, description) and binds least-privilege
--     role_permissions across OWNER, ADMIN, COMPLIANCE_MANAGER, EDITOR, VIEWER,
--     ADVISOR, and INTERNAL_AUDITOR (AUDITOR retains ZERO broad permissions).
--   - Enforces composite foreign keys (engagement_id, organization_id[, audit_firm_id])
--     to prevent cross-tenant or cross-engagement linkage.
--   - Hardens lifecycle-aware authorization helpers (including consistent
--     access_expires_at enforcement across ALL roles and operational checks on
--     external assurance and advisor sessions).
--   - Enforces auditor independence, workpaper isolation, and append-only audit logs.
-- ==============================================================================

-- Executed outside transaction block so PostgreSQL allows immediate reference
-- in subsequent seed statements inside BEGIN ... COMMIT.
ALTER TYPE public.membership_role ADD VALUE IF NOT EXISTS 'INTERNAL_AUDITOR';

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. DOMAIN ENUMS (IDEMPOTENT)
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.audit_firm_status AS ENUM (
    'PENDING_VERIFICATION',
    'VERIFIED_ACTIVE',
    'SUSPENDED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.audit_firm_member_role AS ENUM (
    'FIRM_ADMIN',
    'LEAD_AUDITOR',
    'ENGAGEMENT_TEAM_MEMBER',
    'QUALITY_REVIEWER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.external_audit_engagement_status AS ENUM (
    'DRAFT_SCOPING',
    'PENDING_AUTHORIZATION',
    'ACTIVE',
    'FIELDWORK_COMPLETE',
    'REPORT_ISSUED',
    'EXPIRED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.external_audit_engagement_type AS ENUM (
    'SOC2_TYPE_I',
    'SOC2_TYPE_II',
    'ISO27001_CERTIFICATION',
    'ISO27001_SURVEILLANCE',
    'HIPAA_INDEPENDENT_ASSESSMENT',
    'PCI_DSS_ROC',
    'GDPR_DPIA_ASSURANCE',
    'KDPA_COMPLIANCE_AUDIT',
    'CUSTOM_INDEPENDENT_ASSURANCE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.external_finding_severity AS ENUM (
    'CRITICAL',
    'HIGH',
    'MEDIUM',
    'LOW',
    'OBSERVATION'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.external_finding_status AS ENUM (
    'OPEN',
    'MANAGEMENT_RESPONSE_SUBMITTED',
    'REMEDIATION_UNDER_AUDITOR_REVIEW',
    'VERIFIED_RESOLVED',
    'UNRESOLVED_CARRIED_TO_REPORT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.external_test_conclusion AS ENUM (
    'OPERATING_EFFECTIVELY',
    'EXCEPTION_NOTED',
    'DEFICIENCY',
    'MATERIAL_WEAKNESS',
    'NOT_TESTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.independent_report_opinion AS ENUM (
    'UNQUALIFIED_OPINION',
    'QUALIFIED_OPINION',
    'ADVERSE_OPINION',
    'ATTESTATION_ISSUED',
    'DRAFT_IN_PROGRESS'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 2. SEED UNIFIED OPERATIONAL + ASSURANCE RBAC PERMISSIONS & INTERNAL_AUDITOR
--    Strictly matches Migration 001 columns:
--      public.permissions(code, resource, action, description)
--      public.roles(tenant_id, code, membership_role, name, description, is_system_role)
-- -----------------------------------------------------------------------------
INSERT INTO public.permissions (code, resource, action, description)
VALUES
  -- Controls
  ('controls.read',           'control',          'read',     'View organization controls and obligation mappings'),
  ('controls.create',         'control',          'create',   'Create organization controls and applicability mappings'),
  ('controls.write',          'control',          'write',    'Update organization controls and applicability mappings'),
  ('controls.delete',         'control',          'delete',   'Delete organization controls and applicability mappings'),
  -- Assessments & Readiness Engine (GRAM)
  ('assessments.read',        'assessment',       'read',     'View assessment instances, indicator evaluations, readiness gates, and snapshots'),
  ('assessments.create',      'assessment',       'create',   'Create multi-scope assessment instances and scope controls'),
  ('assessments.write',       'assessment',       'write',    'Edit assessment scoping, indicator self-assessments, and observations'),
  ('assessments.validate',    'assessment',       'validate', 'Perform independent advisor validation of assessments and readiness gates'),
  ('assessments.publish',     'assessment',       'publish',  'Approve and lock immutable historical assessment snapshots'),
  -- Shared Documents & Evidence
  ('evidence.read',           'evidence',         'read',     'View organization shared documents, versions, and control evidence links'),
  ('evidence.upload',         'evidence',         'upload',   'Upload new unverified documents and link evidence to controls'),
  ('evidence.write',          'evidence',         'write',    'Edit evidence metadata and manage control evidence links'),
  ('evidence.verify',         'evidence',         'verify',   'Independently verify or reject uploaded compliance evidence (subject to SoD)'),
  ('evidence.delete',         'evidence',         'delete',   'Delete unverified or archived documents and evidence links'),
  -- Common Approval Infrastructure
  ('approvals.read',          'approval',         'read',     'View approval records and immutable decision history'),
  ('approvals.submit',        'approval',         'submit',   'Submit records for independent governance approval'),
  ('approvals.decide',        'approval',         'decide',   'Approve, reject, or return submitted records (subject to SoD)'),
  -- Risk & Vendors
  ('risks.read',              'risk',             'read',     'View risk register items, risk-control mappings, and vendor risk assessments'),
  ('risks.write',             'risk',             'write',    'Create and update risk register items, mappings, and third-party vendors'),
  ('risks.accept',            'risk',             'accept',   'Formally accept residual risk exposures (executive governance authority)'),
  ('risks.delete',            'risk',             'delete',   'Delete draft risk register items or vendor records'),
  -- Governance Policies & Workforce
  ('policies.read',           'policy',           'read',     'View governance policies and policy versions'),
  ('policies.write',          'policy',           'write',    'Author and edit draft governance policies and versions'),
  ('policies.approve',        'policy',           'approve',  'Approve and publish effective governance policies (subject to SoD)'),
  ('workforce.read',          'workforce',        'read',     'View workforce roster, training records, and policy attestations'),
  ('workforce.manage',        'workforce',        'manage',   'Manage workforce roster, training assignments, and attestation tracking'),
  -- Trust Center
  ('trust.read',              'trust',            'read',     'View Trust Center profile, disclosures, and due diligence requests'),
  ('trust.write',             'trust',            'write',    'Manage draft Trust Center profiles and customer due diligence responses'),
  ('trust.publish',           'trust',            'publish',  'Approve and publish Trust Center disclosures and public trust profiles'),
  -- Workflows & Notifications
  ('workflows.read',          'workflow',         'read',     'View workflow events, remediation tasks, and notifications'),
  ('workflows.manage',        'workflow',         'manage',   'Create and update workflow events, remediation tasks, and notifications'),
  -- External Assurance & Internal Audit
  ('audit_firm.register',     'audit_firm',       'register', 'Register, verify, or suspend independent external audit firms (Level 1 Platform Admin)'),
  ('external_audit.initiate', 'external_audit',   'initiate', 'Initiate, scope, authorize, and revoke client external audit engagements'),
  ('external_audit.respond',  'external_audit',   'respond',  'Submit official client management responses and corrective action plans to independent audit findings'),
  ('internal_audit.test',     'internal_audit',   'test',     'Perform independent internal audit testing without operational control-editing privileges'),
  ('internal_audit.findings', 'internal_audit',   'findings', 'Record independent internal audit observations separated from operational self-assessments')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.roles (tenant_id, code, membership_role, name, description, is_system_role)
VALUES (
  NULL,
  'INTERNAL_AUDITOR',
  'INTERNAL_AUDITOR',
  'Internal Auditor (Independent)',
  'Client-employed independent internal auditor with read-only governance/assurance inspection and internal testing rights, strictly separated from operational control modification.',
  TRUE
)
ON CONFLICT (code) WHERE tenant_id IS NULL DO NOTHING;

-- Bind least-privilege role_permissions (AUDITOR intentionally receives ZERO broad permissions)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON (
  (r.code = 'OWNER' AND p.code IN (
    'controls.read','controls.create','controls.write','controls.delete',
    'assessments.read','assessments.create','assessments.write','assessments.publish',
    'evidence.read','evidence.upload','evidence.write','evidence.verify','evidence.delete',
    'approvals.read','approvals.submit','approvals.decide',
    'risks.read','risks.write','risks.accept','risks.delete',
    'policies.read','policies.write','policies.approve',
    'workforce.read','workforce.manage',
    'trust.read','trust.write','trust.publish',
    'workflows.read','workflows.manage',
    'external_audit.initiate','external_audit.respond'
  ))
  OR (r.code = 'ADMIN' AND p.code IN (
    'controls.read','controls.create','controls.write','controls.delete',
    'assessments.read','assessments.create','assessments.write','assessments.publish',
    'evidence.read','evidence.upload','evidence.write','evidence.verify','evidence.delete',
    'approvals.read','approvals.submit','approvals.decide',
    'risks.read','risks.write','risks.accept',
    'policies.read','policies.write','policies.approve',
    'workforce.read','workforce.manage',
    'trust.read','trust.write','trust.publish',
    'workflows.read','workflows.manage',
    'external_audit.initiate','external_audit.respond'
  ))
  OR (r.code = 'COMPLIANCE_MANAGER' AND p.code IN (
    'controls.read','controls.create','controls.write',
    'assessments.read','assessments.create','assessments.write',
    'evidence.read','evidence.upload','evidence.write','evidence.verify',
    'approvals.read','approvals.submit','approvals.decide',
    'risks.read','risks.write',
    'policies.read','policies.write',
    'workforce.read','workforce.manage',
    'trust.read','trust.write',
    'workflows.read','workflows.manage',
    'external_audit.initiate','external_audit.respond'
  ))
  OR (r.code = 'EDITOR' AND p.code IN (
    'controls.read','controls.create','controls.write',
    'assessments.read','assessments.write',
    'evidence.read','evidence.upload',
    'approvals.read','approvals.submit',
    'risks.read','risks.write',
    'policies.read','policies.write',
    'workforce.read',
    'trust.read',
    'workflows.read','workflows.manage'
  ))
  OR (r.code = 'VIEWER' AND p.code IN (
    'controls.read','assessments.read','evidence.read','approvals.read',
    'risks.read','policies.read','workforce.read','trust.read','workflows.read'
  ))
  OR (r.code = 'ADVISOR' AND p.code IN (
    'controls.read',
    'assessments.read','assessments.create','assessments.write','assessments.validate',
    'evidence.read','evidence.verify',
    'approvals.read','approvals.decide',
    'risks.read','policies.read','workforce.read','trust.read',
    'workflows.read','workflows.manage'
  ))
  OR (r.code = 'INTERNAL_AUDITOR' AND p.code IN (
    'organization.read','org_unit.read','engagement.read','entitlement.read',
    'controls.read','assessments.read','evidence.read','approvals.read',
    'risks.read','policies.read','workforce.read','trust.read','workflows.read',
    'audit_logs.read','internal_audit.test','internal_audit.findings'
  ))
)
WHERE r.tenant_id IS NULL
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2B. HARDEN MIGRATION 001 HELPER FUNCTIONS TO ENFORCE access_expires_at ACROSS
--     ALL ROLES (WITHOUT MODIFYING THE IMMUTABLE MIGRATION 001 FILE)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION grimsky_internal.authorized_organization_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT om.organization_id
  FROM public.organization_memberships om
  JOIN public.organizations o ON o.id = om.organization_id
  JOIN public.tenants t ON t.id = o.tenant_id
  WHERE om.user_profile_id = grimsky_internal.current_user_profile_id()
    AND om.status = 'ACTIVE'
    AND om.revoked_at IS NULL
    AND (om.access_expires_at IS NULL OR om.access_expires_at > pg_catalog.now())
    AND om.role <> 'AUDITOR'
    AND om.role <> 'ADVISOR'
    AND (
      (t.status IN ('ACTIVE', 'TRIAL') AND o.is_active = TRUE)
      OR (
        t.status <> 'ARCHIVED'
        AND (t.status = 'SUSPENDED' OR o.is_active = FALSE)
        AND om.role IN ('OWNER', 'ADMIN')
      )
    )
  UNION
  SELECT aa.organization_id
  FROM public.advisor_assignments aa
  JOIN public.user_profiles up ON up.id = aa.advisor_user_id
  JOIN public.organizations o ON o.id = aa.organization_id
  JOIN public.tenants t ON t.id = o.tenant_id
  JOIN public.clients c ON c.id = o.client_id AND c.tenant_id = o.tenant_id
  WHERE aa.advisor_user_id = grimsky_internal.current_user_profile_id()
    AND aa.status = 'ACTIVE'
    AND aa.revoked_at IS NULL
    AND up.is_grimsky_advisor = TRUE
    AND up.account_status = 'ACTIVE'
    AND t.status IN ('ACTIVE', 'TRIAL')
    AND o.is_active = TRUE
    AND c.status <> 'OFFBOARDED';
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.has_org_permission(
  target_org_id UUID,
  permission_code TEXT,
  p_require_operational BOOLEAN DEFAULT TRUE
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (
      (NOT p_require_operational)
      OR grimsky_internal.is_org_operational(target_org_id)
    )
    AND (
      -- Path A: Active, non-expired internal organizational membership (never AUDITOR, never ADVISOR)
      EXISTS (
        SELECT 1
        FROM public.organization_memberships om
        JOIN public.organizations o ON o.id = om.organization_id
        JOIN public.tenants t ON t.id = o.tenant_id
        JOIN public.role_permissions rp ON rp.role_id = om.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE om.organization_id = target_org_id
          AND om.user_profile_id = grimsky_internal.current_user_profile_id()
          AND om.status = 'ACTIVE'
          AND om.revoked_at IS NULL
          AND (om.access_expires_at IS NULL OR om.access_expires_at > pg_catalog.now())
          AND om.role NOT IN ('AUDITOR', 'ADVISOR')
          AND p.code = permission_code
          AND (
            (t.status IN ('ACTIVE', 'TRIAL') AND o.is_active = TRUE)
            OR (
              NOT p_require_operational
              AND t.status <> 'ARCHIVED'
              AND (t.status = 'SUSPENDED' OR o.is_active = FALSE)
              AND om.role IN ('OWNER', 'ADMIN')
            )
          )
      )
      -- Path B: Verified, platform-approved active Grimsky Advisor assignment on operational org
      OR EXISTS (
        SELECT 1
        FROM public.advisor_assignments aa
        JOIN public.user_profiles up ON up.id = aa.advisor_user_id
        JOIN public.organizations o ON o.id = aa.organization_id
        JOIN public.tenants t ON t.id = o.tenant_id
        JOIN public.clients c ON c.id = o.client_id AND c.tenant_id = o.tenant_id
        JOIN public.roles r ON r.code = 'ADVISOR' AND r.is_system_role = TRUE AND r.tenant_id IS NULL
        JOIN public.role_permissions rp ON rp.role_id = r.id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE aa.organization_id = target_org_id
          AND aa.advisor_user_id = grimsky_internal.current_user_profile_id()
          AND aa.status = 'ACTIVE'
          AND aa.revoked_at IS NULL
          AND up.is_grimsky_advisor = TRUE
          AND up.account_status = 'ACTIVE'
          AND t.status IN ('ACTIVE', 'TRIAL')
          AND o.is_active = TRUE
          AND c.status <> 'OFFBOARDED'
          AND p.code = permission_code
      )
    );
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.has_org_role(
  target_org_id UUID,
  allowed_roles public.membership_role[],
  p_require_operational BOOLEAN DEFAULT TRUE
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (
      (NOT p_require_operational)
      OR grimsky_internal.is_org_operational(target_org_id)
    )
    AND EXISTS (
      SELECT 1
      FROM public.organization_memberships om
      JOIN public.organizations o ON o.id = om.organization_id
      JOIN public.tenants t ON t.id = o.tenant_id
      WHERE om.organization_id = target_org_id
        AND om.user_profile_id = grimsky_internal.current_user_profile_id()
        AND om.status = 'ACTIVE'
        AND om.revoked_at IS NULL
        AND (om.access_expires_at IS NULL OR om.access_expires_at > pg_catalog.now())
        AND om.role NOT IN ('AUDITOR', 'ADVISOR')
        AND om.role = ANY(allowed_roles)
        AND (
          (t.status IN ('ACTIVE', 'TRIAL') AND o.is_active = TRUE)
          OR (
            NOT p_require_operational
            AND t.status <> 'ARCHIVED'
            AND om.role IN ('OWNER', 'ADMIN')
          )
        )
    );
$$;

-- -----------------------------------------------------------------------------
-- 3. TABLE 1 OF 13: public.audit_firms (LEVEL 1 GLOBAL ADMIN REGISTERED)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_firms (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_code             VARCHAR(64) NOT NULL UNIQUE,
  legal_name            VARCHAR(200) NOT NULL,
  registration_number   VARCHAR(120) NOT NULL,
  accreditations        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  primary_jurisdiction  VARCHAR(120) NOT NULL,
  contact_email         VARCHAR(255) NOT NULL,
  status                public.audit_firm_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
  registered_by_user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  verified_by_user_id   UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  verified_at           TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_audit_firms_email_lowercase
    CHECK (contact_email = LOWER(TRIM(contact_email)) AND POSITION('@' IN contact_email) > 1),
  CONSTRAINT chk_audit_firms_accreditations_nonempty
    CHECK (cardinality(accreditations) > 0)
);

CREATE INDEX IF NOT EXISTS idx_audit_firms_status
  ON public.audit_firms (status);

DROP TRIGGER IF EXISTS trg_audit_firms_updated_at ON public.audit_firms;
CREATE TRIGGER trg_audit_firms_updated_at
  BEFORE UPDATE ON public.audit_firms
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. TABLE 2 OF 13: public.audit_firm_memberships
--    CRITICAL INVARIANT: Membership in an audit firm grants ZERO client access.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_firm_memberships (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_firm_id                 UUID NOT NULL REFERENCES public.audit_firms(id) ON DELETE CASCADE,
  user_profile_id               UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  firm_role                     public.audit_firm_member_role NOT NULL DEFAULT 'ENGAGEMENT_TEAM_MEMBER',
  professional_credentials      VARCHAR(160),
  status                        public.membership_status NOT NULL DEFAULT 'ACTIVE',
  grants_client_access_directly BOOLEAN NOT NULL DEFAULT FALSE,
  invited_by_user_id            UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  joined_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at                    TIMESTAMPTZ,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_audit_firm_memberships_firm_user UNIQUE (audit_firm_id, user_profile_id),
  CONSTRAINT chk_audit_firm_membership_no_direct_client_access
    CHECK (grants_client_access_directly = FALSE),
  CONSTRAINT chk_audit_firm_membership_revoked_consistency
    CHECK (
      (status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (status <> 'REVOKED' AND revoked_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_audit_firm_memberships_user_active
  ON public.audit_firm_memberships (user_profile_id, audit_firm_id)
  WHERE status = 'ACTIVE' AND revoked_at IS NULL;

DROP TRIGGER IF EXISTS trg_audit_firm_memberships_updated_at ON public.audit_firm_memberships;
CREATE TRIGGER trg_audit_firm_memberships_updated_at
  BEFORE UPDATE ON public.audit_firm_memberships
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. TABLE 3 OF 13: public.external_audit_engagements
--    Formal client-authorized engagement binding one client org + one audit firm.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.external_audit_engagements (
  id                                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_code                       VARCHAR(64) NOT NULL UNIQUE,
  title                                 VARCHAR(200) NOT NULL,
  client_id                             UUID NOT NULL,
  tenant_id                             UUID NOT NULL,
  organization_id                       UUID NOT NULL,
  audit_firm_id                         UUID NOT NULL REFERENCES public.audit_firms(id) ON DELETE RESTRICT,
  engagement_type                       public.external_audit_engagement_type NOT NULL,
  framework_code                        VARCHAR(40) NOT NULL,
  framework_version                     VARCHAR(64) NOT NULL,
  assessment_period_start               DATE NOT NULL,
  assessment_period_end                 DATE NOT NULL,
  start_date                            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiration_date                       TIMESTAMPTZ NOT NULL,
  status                                public.external_audit_engagement_status NOT NULL DEFAULT 'PENDING_AUTHORIZATION',
  approval_records                      JSONB NOT NULL DEFAULT '[]'::jsonb,
  automatically_increases_readiness     BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id                    UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  authorized_by_user_id                 UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  authorized_at                         TIMESTAMPTZ,
  revoked_at                            TIMESTAMPTZ,
  revoked_by_user_id                    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  revocation_reason                     TEXT,
  created_at                            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_ext_engagements_org_client_tenant
    FOREIGN KEY (organization_id, client_id, tenant_id)
    REFERENCES public.organizations(id, client_id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_ext_engagements_id_org UNIQUE (id, organization_id),
  CONSTRAINT uq_ext_engagements_id_org_firm UNIQUE (id, organization_id, audit_firm_id),
  CONSTRAINT chk_ext_engagements_window
    CHECK (expiration_date > start_date AND assessment_period_end >= assessment_period_start),
  CONSTRAINT chk_ext_engagements_readiness_neutrality
    CHECK (automatically_increases_readiness = FALSE),
  CONSTRAINT chk_ext_engagements_revoked_consistency
    CHECK (
      (status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (status <> 'REVOKED' AND revoked_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_ext_engagements_org_status
  ON public.external_audit_engagements (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_ext_engagements_firm_status
  ON public.external_audit_engagements (audit_firm_id, status);

DROP TRIGGER IF EXISTS trg_ext_engagements_updated_at ON public.external_audit_engagements;
CREATE TRIGGER trg_ext_engagements_updated_at
  BEFORE UPDATE ON public.external_audit_engagements
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. TABLE 4 OF 13: public.audit_engagement_members
--    Explicitly binds a verified audit-firm member to a single engagement.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_engagement_members (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id                   UUID NOT NULL,
  organization_id                 UUID NOT NULL,
  audit_firm_id                   UUID NOT NULL,
  user_profile_id                 UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  engagement_role                 public.audit_firm_member_role NOT NULL DEFAULT 'ENGAGEMENT_TEAM_MEMBER',
  invitation_status               VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  can_read_authorized_controls    BOOLEAN NOT NULL DEFAULT TRUE,
  can_read_authorized_evidence    BOOLEAN NOT NULL DEFAULT TRUE,
  can_create_evidence_requests    BOOLEAN NOT NULL DEFAULT TRUE,
  can_record_control_tests        BOOLEAN NOT NULL DEFAULT TRUE,
  can_author_independent_findings BOOLEAN NOT NULL DEFAULT TRUE,
  can_verify_remediation          BOOLEAN NOT NULL DEFAULT TRUE,
  can_manage_workpapers           BOOLEAN NOT NULL DEFAULT TRUE,
  can_issue_independent_report    BOOLEAN NOT NULL DEFAULT FALSE,
  invited_by_user_id              UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  invited_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at                     TIMESTAMPTZ,
  revoked_at                      TIMESTAMPTZ,
  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_audit_engagement_members_eng_user UNIQUE (engagement_id, user_profile_id),
  CONSTRAINT fk_audit_engagement_members_engagement
    FOREIGN KEY (engagement_id, organization_id, audit_firm_id)
    REFERENCES public.external_audit_engagements(id, organization_id, audit_firm_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_audit_engagement_members_firm_membership
    FOREIGN KEY (audit_firm_id, user_profile_id)
    REFERENCES public.audit_firm_memberships(audit_firm_id, user_profile_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_audit_engagement_members_status
    CHECK (invitation_status IN ('PENDING', 'ACCEPTED', 'REVOKED')),
  CONSTRAINT chk_audit_engagement_members_revoked_consistency
    CHECK (
      (invitation_status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (invitation_status <> 'REVOKED' AND revoked_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_audit_engagement_members_user_active
  ON public.audit_engagement_members (user_profile_id, engagement_id)
  WHERE invitation_status = 'ACCEPTED' AND revoked_at IS NULL;

DROP TRIGGER IF EXISTS trg_audit_engagement_members_updated_at ON public.audit_engagement_members;
CREATE TRIGGER trg_audit_engagement_members_updated_at
  BEFORE UPDATE ON public.audit_engagement_members
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. TABLE 5 OF 13: public.audit_scopes (COMPOSITE ENGAGEMENT + ORG FK)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_scopes (
  id                             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id                  UUID NOT NULL UNIQUE,
  organization_id                UUID NOT NULL,
  included_organizational_units  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  included_systems_environments  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  excluded_systems_rationale     TEXT NOT NULL DEFAULT '',
  authorized_control_ids         TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  authorized_obligation_ids      TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  watermark_downloads_required   BOOLEAN NOT NULL DEFAULT TRUE,
  approved_by_user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  approved_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_audit_scopes_engagement_same_org
    FOREIGN KEY (engagement_id, organization_id)
    REFERENCES public.external_audit_engagements(id, organization_id)
    ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_audit_scopes_updated_at ON public.audit_scopes;
CREATE TRIGGER trg_audit_scopes_updated_at
  BEFORE UPDATE ON public.audit_scopes
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. TABLE 6 OF 13: public.evidence_access_permissions (COMPOSITE ENGAGEMENT + ORG FK)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_access_permissions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id          UUID NOT NULL,
  organization_id        UUID NOT NULL,
  evidence_record_ref    VARCHAR(128) NOT NULL,
  control_ref            VARCHAR(128) NOT NULL,
  control_code           VARCHAR(48) NOT NULL,
  original_filename      VARCHAR(255) NOT NULL,
  storage_path           TEXT,
  access_level           VARCHAR(32) NOT NULL DEFAULT 'READ_ONLY_WATERMARKED',
  granted_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  granted_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at             TIMESTAMPTZ,
  revoked_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_evidence_access_perms_engagement_same_org
    FOREIGN KEY (engagement_id, organization_id)
    REFERENCES public.external_audit_engagements(id, organization_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_evidence_access_perm_eng_record UNIQUE (engagement_id, evidence_record_ref),
  CONSTRAINT chk_evidence_access_perm_level
    CHECK (access_level IN ('READ_ONLY_WATERMARKED', 'READ_ONLY_VIEW_ONLY'))
);

CREATE INDEX IF NOT EXISTS idx_evidence_access_perms_eng_active
  ON public.evidence_access_permissions (engagement_id)
  WHERE revoked_at IS NULL;

DROP TRIGGER IF EXISTS trg_evidence_access_permissions_updated_at ON public.evidence_access_permissions;
CREATE TRIGGER trg_evidence_access_permissions_updated_at
  BEFORE UPDATE ON public.evidence_access_permissions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. TABLE 7 OF 13: public.external_evidence_requests (PBC REQUESTS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.external_evidence_requests (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id          UUID NOT NULL,
  organization_id        UUID NOT NULL,
  control_ref            VARCHAR(128) NOT NULL,
  control_code           VARCHAR(48) NOT NULL,
  title                  VARCHAR(200) NOT NULL,
  description            TEXT NOT NULL,
  requested_by_user_id   UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  due_date               DATE NOT NULL,
  status                 VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  linked_evidence_refs   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_ext_evidence_req_engagement_same_org
    FOREIGN KEY (engagement_id, organization_id)
    REFERENCES public.external_audit_engagements(id, organization_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_ext_evidence_req_status
    CHECK (status IN ('OPEN', 'CLIENT_SUBMITTED', 'ACCEPTED_BY_AUDITOR', 'CLARIFICATION_REQUIRED'))
);

DROP TRIGGER IF EXISTS trg_external_evidence_requests_updated_at ON public.external_evidence_requests;
CREATE TRIGGER trg_external_evidence_requests_updated_at
  BEFORE UPDATE ON public.external_evidence_requests
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. TABLE 8 OF 13: public.independent_control_tests
--     Strictly separate from client self-assessments & advisor validations.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.independent_control_tests (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id          UUID NOT NULL,
  organization_id        UUID NOT NULL,
  control_ref            VARCHAR(128) NOT NULL,
  control_code           VARCHAR(48) NOT NULL,
  control_title          VARCHAR(200) NOT NULL,
  test_procedure         TEXT NOT NULL,
  sample_size            INTEGER NOT NULL,
  exceptions_observed    INTEGER NOT NULL DEFAULT 0,
  conclusion             public.external_test_conclusion NOT NULL DEFAULT 'NOT_TESTED',
  testing_notes          TEXT NOT NULL,
  tested_by_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  tested_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_ind_control_tests_engagement_same_org
    FOREIGN KEY (engagement_id, organization_id)
    REFERENCES public.external_audit_engagements(id, organization_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_ind_control_tests_sample
    CHECK (sample_size > 0 AND exceptions_observed >= 0 AND exceptions_observed <= sample_size)
);

DROP TRIGGER IF EXISTS trg_independent_control_tests_updated_at ON public.independent_control_tests;
CREATE TRIGGER trg_independent_control_tests_updated_at
  BEFORE UPDATE ON public.independent_control_tests
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. TABLE 9 OF 13: public.independent_audit_findings
--     Original finding text is IMMUTABLE; composite FK binds engagement+org+firm.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.independent_audit_findings (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id            UUID NOT NULL,
  organization_id          UUID NOT NULL,
  audit_firm_id            UUID NOT NULL,
  finding_code             VARCHAR(64) NOT NULL UNIQUE,
  control_ref              VARCHAR(128) NOT NULL,
  control_code             VARCHAR(48) NOT NULL,
  obligation_ref           VARCHAR(80),
  severity                 public.external_finding_severity NOT NULL,
  title                    VARCHAR(200) NOT NULL,
  original_finding_text    TEXT NOT NULL,
  current_assessment_note  TEXT NOT NULL,
  recommendation           TEXT NOT NULL,
  status                   public.external_finding_status NOT NULL DEFAULT 'OPEN',
  revision_history         JSONB NOT NULL DEFAULT '[]'::jsonb,
  authored_by_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  verified_resolved_at     TIMESTAMPTZ,
  verified_resolved_by_id  UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_ind_findings_id_eng_org UNIQUE (id, engagement_id, organization_id),
  CONSTRAINT fk_ind_findings_engagement_same_org_firm
    FOREIGN KEY (engagement_id, organization_id, audit_firm_id)
    REFERENCES public.external_audit_engagements(id, organization_id, audit_firm_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ind_findings_engagement_status
  ON public.independent_audit_findings (engagement_id, status);

DROP TRIGGER IF EXISTS trg_independent_audit_findings_updated_at ON public.independent_audit_findings;
CREATE TRIGGER trg_independent_audit_findings_updated_at
  BEFORE UPDATE ON public.independent_audit_findings
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. TABLE 10 OF 13: public.management_responses
--     Composite FK ensures finding + engagement + organization belong together.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.management_responses (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id                  UUID NOT NULL,
  engagement_id               UUID NOT NULL,
  organization_id             UUID NOT NULL,
  response_text               TEXT NOT NULL,
  corrective_action_plan      TEXT NOT NULL,
  target_remediation_date     DATE NOT NULL,
  supplementary_evidence_refs TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  submitted_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  submitted_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_mgmt_responses_finding_eng_org
    FOREIGN KEY (finding_id, engagement_id, organization_id)
    REFERENCES public.independent_audit_findings(id, engagement_id, organization_id)
    ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_management_responses_updated_at ON public.management_responses;
CREATE TRIGGER trg_management_responses_updated_at
  BEFORE UPDATE ON public.management_responses
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 13. TABLE 11 OF 13: public.confidential_audit_workpapers
--     STRICT ISOLATION: Accessible ONLY to authorized engagement audit team
--     members. Explicitly DENIED to Clients, Grimsky Advisors, AND Global Admins.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.confidential_audit_workpapers (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id                 UUID NOT NULL,
  organization_id               UUID NOT NULL,
  audit_firm_id                 UUID NOT NULL,
  workpaper_code                VARCHAR(64) NOT NULL UNIQUE,
  title                         VARCHAR(200) NOT NULL,
  category                      VARCHAR(48) NOT NULL,
  content_summary               TEXT NOT NULL,
  storage_path                  TEXT,
  linked_control_refs           TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  visible_to_client_or_advisor  BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_workpapers_engagement_same_org_firm
    FOREIGN KEY (engagement_id, organization_id, audit_firm_id)
    REFERENCES public.external_audit_engagements(id, organization_id, audit_firm_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_workpaper_category
    CHECK (category IN ('PLANNING', 'SAMPLING_WORKSHEET', 'WALKTHROUGH_NOTES', 'TESTING_EVALUATION', 'QUALITY_REVIEW')),
  CONSTRAINT chk_workpaper_never_client_visible
    CHECK (visible_to_client_or_advisor = FALSE)
);

CREATE INDEX IF NOT EXISTS idx_confidential_workpapers_eng
  ON public.confidential_audit_workpapers (engagement_id, audit_firm_id);

DROP TRIGGER IF EXISTS trg_confidential_audit_workpapers_updated_at ON public.confidential_audit_workpapers;
CREATE TRIGGER trg_confidential_audit_workpapers_updated_at
  BEFORE UPDATE ON public.confidential_audit_workpapers
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 14. TABLE 12 OF 13: public.independent_audit_reports
--     Issued exclusively by authorized external audit firm lead auditors.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.independent_audit_reports (
  id                             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id                  UUID NOT NULL,
  organization_id                UUID NOT NULL,
  audit_firm_id                  UUID NOT NULL,
  report_code                    VARCHAR(64) NOT NULL UNIQUE,
  title                          VARCHAR(200) NOT NULL,
  opinion_type                   public.independent_report_opinion NOT NULL DEFAULT 'DRAFT_IN_PROGRESS',
  executive_summary              TEXT NOT NULL,
  storage_path                   TEXT,
  issued_by_user_id              UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  issued_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_hash                  VARCHAR(128) NOT NULL,
  non_grimsky_attestation_notice TEXT NOT NULL DEFAULT 'Issued independently by the designated external audit firm. Grimsky Readiness does not issue external audit certifications.',
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_ind_reports_id_org UNIQUE (id, organization_id),
  CONSTRAINT fk_ind_reports_engagement_same_org_firm
    FOREIGN KEY (engagement_id, organization_id, audit_firm_id)
    REFERENCES public.external_audit_engagements(id, organization_id, audit_firm_id)
    ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_independent_audit_reports_updated_at ON public.independent_audit_reports;
CREATE TRIGGER trg_independent_audit_reports_updated_at
  BEFORE UPDATE ON public.independent_audit_reports
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 15. TABLE 13 OF 13: public.audit_access_logs (APPEND-ONLY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_access_logs (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id      UUID,
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id      UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  actor_email        VARCHAR(255) NOT NULL,
  actor_role         VARCHAR(64) NOT NULL,
  action             VARCHAR(100) NOT NULL,
  target_record_type VARCHAR(64) NOT NULL,
  target_record_id   VARCHAR(128) NOT NULL,
  outcome            VARCHAR(16) NOT NULL,
  reason             TEXT NOT NULL,
  occurred_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_audit_access_logs_engagement_same_org
    FOREIGN KEY (engagement_id, organization_id)
    REFERENCES public.external_audit_engagements(id, organization_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_audit_access_logs_outcome CHECK (outcome IN ('ALLOWED', 'DENIED'))
);

CREATE INDEX IF NOT EXISTS idx_audit_access_logs_org_time
  ON public.audit_access_logs (organization_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_access_logs_eng_time
  ON public.audit_access_logs (engagement_id, occurred_at DESC);

-- -----------------------------------------------------------------------------
-- 16. HARDENED PRIVATE AUTHORIZATION HELPER FUNCTIONS (grimsky_internal SCHEMA)
-- -----------------------------------------------------------------------------

-- Verifies ALL 8 conditions for an external auditor on a specific engagement:
--   1. Verified Supabase Auth session with MFA (AAL2)
--   2. Active user_profiles account (account_status = 'ACTIVE')
--   3. Operational target organization, active/trial tenant, non-offboarded client
--      (suspended/archived/offboarded orgs block active external audit access)
--   4. Active verified audit firm
--   5. Active non-revoked audit firm membership for caller
--   6. Explicit ACCEPTED non-revoked engagement membership for caller
--   7. Engagement status is ACTIVE (or FIELDWORK_COMPLETE / REPORT_ISSUED for read-only)
--   8. Engagement is not revoked and not expired
CREATE OR REPLACE FUNCTION grimsky_internal.has_active_external_audit_engagement(
  p_engagement_id UUID,
  p_allow_completed_readonly BOOLEAN DEFAULT FALSE
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.external_audit_engagements e
    JOIN public.audit_firms f
      ON f.id = e.audit_firm_id
     AND f.status = 'VERIFIED_ACTIVE'
    JOIN public.user_profiles up
      ON up.id = grimsky_internal.current_user_profile_id()
     AND up.account_status = 'ACTIVE'
    JOIN public.audit_firm_memberships afm
      ON afm.audit_firm_id = e.audit_firm_id
     AND afm.user_profile_id = up.id
     AND afm.status = 'ACTIVE'
     AND afm.revoked_at IS NULL
    JOIN public.audit_engagement_members aem
      ON aem.engagement_id = e.id
     AND aem.organization_id = e.organization_id
     AND aem.audit_firm_id = e.audit_firm_id
     AND aem.user_profile_id = up.id
     AND aem.invitation_status = 'ACCEPTED'
     AND aem.revoked_at IS NULL
    WHERE e.id = p_engagement_id
      AND e.revoked_at IS NULL
      AND e.expiration_date > pg_catalog.now()
      AND grimsky_internal.is_org_operational(e.organization_id)
      AND (
        e.status = 'ACTIVE'
        OR (p_allow_completed_readonly AND e.status IN ('FIELDWORK_COMPLETE', 'REPORT_ISSUED'))
      )
      AND grimsky_internal.current_session_has_mfa()
  );
$$;

REVOKE ALL ON FUNCTION grimsky_internal.has_active_external_audit_engagement(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION grimsky_internal.has_active_external_audit_engagement(UUID, BOOLEAN) TO authenticated;

-- Verified, active, platform-approved assigned advisor check (lifecycle-enforced)
CREATE OR REPLACE FUNCTION grimsky_internal.is_active_assigned_advisor(
  p_organization_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    grimsky_internal.is_org_operational(p_organization_id)
    AND EXISTS (
      SELECT 1
      FROM public.advisor_assignments aa
      JOIN public.user_profiles up ON up.id = aa.advisor_user_id
      WHERE aa.organization_id = p_organization_id
        AND aa.advisor_user_id = grimsky_internal.current_user_profile_id()
        AND aa.status = 'ACTIVE'
        AND aa.revoked_at IS NULL
        AND up.is_grimsky_advisor = TRUE
        AND up.account_status = 'ACTIVE'
    );
$$;

REVOKE ALL ON FUNCTION grimsky_internal.is_active_assigned_advisor(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION grimsky_internal.is_active_assigned_advisor(UUID) TO authenticated;

-- READ-ONLY visibility helper for assurance records:
-- Active non-expired client member (OWNER/ADMIN/COMPLIANCE_MANAGER/INTERNAL_AUDITOR)
-- OR verified active assigned advisor on an operational organization.
-- NEVER use this helper as a broad mutation predicate!
CREATE OR REPLACE FUNCTION grimsky_internal.is_client_or_assigned_advisor_for_org(
  p_organization_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (
    grimsky_internal.has_org_role(
      p_organization_id,
      ARRAY['OWNER', 'ADMIN', 'COMPLIANCE_MANAGER', 'INTERNAL_AUDITOR']::public.membership_role[],
      FALSE
    )
    OR grimsky_internal.is_active_assigned_advisor(p_organization_id)
  );
$$;

REVOKE ALL ON FUNCTION grimsky_internal.is_client_or_assigned_advisor_for_org(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION grimsky_internal.is_client_or_assigned_advisor_for_org(UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 17. IMMUTABILITY & ANTI-ESCALATION TRIGGERS
-- -----------------------------------------------------------------------------

-- Trigger 1: Protect immutable original_finding_text & author metadata on independent_audit_findings
CREATE OR REPLACE FUNCTION grimsky_internal.protect_independent_audit_finding()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.original_finding_text IS DISTINCT FROM OLD.original_finding_text THEN
    RAISE EXCEPTION 'AUDITOR_INDEPENDENCE_VIOLATION: original_finding_text is immutable and cannot be overwritten.';
  END IF;

  IF NEW.authored_by_user_id IS DISTINCT FROM OLD.authored_by_user_id
     OR NEW.audit_firm_id IS DISTINCT FROM OLD.audit_firm_id
     OR NEW.engagement_id IS DISTINCT FROM OLD.engagement_id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'AUDITOR_INDEPENDENCE_VIOLATION: finding ownership and engagement binding cannot be altered.';
  END IF;

  IF jsonb_array_length(NEW.revision_history) < jsonb_array_length(OLD.revision_history) THEN
    RAISE EXCEPTION 'AUDITOR_INDEPENDENCE_VIOLATION: revision_history is append-only.';
  END IF;

  IF NEW.status = 'VERIFIED_RESOLVED' AND OLD.status <> 'VERIFIED_RESOLVED' THEN
    NEW.verified_resolved_by_id := grimsky_internal.current_user_profile_id();
    NEW.verified_resolved_at := COALESCE(NEW.verified_resolved_at, pg_catalog.now());
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_independent_audit_finding() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_independent_audit_finding ON public.independent_audit_findings;
CREATE TRIGGER trg_protect_independent_audit_finding
  BEFORE UPDATE ON public.independent_audit_findings
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_independent_audit_finding();

-- Trigger 2: Prevent self-escalation into audit_firm_memberships or audit_engagement_members
CREATE OR REPLACE FUNCTION grimsky_internal.prevent_auditor_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT grimsky_internal.is_trusted_backend()
     AND NOT grimsky_internal.is_platform_admin()
     AND NEW.user_profile_id = grimsky_internal.current_user_profile_id() THEN
    RAISE EXCEPTION 'SELF_ESCALATION_BLOCKED: Users cannot grant themselves audit firm or audit engagement memberships.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.prevent_auditor_self_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_firm_membership_self_escalation ON public.audit_firm_memberships;
CREATE TRIGGER trg_prevent_firm_membership_self_escalation
  BEFORE INSERT ON public.audit_firm_memberships
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_auditor_self_escalation();

DROP TRIGGER IF EXISTS trg_prevent_engagement_member_self_escalation ON public.audit_engagement_members;
CREATE TRIGGER trg_prevent_engagement_member_self_escalation
  BEFORE INSERT ON public.audit_engagement_members
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_auditor_self_escalation();

-- Trigger 3: Enforce append-only audit_access_logs (block UPDATE and DELETE)
CREATE OR REPLACE FUNCTION grimsky_internal.block_audit_access_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: audit_access_logs is strictly append-only.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_audit_access_log_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_audit_access_log_update_delete ON public.audit_access_logs;
CREATE TRIGGER trg_block_audit_access_log_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_access_logs
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_audit_access_log_mutation();

REVOKE INSERT, UPDATE, DELETE ON public.audit_access_logs FROM authenticated, anon;

-- -----------------------------------------------------------------------------
-- 18. ROW-LEVEL SECURITY (RLS) ON ALL 13 TABLES (OPERATION-SPECIFIC POLICIES)
-- -----------------------------------------------------------------------------
ALTER TABLE public.audit_firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_firms FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_firm_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_firm_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.external_audit_engagements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_audit_engagements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_engagement_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_engagement_members FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_scopes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_access_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_access_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.external_evidence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_evidence_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.independent_control_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.independent_control_tests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.independent_audit_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.independent_audit_findings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.management_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_responses FORCE ROW LEVEL SECURITY;
ALTER TABLE public.confidential_audit_workpapers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.confidential_audit_workpapers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.independent_audit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.independent_audit_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_access_logs FORCE ROW LEVEL SECURITY;

-- 18.1 audit_firms: Verified directory readable by authenticated; mutations strictly Level 1 Global Admin + MFA
DROP POLICY IF EXISTS audit_firms_select_verified ON public.audit_firms;
CREATE POLICY audit_firms_select_verified
  ON public.audit_firms FOR SELECT TO authenticated
  USING (
    status = 'VERIFIED_ACTIVE'
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS audit_firms_manage_platform_admin ON public.audit_firms;
DROP POLICY IF EXISTS audit_firms_insert_platform_admin ON public.audit_firms;
CREATE POLICY audit_firms_insert_platform_admin
  ON public.audit_firms FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

DROP POLICY IF EXISTS audit_firms_update_platform_admin ON public.audit_firms;
CREATE POLICY audit_firms_update_platform_admin
  ON public.audit_firms FOR UPDATE TO authenticated
  USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa())
  WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

DROP POLICY IF EXISTS audit_firms_delete_platform_admin ON public.audit_firms;
CREATE POLICY audit_firms_delete_platform_admin
  ON public.audit_firms FOR DELETE TO authenticated
  USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

-- 18.2 audit_firm_memberships
DROP POLICY IF EXISTS audit_firm_memberships_select_own ON public.audit_firm_memberships;
CREATE POLICY audit_firm_memberships_select_own
  ON public.audit_firm_memberships FOR SELECT TO authenticated
  USING (
    user_profile_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS audit_firm_memberships_manage_admin ON public.audit_firm_memberships;
DROP POLICY IF EXISTS audit_firm_memberships_insert_admin ON public.audit_firm_memberships;
CREATE POLICY audit_firm_memberships_insert_admin
  ON public.audit_firm_memberships FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

DROP POLICY IF EXISTS audit_firm_memberships_update_admin ON public.audit_firm_memberships;
CREATE POLICY audit_firm_memberships_update_admin
  ON public.audit_firm_memberships FOR UPDATE TO authenticated
  USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa())
  WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

DROP POLICY IF EXISTS audit_firm_memberships_delete_admin ON public.audit_firm_memberships;
CREATE POLICY audit_firm_memberships_delete_admin
  ON public.audit_firm_memberships FOR DELETE TO authenticated
  USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());

-- 18.3 external_audit_engagements
DROP POLICY IF EXISTS ext_engagements_select_scoped ON public.external_audit_engagements;
CREATE POLICY ext_engagements_select_scoped
  ON public.external_audit_engagements FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(id, TRUE)
  );

DROP POLICY IF EXISTS ext_engagements_insert_client_admin ON public.external_audit_engagements;
CREATE POLICY ext_engagements_insert_client_admin
  ON public.external_audit_engagements FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
    AND created_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS ext_engagements_update_client_admin ON public.external_audit_engagements;
CREATE POLICY ext_engagements_update_client_admin
  ON public.external_audit_engagements FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  );

REVOKE DELETE ON public.external_audit_engagements FROM authenticated, anon;

-- 18.4 audit_engagement_members
DROP POLICY IF EXISTS audit_engagement_members_select_scoped ON public.audit_engagement_members;
CREATE POLICY audit_engagement_members_select_scoped
  ON public.audit_engagement_members FOR SELECT TO authenticated
  USING (
    user_profile_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', FALSE)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS audit_engagement_members_manage_client_admin ON public.audit_engagement_members;
DROP POLICY IF EXISTS audit_engagement_members_insert_client_admin ON public.audit_engagement_members;
CREATE POLICY audit_engagement_members_insert_client_admin
  ON public.audit_engagement_members FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  );

DROP POLICY IF EXISTS audit_engagement_members_update_client_admin ON public.audit_engagement_members;
CREATE POLICY audit_engagement_members_update_client_admin
  ON public.audit_engagement_members FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  );

-- 18.5 audit_scopes
DROP POLICY IF EXISTS audit_scopes_select_scoped ON public.audit_scopes;
CREATE POLICY audit_scopes_select_scoped
  ON public.audit_scopes FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS audit_scopes_manage_client_admin ON public.audit_scopes;
DROP POLICY IF EXISTS audit_scopes_insert_client_admin ON public.audit_scopes;
CREATE POLICY audit_scopes_insert_client_admin
  ON public.audit_scopes FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
    AND approved_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS audit_scopes_update_client_admin ON public.audit_scopes;
CREATE POLICY audit_scopes_update_client_admin
  ON public.audit_scopes FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  );

-- 18.6 evidence_access_permissions
DROP POLICY IF EXISTS evidence_access_perms_select_scoped ON public.evidence_access_permissions;
CREATE POLICY evidence_access_perms_select_scoped
  ON public.evidence_access_permissions FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR (
      revoked_at IS NULL
      AND grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
    )
  );

DROP POLICY IF EXISTS evidence_access_perms_manage_client_admin ON public.evidence_access_permissions;
DROP POLICY IF EXISTS evidence_access_perms_insert_client_admin ON public.evidence_access_permissions;
CREATE POLICY evidence_access_perms_insert_client_admin
  ON public.evidence_access_permissions FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
    AND granted_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS evidence_access_perms_update_client_admin ON public.evidence_access_permissions;
CREATE POLICY evidence_access_perms_update_client_admin
  ON public.evidence_access_permissions FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND grimsky_internal.has_org_permission(organization_id, 'external_audit.initiate', TRUE)
  );

-- 18.7 external_evidence_requests (Auditors create/update; Client responds via external_audit.respond)
DROP POLICY IF EXISTS ext_evidence_requests_select_scoped ON public.external_evidence_requests;
CREATE POLICY ext_evidence_requests_select_scoped
  ON public.external_evidence_requests FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS ext_evidence_requests_insert_auditor ON public.external_evidence_requests;
CREATE POLICY ext_evidence_requests_insert_auditor
  ON public.external_evidence_requests FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND requested_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS ext_evidence_requests_update_scoped ON public.external_evidence_requests;
CREATE POLICY ext_evidence_requests_update_scoped
  ON public.external_evidence_requests FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    OR grimsky_internal.has_org_permission(organization_id, 'external_audit.respond', TRUE)
  )
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    OR (
      grimsky_internal.has_org_permission(organization_id, 'external_audit.respond', TRUE)
      AND status = 'CLIENT_SUBMITTED'
    )
  );

-- 18.8 independent_control_tests (Auditors write; Client/Advisor/Internal Auditor read-only)
DROP POLICY IF EXISTS ind_control_tests_select_scoped ON public.independent_control_tests;
CREATE POLICY ind_control_tests_select_scoped
  ON public.independent_control_tests FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS ind_control_tests_write_auditor ON public.independent_control_tests;
CREATE POLICY ind_control_tests_write_auditor
  ON public.independent_control_tests FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND tested_by_user_id = grimsky_internal.current_user_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = independent_control_tests.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_record_control_tests = TRUE
    )
  );

-- 18.9 independent_audit_findings (AUDITOR INDEPENDENCE: ONLY ENGAGEMENT AUDITORS WRITE/UPDATE)
DROP POLICY IF EXISTS ind_findings_select_scoped ON public.independent_audit_findings;
CREATE POLICY ind_findings_select_scoped
  ON public.independent_audit_findings FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS ind_findings_insert_auditor_only ON public.independent_audit_findings;
CREATE POLICY ind_findings_insert_auditor_only
  ON public.independent_audit_findings FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND authored_by_user_id = grimsky_internal.current_user_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = independent_audit_findings.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_author_independent_findings = TRUE
    )
  );

DROP POLICY IF EXISTS ind_findings_update_auditor_only ON public.independent_audit_findings;
CREATE POLICY ind_findings_update_auditor_only
  ON public.independent_audit_findings FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = independent_audit_findings.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND (aem.can_author_independent_findings = TRUE OR aem.can_verify_remediation = TRUE)
    )
  )
  WITH CHECK (grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE));

REVOKE DELETE ON public.independent_audit_findings FROM authenticated, anon;

-- 18.10 management_responses (Clients submit via external_audit.respond; Auditors & Advisors read)
DROP POLICY IF EXISTS mgmt_responses_select_scoped ON public.management_responses;
CREATE POLICY mgmt_responses_select_scoped
  ON public.management_responses FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS mgmt_responses_insert_client_only ON public.management_responses;
CREATE POLICY mgmt_responses_insert_client_only
  ON public.management_responses FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'external_audit.respond', TRUE)
    AND submitted_by_user_id = grimsky_internal.current_user_profile_id()
  );

-- 18.11 confidential_audit_workpapers
--       CRITICAL ISOLATION POLICY: ONLY active engagement audit team members.
--       NO SELECT/INSERT/UPDATE/DELETE for Clients, Grimsky Advisors, OR Global Platform Admins.
DROP POLICY IF EXISTS confidential_workpapers_auditor_team_only ON public.confidential_audit_workpapers;
DROP POLICY IF EXISTS confidential_workpapers_select_auditor_only ON public.confidential_audit_workpapers;
CREATE POLICY confidential_workpapers_select_auditor_only
  ON public.confidential_audit_workpapers FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = confidential_audit_workpapers.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_manage_workpapers = TRUE
    )
  );

DROP POLICY IF EXISTS confidential_workpapers_insert_auditor_only ON public.confidential_audit_workpapers;
CREATE POLICY confidential_workpapers_insert_auditor_only
  ON public.confidential_audit_workpapers FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND created_by_user_id = grimsky_internal.current_user_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = confidential_audit_workpapers.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_manage_workpapers = TRUE
    )
  );

DROP POLICY IF EXISTS confidential_workpapers_update_auditor_only ON public.confidential_audit_workpapers;
CREATE POLICY confidential_workpapers_update_auditor_only
  ON public.confidential_audit_workpapers FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = confidential_audit_workpapers.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_manage_workpapers = TRUE
    )
  )
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
  );

-- 18.12 independent_audit_reports (Lead/Authorized Engagement Auditor issues; Client & Advisor read)
DROP POLICY IF EXISTS ind_reports_select_scoped ON public.independent_audit_reports;
CREATE POLICY ind_reports_select_scoped
  ON public.independent_audit_reports FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
  );

DROP POLICY IF EXISTS ind_reports_insert_lead_auditor_only ON public.independent_audit_reports;
CREATE POLICY ind_reports_insert_lead_auditor_only
  ON public.independent_audit_reports FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_active_external_audit_engagement(engagement_id, FALSE)
    AND issued_by_user_id = grimsky_internal.current_user_profile_id()
    AND EXISTS (
      SELECT 1
      FROM public.audit_engagement_members aem
      WHERE aem.engagement_id = independent_audit_reports.engagement_id
        AND aem.user_profile_id = grimsky_internal.current_user_profile_id()
        AND aem.invitation_status = 'ACCEPTED'
        AND aem.revoked_at IS NULL
        AND aem.can_issue_independent_report = TRUE
    )
  );

REVOKE DELETE ON public.independent_audit_reports FROM authenticated, anon;

-- 18.13 audit_access_logs (Read scoped to Org Admins, Assigned Advisors, Platform Admins, or Engagement Auditors)
DROP POLICY IF EXISTS audit_access_logs_select_scoped ON public.audit_access_logs;
CREATE POLICY audit_access_logs_select_scoped
  ON public.audit_access_logs FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR grimsky_internal.has_org_permission(organization_id, 'audit_logs.read', FALSE)
    OR (
      engagement_id IS NOT NULL
      AND grimsky_internal.has_active_external_audit_engagement(engagement_id, TRUE)
    )
  );

-- -----------------------------------------------------------------------------
-- 19. MIGRATION LEDGER ENTRY (MATCHING MIGRATION 001 SCHEMA)
-- -----------------------------------------------------------------------------
INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '001c',
  '20261209040000_001c_external_assurance_and_auditor_portal.sql',
  '13 tables for Independent External Assurance, Audit Firms, composite cross-tenant FKs, hardened lifecycle/expiry authorization helpers, unified operational/assurance RBAC permissions, INTERNAL_AUDITOR separation, and strict workpaper isolation.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
