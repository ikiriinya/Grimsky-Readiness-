-- =============================================================================
-- Grimsky Readiness — Migration 003: Regulatory Intelligence & Framework Scopes
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Covers compliance framework library, organization framework scopes, and
-- statutory/regulatory obligations mapped to jurisdictions.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. compliance_frameworks (Global & Custom Regulatory Framework Catalog)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compliance_frameworks (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                VARCHAR(64) NOT NULL UNIQUE,
  name                VARCHAR(255) NOT NULL,
  version             VARCHAR(64) NOT NULL DEFAULT '1.0',
  jurisdiction        VARCHAR(120) NOT NULL DEFAULT 'Global',
  category            VARCHAR(120) NOT NULL DEFAULT 'Data Protection & Security',
  issuing_authority   VARCHAR(255),
  description         TEXT,
  is_global_library   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_compliance_frameworks_code ON public.compliance_frameworks (code);

ALTER TABLE public.compliance_frameworks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.compliance_frameworks FROM anon;

DROP TRIGGER IF EXISTS trg_compliance_frameworks_updated_at ON public.compliance_frameworks;
CREATE TRIGGER trg_compliance_frameworks_updated_at
  BEFORE UPDATE ON public.compliance_frameworks
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. organization_framework_scopes (Tenant-Active Frameworks & Audit Targets)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_framework_scopes (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  framework_id             UUID NOT NULL REFERENCES public.compliance_frameworks(id) ON DELETE CASCADE,
  target_audit_date        DATE,
  certification_status     VARCHAR(64) NOT NULL DEFAULT 'IN_PREPARATION',
  readiness_score          NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  is_primary               BOOLEAN NOT NULL DEFAULT FALSE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, framework_id)
);

CREATE INDEX IF NOT EXISTS idx_org_framework_scopes_org ON public.organization_framework_scopes (organization_id);

ALTER TABLE public.organization_framework_scopes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_framework_scopes FROM anon;

DROP TRIGGER IF EXISTS trg_org_framework_scopes_updated_at ON public.organization_framework_scopes;
CREATE TRIGGER trg_org_framework_scopes_updated_at
  BEFORE UPDATE ON public.organization_framework_scopes
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. regulatory_obligations (Statutory Clauses, Deadlines & Coverage)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.regulatory_obligations (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  framework_id             UUID REFERENCES public.compliance_frameworks(id) ON DELETE SET NULL,
  obligation_code          VARCHAR(80) NOT NULL,
  title                    VARCHAR(255) NOT NULL,
  description              TEXT,
  jurisdiction             VARCHAR(120) NOT NULL DEFAULT 'Kenya / EU',
  statutory_reference      VARCHAR(160),
  applicability_status     VARCHAR(40) NOT NULL DEFAULT 'APPLICABLE',
  coverage_status          VARCHAR(40) NOT NULL DEFAULT 'PARTIAL',
  is_mandatory_gate        BOOLEAN NOT NULL DEFAULT FALSE,
  owner_id                 UUID REFERENCES public.users(id) ON DELETE SET NULL,
  next_review_date         DATE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, obligation_code)
);

CREATE INDEX IF NOT EXISTS idx_reg_obligations_org ON public.regulatory_obligations (organization_id);
CREATE INDEX IF NOT EXISTS idx_reg_obligations_framework ON public.regulatory_obligations (framework_id);

ALTER TABLE public.regulatory_obligations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.regulatory_obligations FROM anon;

DROP TRIGGER IF EXISTS trg_reg_obligations_updated_at ON public.regulatory_obligations;
CREATE TRIGGER trg_reg_obligations_updated_at
  BEFORE UPDATE ON public.regulatory_obligations
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('003', '003_regulatory_intelligence.sql', 'Compliance frameworks, organization framework scopes, and regulatory obligations', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
