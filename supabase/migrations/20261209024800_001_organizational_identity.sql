-- =============================================================================
-- Grimsky Readiness — Migration 001: Hardened Organizational Identity & Tenant
-- Foundation (Pre-Execution Security Revision)
-- =============================================================================
-- File:          supabase/migrations/20261209024800_001_organizational_identity.sql
-- Version:       001
-- Release:       v1.0.0-hardened
-- Scope:         Exclusively organizational identity, multi-tenant hierarchy,
--                unified permission-based RBAC, memberships, advisor
--                eligibility & assignments, client engagements, and 5-module
--                entitlements.
-- Hosting Note:  Current Supabase development project is hosted in West US,
--                Oregon (us-west-2). infrastructure_region reflects actual
--                hosting; requested_residency_region tracks contractual
--                residency requests separately. Only SHARED_RLS isolation is
--                enabled in Migration 001.
-- Ledger Note:   public.grimsky_schema_migrations is an application-level
--                verification ledger and does NOT automatically update Supabase
--                CLI's supabase_migrations.schema_migrations table when SQL is
--                executed manually in the Supabase SQL Editor.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. EXTENSIONS, PRIVATE AUTHORIZATION SCHEMA & DEFAULT FUNCTION LOCKDOWN
-- -----------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Non-exposed private schema for internal authorization helpers & triggers.
-- PostgREST exposes only public/graphql_public by default, preventing direct
-- Supabase API invocation of internal authorization helpers.
CREATE SCHEMA IF NOT EXISTS grimsky_internal;

REVOKE ALL ON SCHEMA grimsky_internal FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA grimsky_internal TO authenticated;

-- Prevent future functions from inheriting permissive PUBLIC/anon EXECUTE grants
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA grimsky_internal REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;

-- -----------------------------------------------------------------------------
-- 2. DOMAIN ENUMS
-- -----------------------------------------------------------------------------

DO $$ BEGIN
  CREATE TYPE public.tenant_status AS ENUM (
    'ACTIVE',
    'TRIAL',
    'SUSPENDED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.client_status AS ENUM (
    'PROSPECT',
    'ONBOARDING',
    'ACTIVE',
    'PAUSED',
    'OFFBOARDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_tier AS ENUM (
    'STARTER',
    'GROWTH_TIER',
    'ENTERPRISE_ANNUAL',
    'CUSTOM_AUDIT_READY'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.billing_cycle AS ENUM (
    'MONTHLY',
    'ANNUAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.membership_role AS ENUM (
    'OWNER',
    'ADMIN',
    'COMPLIANCE_MANAGER',
    'EDITOR',
    'VIEWER',
    'ADVISOR',
    'AUDITOR'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.user_perspective_role AS ENUM (
    'ADVISOR',
    'CLIENT',
    'AUDITOR',
    'STAFF'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.membership_status AS ENUM (
    'ACTIVE',
    'INVITED',
    'SUSPENDED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.engagement_stage AS ENUM (
    'ONBOARDING',
    'ACTIVE_ASSESSMENT',
    'ADVISOR_VALIDATION',
    'AUDIT_PREP',
    'COMPLETED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.product_module_id AS ENUM (
    'ASSESS',
    'RISK',
    'GOVERN',
    'ASSURANCE',
    'TRUST'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.entitlement_status AS ENUM (
    'ACTIVE',
    'TRIAL',
    'SUSPENDED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 3. SHARED TIMESTAMP TRIGGER FUNCTION (PRIVATE SCHEMA, LOCKED SEARCH PATH)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION grimsky_internal.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.set_updated_at() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. TABLE 1 OF 13: SCHEMA MIGRATION LEDGER (APPEND-ONLY)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.grimsky_schema_migrations (
  version         VARCHAR(64) PRIMARY KEY,
  filename        VARCHAR(255) NOT NULL UNIQUE,
  description     TEXT NOT NULL,
  schema_release  VARCHAR(32) NOT NULL DEFAULT 'v1.0.0-hardened',
  applied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.grimsky_schema_migrations IS
  'Append-only application migration verification ledger. Does not automatically synchronize with Supabase CLI supabase_migrations.schema_migrations when SQL is executed manually.';

CREATE OR REPLACE FUNCTION grimsky_internal.prevent_migration_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Migration history is immutable: applied migration record "%" cannot be overwritten or deleted.', OLD.version
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.prevent_migration_ledger_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_grimsky_schema_migrations_immutable ON public.grimsky_schema_migrations;
CREATE TRIGGER trg_grimsky_schema_migrations_immutable
  BEFORE UPDATE OR DELETE ON public.grimsky_schema_migrations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_migration_ledger_mutation();

-- -----------------------------------------------------------------------------
-- 5. TABLE 2 OF 13: TENANTS (TOP-LEVEL ISOLATION & LIFECYCLE BOUNDARY)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tenants (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_key                  VARCHAR(64) NOT NULL UNIQUE,
  display_name                VARCHAR(150) NOT NULL,
  infrastructure_region       VARCHAR(64) NOT NULL DEFAULT 'us-west-2',
  requested_residency_region  VARCHAR(64),
  isolation_tier              VARCHAR(32) NOT NULL DEFAULT 'SHARED_RLS',
  status                      public.tenant_status NOT NULL DEFAULT 'ACTIVE',
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_tenants_key_format
    CHECK (tenant_key ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT chk_tenants_infrastructure_region
    CHECK (infrastructure_region IN ('us-west-2')),
  CONSTRAINT chk_tenants_requested_residency_region
    CHECK (
      requested_residency_region IS NULL
      OR requested_residency_region IN ('us-west-2', 'us-east-1', 'eu-west-1', 'eu-central-1', 'af-south-1')
    ),
  CONSTRAINT chk_tenants_isolation_tier
    CHECK (isolation_tier IN ('SHARED_RLS'))
);

COMMENT ON COLUMN public.tenants.infrastructure_region IS
  'Actual provisioned cloud region hosting the database (currently West US, Oregon: us-west-2).';
COMMENT ON COLUMN public.tenants.requested_residency_region IS
  'Optional contractual or requested target data residency region. Distinct from actual infrastructure_region.';
COMMENT ON COLUMN public.tenants.isolation_tier IS
  'Actual provisioned isolation architecture. Restricted to SHARED_RLS until dedicated schema/cluster infrastructure is provisioned.';

CREATE INDEX IF NOT EXISTS idx_tenants_status ON public.tenants (status);

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON public.tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. TABLE 3 OF 13: CLIENTS (COMMERCIAL / ADVISORY CLIENT ACCOUNTS)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.clients (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_code           VARCHAR(64) NOT NULL UNIQUE,
  legal_name            VARCHAR(255) NOT NULL,
  trading_name          VARCHAR(160),
  industry              VARCHAR(100),
  primary_jurisdiction  VARCHAR(100) NOT NULL DEFAULT 'Global',
  jurisdictions         TEXT[] NOT NULL DEFAULT ARRAY['Global']::TEXT[],
  status                public.client_status NOT NULL DEFAULT 'ONBOARDING',
  billing_email         VARCHAR(255),
  stripe_customer_id    VARCHAR(128) UNIQUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_clients_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT chk_clients_code_format
    CHECK (client_code ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$'),
  CONSTRAINT chk_clients_billing_email
    CHECK (billing_email IS NULL OR billing_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

CREATE INDEX IF NOT EXISTS idx_clients_tenant_id ON public.clients (tenant_id);
CREATE INDEX IF NOT EXISTS idx_clients_tenant_status ON public.clients (tenant_id, status);

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. TABLE 4 OF 13: ORGANIZATIONS (GRC WORKSPACES BOUND TO CLIENT + TENANT)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organizations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_id           UUID NOT NULL,
  slug                VARCHAR(64) NOT NULL UNIQUE,
  name                VARCHAR(128) NOT NULL,
  legal_name          VARCHAR(255),
  custom_domain       VARCHAR(255) UNIQUE,
  logo_url            TEXT,
  primary_color       VARCHAR(16) NOT NULL DEFAULT '#00205b',
  secondary_color     VARCHAR(16) NOT NULL DEFAULT '#51606C',
  industry            VARCHAR(64),
  company_size        VARCHAR(32),
  jurisdictions       TEXT[] NOT NULL DEFAULT ARRAY['Global']::TEXT[],
  plan                public.subscription_tier NOT NULL DEFAULT 'ENTERPRISE_ANNUAL',
  billing_cycle       public.billing_cycle NOT NULL DEFAULT 'ANNUAL',
  billing_status      VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  billing_email       VARCHAR(255),
  stripe_customer_id  VARCHAR(128),
  max_frameworks      INTEGER NOT NULL DEFAULT 10,
  max_seats           INTEGER NOT NULL DEFAULT 50,
  storage_quota_mb    INTEGER NOT NULL DEFAULT 50000,
  storage_used_mb     INTEGER NOT NULL DEFAULT 0,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_organizations_client_tenant
    FOREIGN KEY (client_id, tenant_id)
    REFERENCES public.clients(id, tenant_id)
    ON DELETE RESTRICT,
  CONSTRAINT uq_organizations_id_tenant UNIQUE (id, tenant_id),
  CONSTRAINT uq_organizations_id_client_tenant UNIQUE (id, client_id, tenant_id),
  CONSTRAINT chk_organizations_slug_format
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT chk_organizations_primary_color
    CHECK (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT chk_organizations_secondary_color
    CHECK (secondary_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT chk_organizations_billing_status
    CHECK (billing_status IN ('ACTIVE', 'PAST_DUE', 'TRIAL', 'CANCELED')),
  CONSTRAINT chk_organizations_billing_email
    CHECK (billing_email IS NULL OR billing_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT chk_organizations_quotas
    CHECK (
      max_frameworks > 0
      AND max_seats > 0
      AND storage_quota_mb > 0
      AND storage_used_mb >= 0
      AND storage_used_mb <= storage_quota_mb
    )
);

CREATE INDEX IF NOT EXISTS idx_organizations_tenant_id ON public.organizations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_organizations_client_id ON public.organizations (client_id);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_status ON public.organizations (plan, billing_status);

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. TABLE 5 OF 13: USER PROFILES (SYNCHRONIZED 1:1 WITH auth.users)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id         UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email                VARCHAR(255) NOT NULL UNIQUE,
  full_name            VARCHAR(128) NOT NULL,
  job_title            VARCHAR(128),
  avatar_url           TEXT,
  default_perspective  public.user_perspective_role NOT NULL DEFAULT 'CLIENT',
  account_status       VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  is_grimsky_advisor   BOOLEAN NOT NULL DEFAULT FALSE,
  is_platform_admin    BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled          BOOLEAN NOT NULL DEFAULT FALSE,
  last_active_at       TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_user_profiles_email_format
    CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT chk_user_profiles_full_name_nonempty
    CHECK (char_length(trim(full_name)) >= 2),
  CONSTRAINT chk_user_profiles_account_status
    CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'DEACTIVATED'))
);

COMMENT ON COLUMN public.user_profiles.default_perspective IS
  'UI display preference only. NEVER evaluated as an authorization or security role.';
COMMENT ON COLUMN public.user_profiles.mfa_enabled IS
  'Read-only reflection of verified authentication MFA state. Maintained strictly by trusted authentication synchronization, never self-reported by users.';
COMMENT ON COLUMN public.user_profiles.email IS
  'Authoritative email synchronized strictly from auth.users.email. Ordinary users cannot modify directly.';

CREATE INDEX IF NOT EXISTS idx_user_profiles_auth_user_id ON public.user_profiles (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles (email);
CREATE INDEX IF NOT EXISTS idx_user_profiles_advisors
  ON public.user_profiles (id)
  WHERE is_grimsky_advisor = TRUE AND account_status = 'ACTIVE';

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. TABLE 6 OF 13: ORGANIZATIONAL UNITS
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organizational_units (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL,
  organization_id    UUID NOT NULL,
  parent_unit_id     UUID,
  unit_code          VARCHAR(64) NOT NULL,
  name               VARCHAR(150) NOT NULL,
  unit_type          VARCHAR(48) NOT NULL DEFAULT 'DEPARTMENT',
  jurisdiction       VARCHAR(100),
  head_user_id       UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  is_in_audit_scope  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_org_units_organization_tenant
    FOREIGN KEY (organization_id, tenant_id)
    REFERENCES public.organizations(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_org_units_id_org UNIQUE (id, organization_id),
  CONSTRAINT uq_org_units_org_code UNIQUE (organization_id, unit_code),
  CONSTRAINT fk_org_units_parent_same_org
    FOREIGN KEY (parent_unit_id, organization_id)
    REFERENCES public.organizational_units(id, organization_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_org_units_no_self_parent
    CHECK (parent_unit_id IS NULL OR parent_unit_id <> id),
  CONSTRAINT chk_org_units_type
    CHECK (
      unit_type IN (
        'SUBSIDIARY',
        'DIVISION',
        'DEPARTMENT',
        'BUSINESS_UNIT',
        'REGIONAL_OFFICE',
        'OPERATIONAL_TEAM'
      )
    )
);

CREATE INDEX IF NOT EXISTS idx_org_units_tenant_org ON public.organizational_units (tenant_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_org_units_parent ON public.organizational_units (parent_unit_id);

DROP TRIGGER IF EXISTS trg_org_units_updated_at ON public.organizational_units;
CREATE TRIGGER trg_org_units_updated_at
  BEFORE UPDATE ON public.organizational_units
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 10. TABLES 7, 8, 9 OF 13: ROLES, PERMISSIONS & ROLE_PERMISSIONS
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.roles (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  code             VARCHAR(64) NOT NULL,
  membership_role  public.membership_role NOT NULL,
  name             VARCHAR(128) NOT NULL,
  description      TEXT NOT NULL,
  is_system_role   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_roles_code_format
    CHECK (code ~ '^[A-Z0-9_]{2,64}$'),
  CONSTRAINT chk_roles_system_tenant_consistency
    CHECK (
      (is_system_role = TRUE AND tenant_id IS NULL)
      OR (is_system_role = FALSE AND tenant_id IS NOT NULL)
    )
);

COMMENT ON TABLE public.roles IS
  'Authoritative role catalog mapped to atomic permissions. Custom tenant role mutation is restricted to platform administrators until dedicated role-governance workflows are implemented.';

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_system_code
  ON public.roles (code)
  WHERE tenant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_roles_tenant_code
  ON public.roles (tenant_id, code)
  WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_roles_tenant_id ON public.roles (tenant_id);

DROP TRIGGER IF EXISTS trg_roles_updated_at ON public.roles;
CREATE TRIGGER trg_roles_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.permissions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code         VARCHAR(100) NOT NULL UNIQUE,
  resource     VARCHAR(64) NOT NULL,
  action       VARCHAR(64) NOT NULL,
  description  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_permissions_code_format
    CHECK (code ~ '^[a-z0-9_]+\.[a-z0-9_]+$')
);

CREATE INDEX IF NOT EXISTS idx_permissions_resource ON public.permissions (resource);

DROP TRIGGER IF EXISTS trg_permissions_updated_at ON public.permissions;
CREATE TRIGGER trg_permissions_updated_at
  BEFORE UPDATE ON public.permissions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

CREATE TABLE IF NOT EXISTS public.role_permissions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id        UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id  UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_role_permissions_pair UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON public.role_permissions (role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id ON public.role_permissions (permission_id);

DROP TRIGGER IF EXISTS trg_role_permissions_updated_at ON public.role_permissions;
CREATE TRIGGER trg_role_permissions_updated_at
  BEFORE UPDATE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. TABLE 10 OF 13: CLIENT ENGAGEMENTS (CREATED BEFORE MEMBERSHIPS SO
--     SCOPED AUDITOR MEMBERSHIPS CAN REFERENCE ENGAGEMENT DIRECTLY)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.client_engagements (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  client_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  lead_advisor_user_id    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  engagement_code         VARCHAR(64) NOT NULL,
  title                   VARCHAR(200) NOT NULL,
  stage                   public.engagement_stage NOT NULL DEFAULT 'ONBOARDING',
  methodology_version     VARCHAR(32) NOT NULL DEFAULT 'GRAM v2.1',
  target_frameworks       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  start_date              DATE NOT NULL DEFAULT CURRENT_DATE,
  target_completion_date  DATE,
  next_milestone          VARCHAR(200),
  next_milestone_date     DATE,
  status                  VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_client_engagements_org_code UNIQUE (organization_id, engagement_code),
  CONSTRAINT uq_client_engagements_id_org UNIQUE (id, organization_id),
  CONSTRAINT fk_client_engagements_org_client_tenant
    FOREIGN KEY (organization_id, client_id, tenant_id)
    REFERENCES public.organizations(id, client_id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_client_engagements_status
    CHECK (status IN ('PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELED')),
  CONSTRAINT chk_client_engagements_dates
    CHECK (target_completion_date IS NULL OR target_completion_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_client_engagements_tenant_org
  ON public.client_engagements (tenant_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_client_engagements_client_stage
  ON public.client_engagements (client_id, stage, status);
CREATE INDEX IF NOT EXISTS idx_client_engagements_lead_advisor
  ON public.client_engagements (lead_advisor_user_id);

DROP TRIGGER IF EXISTS trg_client_engagements_updated_at ON public.client_engagements;
CREATE TRIGGER trg_client_engagements_updated_at
  BEFORE UPDATE ON public.client_engagements
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. TABLE 11 OF 13: ORGANIZATION MEMBERSHIPS (WITH ENGAGEMENT-SCOPED
--     AUDITOR RESTRICTIONS & ANTI-ADVISOR-BYPASS CONSTRAINT)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organization_memberships (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                  UUID NOT NULL,
  organization_id            UUID NOT NULL,
  user_profile_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  organizational_unit_id     UUID,
  role_id                    UUID NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  role                       public.membership_role NOT NULL DEFAULT 'VIEWER',
  perspective                public.user_perspective_role NOT NULL DEFAULT 'STAFF',
  status                     public.membership_status NOT NULL DEFAULT 'ACTIVE',
  title                      VARCHAR(128),
  department                 VARCHAR(64),
  invited_by_user_id         UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  joined_at                  TIMESTAMPTZ,
  -- Engagement-specific external auditor scoping controls
  scoped_engagement_id       UUID,
  approved_assessment_scope  JSONB NOT NULL DEFAULT '{}'::jsonb,
  allowed_frameworks         TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  approved_evidence_only     BOOLEAN NOT NULL DEFAULT TRUE,
  access_expires_at          TIMESTAMPTZ,
  revoked_at                 TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_org_memberships_org_user UNIQUE (organization_id, user_profile_id),
  CONSTRAINT fk_org_memberships_org_tenant
    FOREIGN KEY (organization_id, tenant_id)
    REFERENCES public.organizations(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_org_memberships_unit_same_org
    FOREIGN KEY (organizational_unit_id, organization_id)
    REFERENCES public.organizational_units(id, organization_id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_org_memberships_scoped_engagement_same_org
    FOREIGN KEY (scoped_engagement_id, organization_id)
    REFERENCES public.client_engagements(id, organization_id)
    ON DELETE RESTRICT,
  -- Prevent bypassing professional advisor verification via ordinary memberships
  CONSTRAINT chk_org_memberships_no_advisor_bypass
    CHECK (role <> 'ADVISOR'),
  -- External auditors MUST be engagement-scoped, time-bounded, and limited to approved evidence
  CONSTRAINT chk_org_memberships_auditor_scoping
    CHECK (
      (
        role = 'AUDITOR'
        AND scoped_engagement_id IS NOT NULL
        AND access_expires_at IS NOT NULL
        AND approved_evidence_only = TRUE
        AND cardinality(allowed_frameworks) > 0
      )
      OR (
        role <> 'AUDITOR'
        AND scoped_engagement_id IS NULL
      )
    ),
  CONSTRAINT chk_org_memberships_revoked_consistency
    CHECK (
      (status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (status <> 'REVOKED' AND revoked_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_org_memberships_tenant_org
  ON public.organization_memberships (tenant_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_org_memberships_user_status
  ON public.organization_memberships (user_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_org_memberships_org_role_status
  ON public.organization_memberships (organization_id, role, status);
CREATE INDEX IF NOT EXISTS idx_org_memberships_auditor_scope
  ON public.organization_memberships (user_profile_id, organization_id, scoped_engagement_id)
  WHERE role = 'AUDITOR' AND status = 'ACTIVE' AND revoked_at IS NULL;

DROP TRIGGER IF EXISTS trg_org_memberships_updated_at ON public.organization_memberships;
CREATE TRIGGER trg_org_memberships_updated_at
  BEFORE UPDATE ON public.organization_memberships
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 13. TABLE 12 OF 13: ADVISOR ASSIGNMENTS (PLATFORM-APPROVED ADVISORS ONLY)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.advisor_assignments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            UUID NOT NULL,
  client_id            UUID NOT NULL,
  organization_id      UUID NOT NULL,
  advisor_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  assignment_role      VARCHAR(48) NOT NULL DEFAULT 'LEAD_ADVISOR',
  is_primary           BOOLEAN NOT NULL DEFAULT FALSE,
  status               VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  assigned_by_user_id  UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  assigned_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at           TIMESTAMPTZ,
  scope_notes          TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_advisor_assignments_org_advisor UNIQUE (organization_id, advisor_user_id),
  CONSTRAINT fk_advisor_assignments_org_client_tenant
    FOREIGN KEY (organization_id, client_id, tenant_id)
    REFERENCES public.organizations(id, client_id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_advisor_assignment_role
    CHECK (
      assignment_role IN (
        'LEAD_ADVISOR',
        'SUPPORTING_ADVISOR',
        'METHODOLOGY_REVIEWER',
        'QUALITY_ASSURANCE'
      )
    ),
  CONSTRAINT chk_advisor_assignment_status
    CHECK (status IN ('ACTIVE', 'PAUSED', 'REVOKED')),
  CONSTRAINT chk_advisor_revoked_consistency
    CHECK (
      (status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (status <> 'REVOKED' AND revoked_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_advisor_assignments_advisor_active
  ON public.advisor_assignments (advisor_user_id, status);
CREATE INDEX IF NOT EXISTS idx_advisor_assignments_tenant_org
  ON public.advisor_assignments (tenant_id, organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_advisor_assignments_primary_per_org
  ON public.advisor_assignments (organization_id)
  WHERE is_primary = TRUE AND status = 'ACTIVE';

DROP TRIGGER IF EXISTS trg_advisor_assignments_updated_at ON public.advisor_assignments;
CREATE TRIGGER trg_advisor_assignments_updated_at
  BEFORE UPDATE ON public.advisor_assignments
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 14. TABLE 13 OF 13: MODULE ENTITLEMENTS (PLATFORM-ADMINISTERED LICENSING)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.module_entitlements (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL,
  organization_id     UUID NOT NULL,
  module_id           public.product_module_id NOT NULL,
  is_enabled          BOOLEAN NOT NULL DEFAULT TRUE,
  status              public.entitlement_status NOT NULL DEFAULT 'ACTIVE',
  seat_limit          INTEGER,
  storage_limit_gb    INTEGER NOT NULL DEFAULT 25,
  feature_flags       JSONB NOT NULL DEFAULT '{}'::jsonb,
  effective_from      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_until     TIMESTAMPTZ,
  granted_by_user_id  UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_module_entitlements_org_module UNIQUE (organization_id, module_id),
  CONSTRAINT fk_module_entitlements_org_tenant
    FOREIGN KEY (organization_id, tenant_id)
    REFERENCES public.organizations(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT chk_module_entitlements_seat_limit
    CHECK (seat_limit IS NULL OR seat_limit > 0),
  CONSTRAINT chk_module_entitlements_storage_limit
    CHECK (storage_limit_gb > 0),
  CONSTRAINT chk_module_entitlements_window
    CHECK (effective_until IS NULL OR effective_until > effective_from)
);

CREATE INDEX IF NOT EXISTS idx_module_entitlements_tenant_org
  ON public.module_entitlements (tenant_id, organization_id);
CREATE INDEX IF NOT EXISTS idx_module_entitlements_active
  ON public.module_entitlements (organization_id, module_id)
  WHERE is_enabled = TRUE AND status = 'ACTIVE';

DROP TRIGGER IF EXISTS trg_module_entitlements_updated_at ON public.module_entitlements;
CREATE TRIGGER trg_module_entitlements_updated_at
  BEFORE UPDATE ON public.module_entitlements
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 15. CANONICAL SYSTEM ROLES & UNIFIED PERMISSION CATALOG (ZERO CLIENT DATA)
-- -----------------------------------------------------------------------------
-- Notice: AUDITOR receives ZERO broad operational permissions here. External
-- auditors are gated exclusively through engagement-scoped authorization.

INSERT INTO public.roles (tenant_id, code, membership_role, name, description, is_system_role)
VALUES
  (NULL, 'OWNER',              'OWNER',              'Organization Owner',  'Full non-commercial organizational governance, owner transfer, and membership administration.', TRUE),
  (NULL, 'ADMIN',              'ADMIN',              'Workspace Admin',     'Manages organizational profile, units, engagements, and non-owner memberships.', TRUE),
  (NULL, 'COMPLIANCE_MANAGER', 'COMPLIANCE_MANAGER', 'Compliance Manager',  'Manages organizational units and operational readiness workflows.', TRUE),
  (NULL, 'EDITOR',             'EDITOR',             'Contributor / Editor','Reads authorized workspace structures and updates assigned operational records in later modules.', TRUE),
  (NULL, 'VIEWER',             'VIEWER',             'Staff Viewer',        'Read-only visibility into authorized active organization structures.', TRUE),
  (NULL, 'ADVISOR',            'ADVISOR',            'Grimsky Advisor',     'Platform-approved professional advisor assigned through advisor_assignments.', TRUE),
  (NULL, 'AUDITOR',            'AUDITOR',            'External Auditor',    'Strictly engagement-scoped, time-bounded external assurance observer with zero broad tenant access.', TRUE)
ON CONFLICT (code) WHERE tenant_id IS NULL DO NOTHING;

INSERT INTO public.permissions (code, resource, action, description)
VALUES
  ('client.read',             'client',              'read',   'View client legal profile for authorized organization'),
  ('client.update_profile',   'client',              'update', 'Update non-commercial client profile metadata'),
  ('organization.read',       'organization',        'read',   'View organization profile and hierarchy'),
  ('organization.update',     'organization',        'update', 'Update non-commercial organization profile metadata'),
  ('org_unit.read',           'organizational_unit', 'read',   'View organizational units'),
  ('org_unit.manage',         'organizational_unit', 'manage', 'Create and update organizational units'),
  ('org_unit.delete',         'organizational_unit', 'delete', 'Delete organizational units'),
  ('membership.read',         'membership',          'read',   'View organization members and roles'),
  ('membership.manage',       'membership',          'manage', 'Invite, update, and remove organization memberships'),
  ('advisor.read',            'advisor_assignment',  'read',   'View assigned Grimsky advisors for the organization'),
  ('engagement.read',         'client_engagement',   'read',   'View client readiness engagements'),
  ('engagement.manage',       'client_engagement',   'manage', 'Create and update client readiness engagements'),
  ('engagement.delete',       'client_engagement',   'delete', 'Delete client readiness engagements'),
  ('entitlement.read',        'module_entitlement',  'read',   'View enabled Grimsky modules and quotas')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON (
  (r.code = 'OWNER' AND p.code IN (
    'client.read','client.update_profile',
    'organization.read','organization.update',
    'org_unit.read','org_unit.manage','org_unit.delete',
    'membership.read','membership.manage',
    'advisor.read',
    'engagement.read','engagement.manage','engagement.delete',
    'entitlement.read'
  ))
  OR (r.code = 'ADMIN' AND p.code IN (
    'client.read',
    'organization.read','organization.update',
    'org_unit.read','org_unit.manage','org_unit.delete',
    'membership.read','membership.manage',
    'advisor.read',
    'engagement.read','engagement.manage',
    'entitlement.read'
  ))
  OR (r.code = 'COMPLIANCE_MANAGER' AND p.code IN (
    'client.read','organization.read',
    'org_unit.read','org_unit.manage',
    'membership.read','advisor.read',
    'engagement.read','entitlement.read'
  ))
  OR (r.code = 'ADVISOR' AND p.code IN (
    'client.read','organization.read',
    'org_unit.read','membership.read',
    'advisor.read','engagement.read','engagement.manage',
    'entitlement.read'
  ))
  OR (r.code IN ('EDITOR', 'VIEWER') AND p.code IN (
    'organization.read','org_unit.read','membership.read','engagement.read','entitlement.read'
  ))
)
WHERE r.tenant_id IS NULL
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 16. HARDENED INTERNAL AUTHORIZATION HELPERS (grimsky_internal, search_path='')
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION grimsky_internal.is_trusted_backend()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    auth.uid() IS NULL
    AND (
      auth.role() = 'service_role'
      OR (
        COALESCE(auth.role(), '') = ''
        AND pg_catalog.session_user IN ('postgres', 'supabase_admin')
      )
    );
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.current_user_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT up.id
  FROM public.user_profiles up
  WHERE up.auth_user_id = auth.uid()
    AND up.account_status = 'ACTIVE'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_profiles up
    WHERE up.auth_user_id = auth.uid()
      AND up.account_status = 'ACTIVE'
      AND up.is_platform_admin = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.current_session_has_mfa()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((auth.jwt() ->> 'aal') = 'aal2', FALSE);
$$;

-- Operational lifecycle check: TRUE only for ACTIVE/TRIAL tenant + active org + non-offboarded client
CREATE OR REPLACE FUNCTION grimsky_internal.is_org_operational(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations o
    JOIN public.tenants t ON t.id = o.tenant_id
    JOIN public.clients c ON c.id = o.client_id AND c.tenant_id = o.tenant_id
    WHERE o.id = target_org_id
      AND o.is_active = TRUE
      AND t.status IN ('ACTIVE', 'TRIAL')
      AND c.status <> 'OFFBOARDED'
  );
$$;

-- Returns organization IDs where the authenticated active user holds READ visibility,
-- strictly enforcing tenant/organization lifecycle rules and excluding external auditors.
-- * ACTIVE/TRIAL + is_active=TRUE: all active non-auditor members & verified active advisors
-- * SUSPENDED tenant OR is_active=FALSE org (not ARCHIVED): read-only exception for OWNER/ADMIN only
-- * ARCHIVED tenant: ZERO client/advisor access (platform_admin only via separate check)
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
  WHERE aa.advisor_user_id = grimsky_internal.current_user_profile_id()
    AND aa.status = 'ACTIVE'
    AND aa.revoked_at IS NULL
    AND up.is_grimsky_advisor = TRUE
    AND up.account_status = 'ACTIVE'
    AND t.status IN ('ACTIVE', 'TRIAL')
    AND o.is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.authorized_tenant_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT DISTINCT o.tenant_id
  FROM public.organizations o
  WHERE o.id IN (SELECT grimsky_internal.authorized_organization_ids());
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.authorized_client_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT DISTINCT o.client_id
  FROM public.organizations o
  WHERE o.id IN (SELECT grimsky_internal.authorized_organization_ids());
$$;

-- Unified permission-based authorization helper.
-- p_require_operational = TRUE blocks all mutations on SUSPENDED/ARCHIVED tenants or inactive orgs.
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
      -- Path A: Active internal organizational membership (never AUDITOR, never ADVISOR)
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
      -- Path B: Verified, platform-approved active Grimsky Advisor assignment
      OR EXISTS (
        SELECT 1
        FROM public.advisor_assignments aa
        JOIN public.user_profiles up ON up.id = aa.advisor_user_id
        JOIN public.organizations o ON o.id = aa.organization_id
        JOIN public.tenants t ON t.id = o.tenant_id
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
          AND p.code = permission_code
      )
    );
$$;

-- Strict role helper (reserved for OWNER-specific governance checks, lifecycle-aware)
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

CREATE OR REPLACE FUNCTION grimsky_internal.is_tenant_owner(target_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_memberships om
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.tenants t ON t.id = o.tenant_id
    WHERE om.tenant_id = target_tenant_id
      AND om.user_profile_id = grimsky_internal.current_user_profile_id()
      AND om.status = 'ACTIVE'
      AND om.revoked_at IS NULL
      AND om.role = 'OWNER'
      AND t.status IN ('ACTIVE', 'TRIAL')
      AND o.is_active = TRUE
  );
$$;

-- Engagement-scoped external auditor check (strictly enforces org, engagement,
-- expiration, revocation, active engagement stage, and active tenant/org lifecycle)
CREATE OR REPLACE FUNCTION grimsky_internal.has_scoped_auditor_engagement_access(
  target_org_id UUID,
  target_engagement_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_memberships om
    JOIN public.client_engagements ce
      ON ce.id = om.scoped_engagement_id
     AND ce.organization_id = om.organization_id
    JOIN public.organizations o ON o.id = om.organization_id
    JOIN public.tenants t ON t.id = o.tenant_id
    WHERE om.organization_id = target_org_id
      AND om.scoped_engagement_id = target_engagement_id
      AND om.user_profile_id = grimsky_internal.current_user_profile_id()
      AND om.role = 'AUDITOR'
      AND om.status = 'ACTIVE'
      AND om.revoked_at IS NULL
      AND om.access_expires_at > pg_catalog.now()
      AND om.approved_evidence_only = TRUE
      AND pg_catalog.cardinality(om.allowed_frameworks) > 0
      AND ce.status = 'ACTIVE'
      AND ce.stage IN ('ADVISOR_VALIDATION', 'AUDIT_PREP')
      AND t.status IN ('ACTIVE', 'TRIAL')
      AND o.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION grimsky_internal.shares_authorized_organization(target_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_memberships om
    WHERE om.user_profile_id = target_profile_id
      AND om.status IN ('ACTIVE', 'INVITED')
      AND om.revoked_at IS NULL
      AND om.organization_id IN (SELECT grimsky_internal.authorized_organization_ids())
  )
  OR EXISTS (
    SELECT 1
    FROM public.advisor_assignments aa
    WHERE aa.advisor_user_id = target_profile_id
      AND aa.status = 'ACTIVE'
      AND aa.revoked_at IS NULL
      AND aa.organization_id IN (SELECT grimsky_internal.authorized_organization_ids())
  );
$$;

-- Restrict helper function privileges strictly
REVOKE ALL ON FUNCTION grimsky_internal.is_trusted_backend() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.current_user_profile_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.is_platform_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.current_session_has_mfa() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.is_org_operational(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.authorized_organization_ids() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.authorized_tenant_ids() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.authorized_client_ids() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.has_org_permission(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.has_org_role(UUID, public.membership_role[], BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.is_tenant_owner(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.has_scoped_auditor_engagement_access(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grimsky_internal.shares_authorized_organization(UUID) FROM PUBLIC, anon, authenticated;

-- Grant EXECUTE to authenticated ONLY on helpers evaluated by RLS policies
GRANT EXECUTE ON FUNCTION grimsky_internal.current_user_profile_id() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.current_session_has_mfa() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.is_org_operational(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.authorized_organization_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.authorized_tenant_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.authorized_client_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.has_org_permission(UUID, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.has_org_role(UUID, public.membership_role[], BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.is_tenant_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.has_scoped_auditor_engagement_access(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION grimsky_internal.shares_authorized_organization(UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 17. IDENTITY PROTECTION, COMMERCIAL LOCKDOWN & RELATIONSHIP TRIGGERS
-- -----------------------------------------------------------------------------

-- 17.1 Controlled auth.users -> public.user_profiles initialization & email sync
CREATE OR REPLACE FUNCTION grimsky_internal.handle_auth_user_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name TEXT;
BEGIN
  IF NEW.email IS NULL OR trim(NEW.email) = '' THEN
    RETURN NEW;
  END IF;

  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(NEW.email, '@', 1)
  );
  IF char_length(v_display_name) < 2 THEN
    v_display_name := 'User';
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.user_profiles (
      auth_user_id,
      email,
      full_name,
      account_status,
      is_grimsky_advisor,
      is_platform_admin,
      mfa_enabled
    )
    VALUES (
      NEW.id,
      lower(trim(NEW.email)),
      left(v_display_name, 128),
      'ACTIVE',
      FALSE,
      FALSE,
      FALSE
    )
    ON CONFLICT (auth_user_id) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND NEW.email IS DISTINCT FROM OLD.email THEN
    PERFORM pg_catalog.set_config('grimsky.internal_auth_sync', 'true', TRUE);
    UPDATE public.user_profiles
       SET email = lower(trim(NEW.email)),
           updated_at = pg_catalog.now()
     WHERE auth_user_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.handle_auth_user_sync() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created_grimsky ON auth.users;
CREATE TRIGGER on_auth_user_created_grimsky
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.handle_auth_user_sync();

DROP TRIGGER IF EXISTS on_auth_user_email_updated_grimsky ON auth.users;
CREATE TRIGGER on_auth_user_email_updated_grimsky
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.handle_auth_user_sync();

-- 17.2 Protect security-sensitive fields on public.user_profiles
CREATE OR REPLACE FUNCTION grimsky_internal.protect_user_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_internal_sync BOOLEAN := COALESCE(pg_catalog.current_setting('grimsky.internal_auth_sync', TRUE) = 'true', FALSE);
  v_is_privileged BOOLEAN := grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin();
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
    RAISE EXCEPTION 'Forbidden: immutable user identity fields (id, auth_user_id) cannot be changed.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email AND NOT v_internal_sync AND NOT grimsky_internal.is_trusted_backend() THEN
    RAISE EXCEPTION 'Forbidden: user email is synchronized strictly from Supabase Auth and cannot be modified directly.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_privileged THEN
    IF NEW.is_platform_admin IS DISTINCT FROM OLD.is_platform_admin THEN
      RAISE EXCEPTION 'Forbidden: only platform administrators may modify is_platform_admin.' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_grimsky_advisor IS DISTINCT FROM OLD.is_grimsky_advisor THEN
      RAISE EXCEPTION 'Forbidden: only platform administrators may modify is_grimsky_advisor.' USING ERRCODE = '42501';
    END IF;
    IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Forbidden: only platform administrators may modify account_status.' USING ERRCODE = '42501';
    END IF;
    IF NEW.mfa_enabled IS DISTINCT FROM OLD.mfa_enabled THEN
      RAISE EXCEPTION 'Forbidden: mfa_enabled cannot be self-reported by users.' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_user_profile_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_user_profiles_protect_fields ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_protect_fields
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_user_profile_fields();

-- 17.3 Protect tenants immutable ID
CREATE OR REPLACE FUNCTION grimsky_internal.protect_tenant_identity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Forbidden: tenant id is immutable.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_tenant_identity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_tenants_protect_identity ON public.tenants;
CREATE TRIGGER trg_tenants_protect_identity
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_tenant_identity();

-- 17.4 Protect clients immutable identity & commercial fields
CREATE OR REPLACE FUNCTION grimsky_internal.protect_client_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allow_migration BOOLEAN := COALESCE(pg_catalog.current_setting('grimsky.allow_identity_migration', TRUE) = 'true', FALSE);
  v_is_admin BOOLEAN := grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin();
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Forbidden: client id is immutable.' USING ERRCODE = '42501';
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    IF NOT (grimsky_internal.is_trusted_backend() AND v_allow_migration) THEN
      RAISE EXCEPTION 'Forbidden: client tenant_id cannot be transferred through ordinary updates.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT v_is_admin THEN
    IF NEW.client_code IS DISTINCT FROM OLD.client_code
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id THEN
      RAISE EXCEPTION 'Forbidden: commercial client fields (client_code, status, stripe_customer_id) require Grimsky platform administration.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_client_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_clients_protect_fields ON public.clients;
CREATE TRIGGER trg_clients_protect_fields
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_client_fields();

-- 17.5 Protect organizations immutable identity & commercial fields
CREATE OR REPLACE FUNCTION grimsky_internal.protect_organization_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allow_migration BOOLEAN := COALESCE(pg_catalog.current_setting('grimsky.allow_identity_migration', TRUE) = 'true', FALSE);
  v_is_admin BOOLEAN := grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin();
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Forbidden: organization id is immutable.' USING ERRCODE = '42501';
  END IF;

  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.client_id IS DISTINCT FROM OLD.client_id THEN
    IF NOT (grimsky_internal.is_trusted_backend() AND v_allow_migration) THEN
      RAISE EXCEPTION 'Forbidden: organization tenant_id and client_id cannot be transferred through ordinary updates.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT v_is_admin THEN
    IF NEW.plan IS DISTINCT FROM OLD.plan
       OR NEW.billing_cycle IS DISTINCT FROM OLD.billing_cycle
       OR NEW.billing_status IS DISTINCT FROM OLD.billing_status
       OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
       OR NEW.max_frameworks IS DISTINCT FROM OLD.max_frameworks
       OR NEW.max_seats IS DISTINCT FROM OLD.max_seats
       OR NEW.storage_quota_mb IS DISTINCT FROM OLD.storage_quota_mb
       OR NEW.storage_used_mb IS DISTINCT FROM OLD.storage_used_mb
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Forbidden: commercial and lifecycle fields on organizations require Grimsky platform administration.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_organization_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_organizations_protect_fields ON public.organizations;
CREATE TRIGGER trg_organizations_protect_fields
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_organization_fields();

-- 17.6 Validate organizational_units immutability & head_user_id membership
CREATE OR REPLACE FUNCTION grimsky_internal.validate_organizational_unit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'Forbidden: organizational unit identity (id, tenant_id, organization_id) is immutable.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.head_user_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.organization_memberships om
      JOIN public.user_profiles up ON up.id = om.user_profile_id
      WHERE om.organization_id = NEW.organization_id
        AND om.user_profile_id = NEW.head_user_id
        AND om.status = 'ACTIVE'
        AND om.revoked_at IS NULL
        AND om.role IN ('OWNER', 'ADMIN', 'COMPLIANCE_MANAGER', 'EDITOR', 'VIEWER')
        AND up.account_status = 'ACTIVE'
    ) THEN
      RAISE EXCEPTION 'Invalid head_user_id: unit head must be an active internal member of the same organization.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_organizational_unit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_org_units_validate ON public.organizational_units;
CREATE TRIGGER trg_org_units_validate
  BEFORE INSERT OR UPDATE ON public.organizational_units
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_organizational_unit();

-- 17.7 Validate roles immutability (protect canonical system roles)
CREATE OR REPLACE FUNCTION grimsky_internal.protect_system_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.is_system_role = TRUE AND NOT grimsky_internal.is_trusted_backend() THEN
    RAISE EXCEPTION 'Forbidden: canonical system roles cannot be modified or deleted via application sessions.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.protect_system_roles() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_roles_protect_system ON public.roles;
CREATE TRIGGER trg_roles_protect_system
  BEFORE UPDATE OR DELETE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.protect_system_roles();

-- 17.8 Validate organization_memberships (INSERT, UPDATE & DELETE protection,
--      immutability, derived invited_by_user_id, owner & last-owner locking)
CREATE OR REPLACE FUNCTION grimsky_internal.validate_membership_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role_tenant_id UUID;
  v_role_enum public.membership_role;
  v_actor_profile_id UUID;
  v_is_admin_or_backend BOOLEAN := grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin();
  v_other_active_owners INTEGER;
  v_org_exists BOOLEAN;
BEGIN
  -- DELETE PATH: protect OWNER memberships & last active OWNER with row lock
  IF TG_OP = 'DELETE' THEN
    -- Allow clean cascade if parent organization has already been removed
    SELECT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = OLD.organization_id)
      INTO v_org_exists;
    IF NOT v_org_exists THEN
      RETURN OLD;
    END IF;

    IF OLD.role = 'OWNER' THEN
      -- Lock organization row to serialize concurrent owner mutations
      PERFORM 1 FROM public.organizations o WHERE o.id = OLD.organization_id FOR UPDATE;

      IF NOT v_is_admin_or_backend
         AND NOT grimsky_internal.has_org_role(OLD.organization_id, ARRAY['OWNER']::public.membership_role[], TRUE) THEN
        RAISE EXCEPTION 'Forbidden: only an active Organization OWNER or platform administrator may delete an OWNER membership.'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.status = 'ACTIVE' AND OLD.revoked_at IS NULL THEN
        SELECT COUNT(*) INTO v_other_active_owners
        FROM public.organization_memberships om
        WHERE om.organization_id = OLD.organization_id
          AND om.id <> OLD.id
          AND om.role = 'OWNER'
          AND om.status = 'ACTIVE'
          AND om.revoked_at IS NULL;

        IF v_other_active_owners = 0 THEN
          RAISE EXCEPTION 'Forbidden: cannot delete the last active OWNER of organization %. Use transfer_organization_ownership() first.', OLD.organization_id
            USING ERRCODE = '23514';
        END IF;
      END IF;
    END IF;

    RETURN OLD;
  END IF;

  -- UPDATE PATH: enforce immutable membership identity
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.user_profile_id IS DISTINCT FROM OLD.user_profile_id THEN
      RAISE EXCEPTION 'Forbidden: membership identity (id, tenant_id, organization_id, user_profile_id) cannot be transferred.'
        USING ERRCODE = '42501';
    END IF;
    -- Preserve original invited_by_user_id on updates
    NEW.invited_by_user_id := OLD.invited_by_user_id;
  END IF;

  -- INSERT PATH: derive invited_by_user_id from authenticated session (never trust client spoofing)
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      v_actor_profile_id := grimsky_internal.current_user_profile_id();
      IF v_actor_profile_id IS NULL THEN
        RAISE EXCEPTION 'Forbidden: authenticated user has no active user_profiles record.' USING ERRCODE = '42501';
      END IF;
      NEW.invited_by_user_id := v_actor_profile_id;
    ELSIF NEW.invited_by_user_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.user_profiles up
        WHERE up.id = NEW.invited_by_user_id
          AND up.account_status = 'ACTIVE'
          AND (
            up.is_platform_admin = TRUE
            OR EXISTS (
              SELECT 1 FROM public.organization_memberships om
              WHERE om.organization_id = NEW.organization_id
                AND om.user_profile_id = up.id
                AND om.status = 'ACTIVE'
                AND om.role IN ('OWNER', 'ADMIN')
            )
          )
      ) THEN
        RAISE EXCEPTION 'Invalid invited_by_user_id: actor must be an active platform administrator or organization owner/admin.'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  -- Verify target user_profile is active
  IF NOT EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = NEW.user_profile_id
      AND up.account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Invalid user_profile_id: target user profile must exist and have ACTIVE account_status.'
      USING ERRCODE = '23514';
  END IF;

  -- Verify role_id matches tenant scope and membership_role enum
  SELECT r.tenant_id, r.membership_role
  INTO v_role_tenant_id, v_role_enum
  FROM public.roles r
  WHERE r.id = NEW.role_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid role_id referenced in organization_memberships.' USING ERRCODE = '23503';
  END IF;

  IF v_role_tenant_id IS NOT NULL AND v_role_tenant_id <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Cross-tenant role assignment is prohibited.' USING ERRCODE = '42501';
  END IF;

  IF v_role_enum <> NEW.role THEN
    RAISE EXCEPTION 'Membership role (%) must match roles.membership_role (%).', NEW.role, v_role_enum
      USING ERRCODE = '23514';
  END IF;

  -- Protect OWNER creation, promotion, demotion, suspension & revocation
  IF NEW.role = 'OWNER' OR (TG_OP = 'UPDATE' AND OLD.role = 'OWNER') THEN
    PERFORM 1 FROM public.organizations o WHERE o.id = NEW.organization_id FOR UPDATE;

    IF NOT v_is_admin_or_backend
       AND NOT grimsky_internal.has_org_role(NEW.organization_id, ARRAY['OWNER']::public.membership_role[], TRUE) THEN
      RAISE EXCEPTION 'Forbidden: only an active Organization OWNER or platform administrator may assign or modify OWNER memberships.'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND OLD.role = 'OWNER'
       AND OLD.status = 'ACTIVE'
       AND OLD.revoked_at IS NULL
       AND (NEW.role <> 'OWNER' OR NEW.status <> 'ACTIVE' OR NEW.revoked_at IS NOT NULL) THEN
      SELECT COUNT(*) INTO v_other_active_owners
      FROM public.organization_memberships om
      WHERE om.organization_id = OLD.organization_id
        AND om.id <> OLD.id
        AND om.role = 'OWNER'
        AND om.status = 'ACTIVE'
        AND om.revoked_at IS NULL;

      IF v_other_active_owners = 0 THEN
        RAISE EXCEPTION 'Forbidden: cannot demote, suspend, or revoke the last active OWNER of organization %. Use transfer_organization_ownership() instead.', OLD.organization_id
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_membership_lifecycle() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_org_memberships_validate_lifecycle ON public.organization_memberships;
CREATE TRIGGER trg_org_memberships_validate_lifecycle
  BEFORE INSERT OR UPDATE OR DELETE ON public.organization_memberships
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_membership_lifecycle();

-- 17.9 Validate advisor_assignments (verified advisor eligibility + admin approval)
CREATE OR REPLACE FUNCTION grimsky_internal.validate_advisor_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_profile_id UUID;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.advisor_user_id IS DISTINCT FROM OLD.advisor_user_id THEN
      RAISE EXCEPTION 'Forbidden: advisor assignment identity fields are immutable.'
        USING ERRCODE = '42501';
    END IF;
    NEW.assigned_by_user_id := OLD.assigned_by_user_id;
  END IF;

  -- Strictly require verified Grimsky platform administration or trusted backend
  IF NOT (grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin()) THEN
    RAISE EXCEPTION 'Forbidden: only authorized Grimsky platform administrators may approve or modify advisor assignments.'
      USING ERRCODE = '42501';
  END IF;

  -- Derive assigned_by_user_id from authenticated admin session on INSERT
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      v_actor_profile_id := grimsky_internal.current_user_profile_id();
      NEW.assigned_by_user_id := v_actor_profile_id;
    ELSIF NEW.assigned_by_user_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.user_profiles up
        WHERE up.id = NEW.assigned_by_user_id
          AND up.is_platform_admin = TRUE
          AND up.account_status = 'ACTIVE'
      ) THEN
        RAISE EXCEPTION 'Invalid assigned_by_user_id: must be an active platform administrator.'
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  -- Verify target user is an existing, active, verified Grimsky professional advisor
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_profiles up
    JOIN auth.users au ON au.id = up.auth_user_id
    WHERE up.id = NEW.advisor_user_id
      AND up.is_grimsky_advisor = TRUE
      AND up.account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Invalid advisor_user_id: assigned individual must have an active authenticated user profile with verified is_grimsky_advisor eligibility.'
      USING ERRCODE = '23514';
  END IF;

  -- Do not permit new active assignments to archived tenants
  IF NEW.status = 'ACTIVE' AND NOT EXISTS (
    SELECT 1
    FROM public.organizations o
    JOIN public.tenants t ON t.id = o.tenant_id
    WHERE o.id = NEW.organization_id
      AND t.status <> 'ARCHIVED'
  ) THEN
    RAISE EXCEPTION 'Cannot assign an active advisor to an archived tenant.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_advisor_assignment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_advisor_assignments_validate ON public.advisor_assignments;
CREATE TRIGGER trg_advisor_assignments_validate
  BEFORE INSERT OR UPDATE ON public.advisor_assignments
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_advisor_assignment();

-- 17.10 Validate client_engagements immutability & lead_advisor_user_id eligibility
CREATE OR REPLACE FUNCTION grimsky_internal.validate_client_engagement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'Forbidden: client engagement identity fields (id, tenant_id, client_id, organization_id) are immutable.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.lead_advisor_user_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.advisor_assignments aa
      JOIN public.user_profiles up ON up.id = aa.advisor_user_id
      WHERE aa.organization_id = NEW.organization_id
        AND aa.advisor_user_id = NEW.lead_advisor_user_id
        AND aa.status = 'ACTIVE'
        AND aa.revoked_at IS NULL
        AND up.is_grimsky_advisor = TRUE
        AND up.account_status = 'ACTIVE'
    ) THEN
      RAISE EXCEPTION 'Invalid lead_advisor_user_id: lead advisor must be a verified, active Grimsky advisor assigned to this organization.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_client_engagement() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_client_engagements_validate ON public.client_engagements;
CREATE TRIGGER trg_client_engagements_validate
  BEFORE INSERT OR UPDATE ON public.client_engagements
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_client_engagement();

-- 17.11 Validate module_entitlements immutability & derived granted_by_user_id
CREATE OR REPLACE FUNCTION grimsky_internal.validate_module_entitlement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.module_id IS DISTINCT FROM OLD.module_id THEN
      RAISE EXCEPTION 'Forbidden: module entitlement identity fields are immutable.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    NEW.granted_by_user_id := grimsky_internal.current_user_profile_id();
  ELSIF NEW.granted_by_user_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = NEW.granted_by_user_id
        AND up.is_platform_admin = TRUE
        AND up.account_status = 'ACTIVE'
    ) THEN
      RAISE EXCEPTION 'Invalid granted_by_user_id: must be an active platform administrator.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_module_entitlement() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_module_entitlements_validate ON public.module_entitlements;
CREATE TRIGGER trg_module_entitlements_validate
  BEFORE INSERT OR UPDATE ON public.module_entitlements
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_module_entitlement();

-- -----------------------------------------------------------------------------
-- 18. CONTROLLED WORKFLOW RPCS (OWNERSHIP TRANSFER, COMMERCIAL ADMIN, ONBOARDING)
-- -----------------------------------------------------------------------------

-- 18.1 Controlled transactional ownership transfer (prevents 0-owner race conditions)
CREATE OR REPLACE FUNCTION public.transfer_organization_ownership(
  p_organization_id UUID,
  p_new_owner_profile_id UUID,
  p_previous_owner_new_role public.membership_role DEFAULT 'ADMIN'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_profile_id UUID;
  v_is_platform_admin BOOLEAN := grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin();
  v_owner_role_id UUID;
  v_demote_role_id UUID;
  v_target_membership_id UUID;
BEGIN
  IF p_previous_owner_new_role NOT IN ('ADMIN', 'COMPLIANCE_MANAGER', 'EDITOR', 'VIEWER') THEN
    RAISE EXCEPTION 'Invalid p_previous_owner_new_role: must be ADMIN, COMPLIANCE_MANAGER, EDITOR, or VIEWER.'
      USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent ownership mutations on this organization
  PERFORM 1 FROM public.organizations o WHERE o.id = p_organization_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_is_platform_admin THEN
    IF NOT grimsky_internal.has_org_role(p_organization_id, ARRAY['OWNER']::public.membership_role[], TRUE) THEN
      RAISE EXCEPTION 'Forbidden: only an active OWNER of an operational organization or a platform administrator may transfer ownership.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  v_caller_profile_id := grimsky_internal.current_user_profile_id();

  IF v_caller_profile_id IS NOT NULL AND p_new_owner_profile_id = v_caller_profile_id THEN
    RAISE EXCEPTION 'New owner must be a different active member.' USING ERRCODE = '22023';
  END IF;

  -- Validate target member is an active internal member of the same organization
  SELECT om.id INTO v_target_membership_id
  FROM public.organization_memberships om
  JOIN public.user_profiles up ON up.id = om.user_profile_id
  WHERE om.organization_id = p_organization_id
    AND om.user_profile_id = p_new_owner_profile_id
    AND om.status = 'ACTIVE'
    AND om.revoked_at IS NULL
    AND om.role NOT IN ('AUDITOR', 'ADVISOR')
    AND up.account_status = 'ACTIVE'
  FOR UPDATE;

  IF v_target_membership_id IS NULL THEN
    RAISE EXCEPTION 'Target user must hold an active internal membership in this organization before receiving ownership.'
      USING ERRCODE = '23514';
  END IF;

  SELECT id INTO v_owner_role_id FROM public.roles WHERE code = 'OWNER' AND is_system_role = TRUE AND tenant_id IS NULL;
  SELECT id INTO v_demote_role_id FROM public.roles WHERE code = p_previous_owner_new_role::text AND is_system_role = TRUE AND tenant_id IS NULL;

  -- Step 1: Promote new owner FIRST (organization temporarily has >= 2 active owners)
  UPDATE public.organization_memberships
     SET role_id = v_owner_role_id,
         role = 'OWNER',
         perspective = 'CLIENT',
         updated_at = pg_catalog.now()
   WHERE id = v_target_membership_id;

  -- Step 2: Demote invoking owner (if invoked by an authenticated OWNER)
  IF v_caller_profile_id IS NOT NULL AND NOT grimsky_internal.is_platform_admin() THEN
    UPDATE public.organization_memberships
       SET role_id = v_demote_role_id,
           role = p_previous_owner_new_role,
           updated_at = pg_catalog.now()
     WHERE organization_id = p_organization_id
       AND user_profile_id = v_caller_profile_id
       AND role = 'OWNER'
       AND status = 'ACTIVE';
  END IF;

  RETURN jsonb_build_object(
    'organization_id', p_organization_id,
    'new_owner_profile_id', p_new_owner_profile_id,
    'previous_owner_profile_id', v_caller_profile_id,
    'transferred_at', pg_catalog.now()
  );
END;
$$;

-- 18.2 Platform-admin-only commercial configuration update for organizations
CREATE OR REPLACE FUNCTION public.admin_update_organization_commercial(
  p_organization_id UUID,
  p_plan public.subscription_tier DEFAULT NULL,
  p_billing_cycle public.billing_cycle DEFAULT NULL,
  p_billing_status VARCHAR(32) DEFAULT NULL,
  p_stripe_customer_id VARCHAR(128) DEFAULT NULL,
  p_max_frameworks INTEGER DEFAULT NULL,
  p_max_seats INTEGER DEFAULT NULL,
  p_storage_quota_mb INTEGER DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT NULL
)
RETURNS public.organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated public.organizations;
BEGIN
  IF NOT (grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin()) THEN
    RAISE EXCEPTION 'Forbidden: commercial organization administration requires Grimsky platform administrator privileges.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.organizations
     SET plan = COALESCE(p_plan, plan),
         billing_cycle = COALESCE(p_billing_cycle, billing_cycle),
         billing_status = COALESCE(p_billing_status, billing_status),
         stripe_customer_id = COALESCE(p_stripe_customer_id, stripe_customer_id),
         max_frameworks = COALESCE(p_max_frameworks, max_frameworks),
         max_seats = COALESCE(p_max_seats, max_seats),
         storage_quota_mb = COALESCE(p_storage_quota_mb, storage_quota_mb),
         is_active = COALESCE(p_is_active, is_active),
         updated_at = pg_catalog.now()
   WHERE id = p_organization_id
   RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found.' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_updated;
END;
$$;

-- 18.3 Platform-admin-only commercial configuration update for clients
CREATE OR REPLACE FUNCTION public.admin_update_client_commercial(
  p_client_id UUID,
  p_status public.client_status DEFAULT NULL,
  p_stripe_customer_id VARCHAR(128) DEFAULT NULL
)
RETURNS public.clients
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated public.clients;
BEGIN
  IF NOT (grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin()) THEN
    RAISE EXCEPTION 'Forbidden: commercial client administration requires Grimsky platform administrator privileges.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.clients
     SET status = COALESCE(p_status, status),
         stripe_customer_id = COALESCE(p_stripe_customer_id, stripe_customer_id),
         updated_at = pg_catalog.now()
   WHERE id = p_client_id
   RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Client not found.' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_updated;
END;
$$;

-- 18.4 Transactional Client Onboarding (Atomic: Tenant + Client + Organization
--      + Authorized Owner Membership + Module Entitlements + Optional Advisor)
CREATE OR REPLACE FUNCTION public.admin_onboard_client(
  p_tenant_key VARCHAR(64),
  p_tenant_display_name VARCHAR(150),
  p_client_code VARCHAR(64),
  p_client_legal_name VARCHAR(255),
  p_org_slug VARCHAR(64),
  p_org_name VARCHAR(128),
  p_owner_user_profile_id UUID,
  p_modules public.product_module_id[] DEFAULT ARRAY['ASSESS']::public.product_module_id[],
  p_plan public.subscription_tier DEFAULT 'GROWTH_TIER',
  p_billing_cycle public.billing_cycle DEFAULT 'ANNUAL',
  p_tenant_status public.tenant_status DEFAULT 'ACTIVE',
  p_requested_residency_region VARCHAR(64) DEFAULT NULL,
  p_industry VARCHAR(100) DEFAULT NULL,
  p_primary_jurisdiction VARCHAR(100) DEFAULT 'Global',
  p_advisor_user_profile_id UUID DEFAULT NULL,
  p_billing_email VARCHAR(255) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_profile_id UUID;
  v_owner_role_id UUID;
  v_tenant_id UUID;
  v_client_id UUID;
  v_org_id UUID;
  v_membership_id UUID;
  v_advisor_assignment_id UUID;
  v_module public.product_module_id;
  v_entitlement_count INTEGER := 0;
BEGIN
  IF NOT (grimsky_internal.is_trusted_backend() OR grimsky_internal.is_platform_admin()) THEN
    RAISE EXCEPTION 'Forbidden: transactional client onboarding requires authorized Grimsky platform administrator privileges.'
      USING ERRCODE = '42501';
  END IF;

  IF p_modules IS NULL OR pg_catalog.cardinality(p_modules) = 0 THEN
    RAISE EXCEPTION 'At least one Grimsky module entitlement must be specified during onboarding.'
      USING ERRCODE = '22023';
  END IF;

  -- Verify owner profile exists, is linked to auth.users, and is active
  IF NOT EXISTS (
    SELECT 1
    FROM public.user_profiles up
    JOIN auth.users au ON au.id = up.auth_user_id
    WHERE up.id = p_owner_user_profile_id
      AND up.account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Invalid p_owner_user_profile_id: initial owner must be an existing active authenticated user.'
      USING ERRCODE = '23514';
  END IF;

  -- Verify optional advisor profile before creating any records
  IF p_advisor_user_profile_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.user_profiles up
    JOIN auth.users au ON au.id = up.auth_user_id
    WHERE up.id = p_advisor_user_profile_id
      AND up.is_grimsky_advisor = TRUE
      AND up.account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Invalid p_advisor_user_profile_id: advisor must have verified is_grimsky_advisor eligibility and ACTIVE account status.'
      USING ERRCODE = '23514';
  END IF;

  SELECT id INTO v_owner_role_id
  FROM public.roles
  WHERE code = 'OWNER' AND is_system_role = TRUE AND tenant_id IS NULL;

  IF v_owner_role_id IS NULL THEN
    RAISE EXCEPTION 'System OWNER role not found in public.roles.' USING ERRCODE = 'P0002';
  END IF;

  v_actor_profile_id := grimsky_internal.current_user_profile_id();

  -- 1. Create Tenant (infrastructure_region accurately set to us-west-2; isolation_tier = SHARED_RLS)
  INSERT INTO public.tenants (
    tenant_key,
    display_name,
    infrastructure_region,
    requested_residency_region,
    isolation_tier,
    status
  )
  VALUES (
    p_tenant_key,
    p_tenant_display_name,
    'us-west-2',
    p_requested_residency_region,
    'SHARED_RLS',
    p_tenant_status
  )
  RETURNING id INTO v_tenant_id;

  -- 2. Create Client bound to Tenant
  INSERT INTO public.clients (
    tenant_id,
    client_code,
    legal_name,
    trading_name,
    industry,
    primary_jurisdiction,
    jurisdictions,
    status,
    billing_email
  )
  VALUES (
    v_tenant_id,
    p_client_code,
    p_client_legal_name,
    p_org_name,
    p_industry,
    p_primary_jurisdiction,
    ARRAY[p_primary_jurisdiction]::TEXT[],
    CASE WHEN p_tenant_status = 'ACTIVE' THEN 'ACTIVE'::public.client_status ELSE 'ONBOARDING'::public.client_status END,
    p_billing_email
  )
  RETURNING id INTO v_client_id;

  -- 3. Create Organization bound to Client + Tenant
  INSERT INTO public.organizations (
    tenant_id,
    client_id,
    slug,
    name,
    legal_name,
    industry,
    jurisdictions,
    plan,
    billing_cycle,
    billing_status,
    billing_email,
    is_active
  )
  VALUES (
    v_tenant_id,
    v_client_id,
    p_org_slug,
    p_org_name,
    p_client_legal_name,
    p_industry,
    ARRAY[p_primary_jurisdiction]::TEXT[],
    p_plan,
    p_billing_cycle,
    CASE WHEN p_tenant_status = 'TRIAL' THEN 'TRIAL' ELSE 'ACTIVE' END,
    p_billing_email,
    TRUE
  )
  RETURNING id INTO v_org_id;

  -- 4. Create Initial Authorized OWNER Membership
  INSERT INTO public.organization_memberships (
    tenant_id,
    organization_id,
    user_profile_id,
    role_id,
    role,
    perspective,
    status,
    invited_by_user_id,
    joined_at
  )
  VALUES (
    v_tenant_id,
    v_org_id,
    p_owner_user_profile_id,
    v_owner_role_id,
    'OWNER',
    'CLIENT',
    'ACTIVE',
    v_actor_profile_id,
    pg_catalog.now()
  )
  RETURNING id INTO v_membership_id;

  -- 5. Provision Initial Module Entitlements
  FOREACH v_module IN ARRAY (SELECT ARRAY(SELECT DISTINCT unnest(p_modules))) LOOP
    INSERT INTO public.module_entitlements (
      tenant_id,
      organization_id,
      module_id,
      is_enabled,
      status,
      granted_by_user_id
    )
    VALUES (
      v_tenant_id,
      v_org_id,
      v_module,
      TRUE,
      CASE WHEN p_tenant_status = 'TRIAL' THEN 'TRIAL'::public.entitlement_status ELSE 'ACTIVE'::public.entitlement_status END,
      v_actor_profile_id
    );
    v_entitlement_count := v_entitlement_count + 1;
  END LOOP;

  -- 6. Optional Approved Professional Advisor Assignment
  IF p_advisor_user_profile_id IS NOT NULL THEN
    INSERT INTO public.advisor_assignments (
      tenant_id,
      client_id,
      organization_id,
      advisor_user_id,
      assignment_role,
      is_primary,
      status,
      assigned_by_user_id
    )
    VALUES (
      v_tenant_id,
      v_client_id,
      v_org_id,
      p_advisor_user_profile_id,
      'LEAD_ADVISOR',
      TRUE,
      'ACTIVE',
      v_actor_profile_id
    )
    RETURNING id INTO v_advisor_assignment_id;
  END IF;

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'client_id', v_client_id,
    'organization_id', v_org_id,
    'owner_membership_id', v_membership_id,
    'advisor_assignment_id', v_advisor_assignment_id,
    'entitlement_count', v_entitlement_count,
    'onboarded_at', pg_catalog.now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_organization_ownership(UUID, UUID, public.membership_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_organization_commercial(UUID, public.subscription_tier, public.billing_cycle, VARCHAR, VARCHAR, INTEGER, INTEGER, INTEGER, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_client_commercial(UUID, public.client_status, VARCHAR) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_onboard_client(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, UUID, public.product_module_id[], public.subscription_tier, public.billing_cycle, public.tenant_status, VARCHAR, VARCHAR, VARCHAR, UUID, VARCHAR) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.transfer_organization_ownership(UUID, UUID, public.membership_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_organization_commercial(UUID, public.subscription_tier, public.billing_cycle, VARCHAR, VARCHAR, INTEGER, INTEGER, INTEGER, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_client_commercial(UUID, public.client_status, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_onboard_client(VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, UUID, public.product_module_id[], public.subscription_tier, public.billing_cycle, public.tenant_status, VARCHAR, VARCHAR, VARCHAR, UUID, VARCHAR) TO authenticated;

-- -----------------------------------------------------------------------------
-- 19. ENABLE ROW-LEVEL SECURITY & STRICT COLUMN-LEVEL TABLE GRANTS
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  tbl TEXT;
  m001_tables TEXT[] := ARRAY[
    'grimsky_schema_migrations',
    'tenants',
    'clients',
    'organizations',
    'user_profiles',
    'organizational_units',
    'roles',
    'permissions',
    'role_permissions',
    'organization_memberships',
    'advisor_assignments',
    'client_engagements',
    'module_entitlements'
  ];
BEGIN
  FOREACH tbl IN ARRAY m001_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, PUBLIC;', tbl);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated;', tbl);
  END LOOP;
END $$;

-- Column-restricted UPDATE grants on profile/commercial tables (commercial and
-- security columns are excluded from authenticated direct table writes)
GRANT UPDATE (
  legal_name, trading_name, industry, primary_jurisdiction, jurisdictions, billing_email
) ON public.clients TO authenticated;

GRANT UPDATE (
  name, legal_name, custom_domain, logo_url, primary_color, secondary_color,
  industry, company_size, jurisdictions, billing_email
) ON public.organizations TO authenticated;

GRANT UPDATE (
  full_name, job_title, avatar_url, default_perspective, last_active_at
) ON public.user_profiles TO authenticated;

-- Standard operational table DML grants (gated strictly by RLS policies + triggers)
GRANT INSERT, UPDATE, DELETE ON
  public.organizational_units,
  public.organization_memberships,
  public.client_engagements
TO authenticated;

-- Platform-admin-controlled tables (RLS enforces is_platform_admin() on writes)
GRANT INSERT, UPDATE, DELETE ON
  public.tenants,
  public.advisor_assignments,
  public.module_entitlements,
  public.roles,
  public.permissions,
  public.role_permissions
TO authenticated;

GRANT INSERT, DELETE ON public.clients TO authenticated;
GRANT INSERT, DELETE ON public.organizations TO authenticated;
GRANT DELETE ON public.user_profiles TO authenticated;

-- -----------------------------------------------------------------------------
-- 20. RESTRICTIVE, UNIFIED PERMISSION-DRIVEN RLS POLICIES (ALL 13 TABLES)
-- -----------------------------------------------------------------------------

-- 20.1 grimsky_schema_migrations (Platform Admins only)
DROP POLICY IF EXISTS "migrations_platform_admin_select" ON public.grimsky_schema_migrations;
CREATE POLICY "migrations_platform_admin_select"
  ON public.grimsky_schema_migrations FOR SELECT TO authenticated
  USING (grimsky_internal.is_platform_admin());

-- 20.2 tenants
DROP POLICY IF EXISTS "tenants_authorized_select" ON public.tenants;
CREATE POLICY "tenants_authorized_select"
  ON public.tenants FOR SELECT TO authenticated
  USING (
    id IN (SELECT grimsky_internal.authorized_tenant_ids())
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "tenants_platform_admin_write" ON public.tenants;
CREATE POLICY "tenants_platform_admin_write"
  ON public.tenants FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

-- 20.3 clients (unified permission-driven SELECT and non-commercial profile UPDATE)
DROP POLICY IF EXISTS "clients_authorized_select" ON public.clients;
CREATE POLICY "clients_authorized_select"
  ON public.clients FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.organizations o
      WHERE o.client_id = clients.id
        AND o.tenant_id = clients.tenant_id
        AND grimsky_internal.has_org_permission(o.id, 'client.read', FALSE)
    )
  );

DROP POLICY IF EXISTS "clients_authorized_profile_update" ON public.clients;
CREATE POLICY "clients_authorized_profile_update"
  ON public.clients FOR UPDATE TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.organizations o
      WHERE o.client_id = clients.id
        AND o.tenant_id = clients.tenant_id
        AND grimsky_internal.has_org_permission(o.id, 'client.update_profile', TRUE)
    )
  )
  WITH CHECK (
    grimsky_internal.is_platform_admin()
    OR EXISTS (
      SELECT 1
      FROM public.organizations o
      WHERE o.client_id = clients.id
        AND o.tenant_id = clients.tenant_id
        AND grimsky_internal.has_org_permission(o.id, 'client.update_profile', TRUE)
    )
  );

DROP POLICY IF EXISTS "clients_platform_admin_insert" ON public.clients;
CREATE POLICY "clients_platform_admin_insert"
  ON public.clients FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.is_platform_admin());

DROP POLICY IF EXISTS "clients_platform_admin_delete" ON public.clients;
CREATE POLICY "clients_platform_admin_delete"
  ON public.clients FOR DELETE TO authenticated
  USING (grimsky_internal.is_platform_admin());

-- 20.4 organizations (unified permission-driven SELECT and non-commercial profile UPDATE)
DROP POLICY IF EXISTS "organizations_authorized_select" ON public.organizations;
CREATE POLICY "organizations_authorized_select"
  ON public.organizations FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(id, 'organization.read', FALSE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "organizations_authorized_profile_update" ON public.organizations;
CREATE POLICY "organizations_authorized_profile_update"
  ON public.organizations FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(id, 'organization.update', TRUE)
    OR grimsky_internal.is_platform_admin()
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(id, 'organization.update', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "organizations_platform_admin_insert" ON public.organizations;
CREATE POLICY "organizations_platform_admin_insert"
  ON public.organizations FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.is_platform_admin());

DROP POLICY IF EXISTS "organizations_platform_admin_delete" ON public.organizations;
CREATE POLICY "organizations_platform_admin_delete"
  ON public.organizations FOR DELETE TO authenticated
  USING (grimsky_internal.is_platform_admin());

-- 20.5 user_profiles (initialized strictly by auth.users trigger; self-updates limited to safe columns)
DROP POLICY IF EXISTS "user_profiles_scoped_select" ON public.user_profiles;
CREATE POLICY "user_profiles_scoped_select"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR grimsky_internal.shares_authorized_organization(id)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "user_profiles_self_or_admin_update" ON public.user_profiles;
CREATE POLICY "user_profiles_self_or_admin_update"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (
    (auth_user_id = auth.uid() AND account_status = 'ACTIVE')
    OR grimsky_internal.is_platform_admin()
  )
  WITH CHECK (
    (auth_user_id = auth.uid() AND account_status = 'ACTIVE')
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "user_profiles_platform_admin_delete" ON public.user_profiles;
CREATE POLICY "user_profiles_platform_admin_delete"
  ON public.user_profiles FOR DELETE TO authenticated
  USING (grimsky_internal.is_platform_admin());

-- 20.6 organizational_units (unified permission checks)
DROP POLICY IF EXISTS "org_units_authorized_select" ON public.organizational_units;
CREATE POLICY "org_units_authorized_select"
  ON public.organizational_units FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'org_unit.read', FALSE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_units_authorized_insert" ON public.organizational_units;
CREATE POLICY "org_units_authorized_insert"
  ON public.organizational_units FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'org_unit.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_units_authorized_update" ON public.organizational_units;
CREATE POLICY "org_units_authorized_update"
  ON public.organizational_units FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'org_unit.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'org_unit.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_units_authorized_delete" ON public.organizational_units;
CREATE POLICY "org_units_authorized_delete"
  ON public.organizational_units FOR DELETE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'org_unit.delete', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

-- 20.7 roles, permissions, role_permissions (read-scoped; writes restricted to platform_admin)
DROP POLICY IF EXISTS "roles_scoped_select" ON public.roles;
CREATE POLICY "roles_scoped_select"
  ON public.roles FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR (
      grimsky_internal.current_user_profile_id() IS NOT NULL
      AND (
        (is_system_role = TRUE AND tenant_id IS NULL)
        OR tenant_id IN (SELECT grimsky_internal.authorized_tenant_ids())
      )
    )
  );

DROP POLICY IF EXISTS "roles_platform_admin_write" ON public.roles;
CREATE POLICY "roles_platform_admin_write"
  ON public.roles FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

DROP POLICY IF EXISTS "permissions_authenticated_profile_select" ON public.permissions;
CREATE POLICY "permissions_authenticated_profile_select"
  ON public.permissions FOR SELECT TO authenticated
  USING (
    grimsky_internal.current_user_profile_id() IS NOT NULL
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "permissions_platform_admin_write" ON public.permissions;
CREATE POLICY "permissions_platform_admin_write"
  ON public.permissions FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

DROP POLICY IF EXISTS "role_permissions_scoped_select" ON public.role_permissions;
CREATE POLICY "role_permissions_scoped_select"
  ON public.role_permissions FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR (
      grimsky_internal.current_user_profile_id() IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.roles r
        WHERE r.id = role_permissions.role_id
          AND (
            (r.is_system_role = TRUE AND r.tenant_id IS NULL)
            OR r.tenant_id IN (SELECT grimsky_internal.authorized_tenant_ids())
          )
      )
    )
  );

DROP POLICY IF EXISTS "role_permissions_platform_admin_write" ON public.role_permissions;
CREATE POLICY "role_permissions_platform_admin_write"
  ON public.role_permissions FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

-- 20.8 organization_memberships (permission-driven + self-view; OWNER protections in trigger)
DROP POLICY IF EXISTS "org_memberships_authorized_select" ON public.organization_memberships;
CREATE POLICY "org_memberships_authorized_select"
  ON public.organization_memberships FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'membership.read', FALSE)
    OR user_profile_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_memberships_authorized_insert" ON public.organization_memberships;
CREATE POLICY "org_memberships_authorized_insert"
  ON public.organization_memberships FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'membership.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_memberships_authorized_update" ON public.organization_memberships;
CREATE POLICY "org_memberships_authorized_update"
  ON public.organization_memberships FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'membership.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'membership.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "org_memberships_authorized_delete" ON public.organization_memberships;
CREATE POLICY "org_memberships_authorized_delete"
  ON public.organization_memberships FOR DELETE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'membership.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

-- 20.9 advisor_assignments (read-scoped; writes STRICTLY platform_admin only)
DROP POLICY IF EXISTS "advisor_assignments_scoped_select" ON public.advisor_assignments;
CREATE POLICY "advisor_assignments_scoped_select"
  ON public.advisor_assignments FOR SELECT TO authenticated
  USING (
    (
      advisor_user_id = grimsky_internal.current_user_profile_id()
      AND grimsky_internal.is_org_operational(organization_id)
    )
    OR grimsky_internal.has_org_permission(organization_id, 'advisor.read', FALSE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "advisor_assignments_platform_admin_write" ON public.advisor_assignments;
CREATE POLICY "advisor_assignments_platform_admin_write"
  ON public.advisor_assignments FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

-- 20.10 client_engagements (permission-driven + strictly scoped external auditor SELECT)
DROP POLICY IF EXISTS "client_engagements_authorized_select" ON public.client_engagements;
CREATE POLICY "client_engagements_authorized_select"
  ON public.client_engagements FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'engagement.read', FALSE)
    OR grimsky_internal.has_scoped_auditor_engagement_access(organization_id, id)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "client_engagements_authorized_insert" ON public.client_engagements;
CREATE POLICY "client_engagements_authorized_insert"
  ON public.client_engagements FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'engagement.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "client_engagements_authorized_update" ON public.client_engagements;
CREATE POLICY "client_engagements_authorized_update"
  ON public.client_engagements FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'engagement.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'engagement.manage', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "client_engagements_authorized_delete" ON public.client_engagements;
CREATE POLICY "client_engagements_authorized_delete"
  ON public.client_engagements FOR DELETE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'engagement.delete', TRUE)
    OR grimsky_internal.is_platform_admin()
  );

-- 20.11 module_entitlements (read via entitlement.read; writes STRICTLY platform_admin)
DROP POLICY IF EXISTS "module_entitlements_authorized_select" ON public.module_entitlements;
CREATE POLICY "module_entitlements_authorized_select"
  ON public.module_entitlements FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'entitlement.read', FALSE)
    OR grimsky_internal.is_platform_admin()
  );

DROP POLICY IF EXISTS "module_entitlements_platform_admin_write" ON public.module_entitlements;
CREATE POLICY "module_entitlements_platform_admin_write"
  ON public.module_entitlements FOR ALL TO authenticated
  USING (grimsky_internal.is_platform_admin())
  WITH CHECK (grimsky_internal.is_platform_admin());

-- -----------------------------------------------------------------------------
-- 21. RECORD MIGRATION 001 IN APPEND-ONLY LEDGER (NEVER OVERWRITES EXISTING ROW)
-- -----------------------------------------------------------------------------

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '001',
  '20261209024800_001_organizational_identity.sql',
  'Hardened organizational identity & tenant foundation: 13 core tables, private grimsky_internal authorization schema, unified permission-driven RLS, commercial lockdown, last-owner protection, advisor eligibility enforcement, lifecycle gating, engagement-scoped auditor restrictions, and transactional client onboarding.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
