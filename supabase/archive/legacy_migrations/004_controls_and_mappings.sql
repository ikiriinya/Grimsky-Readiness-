-- =============================================================================
-- Grimsky Readiness — Migration 004: Controls & Cross-Framework Mappings
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Covers canonical control library, framework-to-control crosswalks,
-- tenant control implementations, and obligation-to-control mappings.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.control_status AS ENUM (
    'NOT_STARTED',
    'IN_PROGRESS',
    'IMPLEMENTED',
    'VERIFIED',
    'NEEDS_ATTENTION',
    'NOT_APPLICABLE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.health_status AS ENUM (
    'HEALTHY',
    'AT_RISK',
    'FAILING',
    'UNMONITORED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. controls (Canonical Unified Control Library)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.controls (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  control_code             VARCHAR(80) NOT NULL UNIQUE,
  domain                   VARCHAR(120) NOT NULL,
  title                    VARCHAR(255) NOT NULL,
  description              TEXT NOT NULL,
  control_type             VARCHAR(64) NOT NULL DEFAULT 'PREVENTIVE',
  automation_capable       BOOLEAN NOT NULL DEFAULT FALSE,
  default_criticality      VARCHAR(32) NOT NULL DEFAULT 'HIGH',
  is_global_library        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_controls_domain ON public.controls (domain);

ALTER TABLE public.controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.controls FROM anon;

DROP TRIGGER IF EXISTS trg_controls_updated_at ON public.controls;
CREATE TRIGGER trg_controls_updated_at
  BEFORE UPDATE ON public.controls
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. framework_control_mappings (Crosswalk: Framework Clause <-> Control)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.framework_control_mappings (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  framework_id        UUID NOT NULL REFERENCES public.compliance_frameworks(id) ON DELETE CASCADE,
  control_id          UUID NOT NULL REFERENCES public.controls(id) ON DELETE CASCADE,
  clause_reference    VARCHAR(120) NOT NULL,
  clause_title        VARCHAR(255),
  mapping_strength    VARCHAR(32) NOT NULL DEFAULT 'DIRECT',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (framework_id, control_id, clause_reference)
);

CREATE INDEX IF NOT EXISTS idx_fcm_framework ON public.framework_control_mappings (framework_id);
CREATE INDEX IF NOT EXISTS idx_fcm_control ON public.framework_control_mappings (control_id);

ALTER TABLE public.framework_control_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.framework_control_mappings FROM anon;

-- -----------------------------------------------------------------------------
-- 3. organization_controls (Tenant Control Implementation State)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_controls (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id            UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  control_id                 UUID NOT NULL REFERENCES public.controls(id) ON DELETE CASCADE,
  owner_id                   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status                     public.control_status NOT NULL DEFAULT 'NOT_STARTED',
  health                     public.health_status NOT NULL DEFAULT 'UNMONITORED',
  criticality_tier           VARCHAR(32) NOT NULL DEFAULT 'HIGH',
  implementation_score       NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  implementation_notes       TEXT,
  deployment_scope           VARCHAR(160),
  last_verified_at           TIMESTAMPTZ,
  next_review_due_at         TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, control_id)
);

CREATE INDEX IF NOT EXISTS idx_org_controls_org ON public.organization_controls (organization_id);
CREATE INDEX IF NOT EXISTS idx_org_controls_status ON public.organization_controls (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_org_controls_owner ON public.organization_controls (owner_id);

ALTER TABLE public.organization_controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_controls FROM anon;

DROP TRIGGER IF EXISTS trg_org_controls_updated_at ON public.organization_controls;
CREATE TRIGGER trg_org_controls_updated_at
  BEFORE UPDATE ON public.organization_controls
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. obligation_control_mappings (Tenant Regulatory Obligation <-> Control)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.obligation_control_mappings (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id           UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  obligation_id             UUID NOT NULL REFERENCES public.regulatory_obligations(id) ON DELETE CASCADE,
  organization_control_id   UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  coverage_contribution     VARCHAR(32) NOT NULL DEFAULT 'FULL',
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (obligation_id, organization_control_id)
);

CREATE INDEX IF NOT EXISTS idx_ocm_org ON public.obligation_control_mappings (organization_id);

ALTER TABLE public.obligation_control_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.obligation_control_mappings FROM anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('004', '004_controls_and_mappings.sql', 'Canonical controls, framework crosswalks, organization controls, and obligation mappings', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
