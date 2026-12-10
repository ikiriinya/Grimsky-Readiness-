-- =============================================================================
-- Grimsky Readiness — Migration 005: Risk & Third-Party Vendor Management
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Supports Grimsky Risk module: Enterprise Risk Register (inherent/residual
-- scoring, treatment plans, appetite breaches), risk-control links, third-party
-- vendor inventory, and vendor-control links.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.risk_tier AS ENUM (
    'CRITICAL',
    'HIGH',
    'MEDIUM',
    'LOW'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.risk_status AS ENUM (
    'IDENTIFIED',
    'ASSESSING',
    'MITIGATING',
    'ACCEPTED',
    'TRANSFERRED',
    'CLOSED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.risk_treatment AS ENUM (
    'MITIGATE',
    'TRANSFER',
    'AVOID',
    'ACCEPT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. risks (Enterprise Risk Register — Grimsky Risk)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.risks (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id         UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  risk_code               VARCHAR(64) NOT NULL,
  title                   VARCHAR(255) NOT NULL,
  description             TEXT NOT NULL,
  category                VARCHAR(120) NOT NULL DEFAULT 'Cyber & Information Security',
  owner_id                UUID REFERENCES public.users(id) ON DELETE SET NULL,
  inherent_likelihood     SMALLINT NOT NULL CHECK (inherent_likelihood BETWEEN 1 AND 5),
  inherent_impact         SMALLINT NOT NULL CHECK (inherent_impact BETWEEN 1 AND 5),
  inherent_score          SMALLINT GENERATED ALWAYS AS (inherent_likelihood * inherent_impact) STORED,
  residual_likelihood     SMALLINT NOT NULL CHECK (residual_likelihood BETWEEN 1 AND 5),
  residual_impact         SMALLINT NOT NULL CHECK (residual_impact BETWEEN 1 AND 5),
  residual_score          SMALLINT GENERATED ALWAYS AS (residual_likelihood * residual_impact) STORED,
  tier                    public.risk_tier NOT NULL DEFAULT 'MEDIUM',
  status                  public.risk_status NOT NULL DEFAULT 'IDENTIFIED',
  treatment_strategy      public.risk_treatment NOT NULL DEFAULT 'MITIGATE',
  treatment_plan          TEXT,
  exceeds_appetite        BOOLEAN NOT NULL DEFAULT FALSE,
  due_date                DATE,
  last_reviewed_at        TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, risk_code)
);

CREATE INDEX IF NOT EXISTS idx_risks_org ON public.risks (organization_id);
CREATE INDEX IF NOT EXISTS idx_risks_org_tier ON public.risks (organization_id, tier, status);

ALTER TABLE public.risks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.risks FROM anon;

DROP TRIGGER IF EXISTS trg_risks_updated_at ON public.risks;
CREATE TRIGGER trg_risks_updated_at
  BEFORE UPDATE ON public.risks
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. risk_control_links (Many-to-Many Mitigating Controls)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.risk_control_links (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id           UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  risk_id                   UUID NOT NULL REFERENCES public.risks(id) ON DELETE CASCADE,
  organization_control_id   UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  mitigation_weight         NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (risk_id, organization_control_id)
);

CREATE INDEX IF NOT EXISTS idx_rcl_org ON public.risk_control_links (organization_id);

ALTER TABLE public.risk_control_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.risk_control_links FROM anon;

-- -----------------------------------------------------------------------------
-- 3. vendors (Third-Party & Sub-Processor Risk Register)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendors (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id            UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name                       VARCHAR(255) NOT NULL,
  service_category           VARCHAR(120) NOT NULL DEFAULT 'Cloud Infrastructure',
  website_url                TEXT,
  owner_id                   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  criticality_tier           public.risk_tier NOT NULL DEFAULT 'MEDIUM',
  data_classification        VARCHAR(80) NOT NULL DEFAULT 'CONFIDENTIAL',
  assessment_status          VARCHAR(64) NOT NULL DEFAULT 'PENDING_REVIEW',
  inherent_risk_score        SMALLINT CHECK (inherent_risk_score BETWEEN 1 AND 25),
  residual_risk_score        SMALLINT CHECK (residual_risk_score BETWEEN 1 AND 25),
  dpa_signed                 BOOLEAN NOT NULL DEFAULT FALSE,
  soc2_verified              BOOLEAN NOT NULL DEFAULT FALSE,
  contract_renewal_date      DATE,
  last_assessed_at           TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendors_org ON public.vendors (organization_id);
CREATE INDEX IF NOT EXISTS idx_vendors_org_tier ON public.vendors (organization_id, criticality_tier);

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendors FROM anon;

DROP TRIGGER IF EXISTS trg_vendors_updated_at ON public.vendors;
CREATE TRIGGER trg_vendors_updated_at
  BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. vendor_control_links (Vendor Assurance -> Internal Control Linkage)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_control_links (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id           UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vendor_id                 UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  organization_control_id   UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vendor_id, organization_control_id)
);

CREATE INDEX IF NOT EXISTS idx_vcl_org ON public.vendor_control_links (organization_id);

ALTER TABLE public.vendor_control_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_control_links FROM anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('005', '005_risk_and_vendor_management.sql', 'Enterprise risk register, risk-control links, third-party vendor registry, and vendor-control links', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
