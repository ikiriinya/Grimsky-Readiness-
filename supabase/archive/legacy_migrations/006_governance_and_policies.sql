-- =============================================================================
-- Grimsky Readiness — Migration 006: Governance, Policies & Workforce Training
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Supports Grimsky Govern module: Policy lifecycle, employee acknowledgments,
-- policy-to-control linkages, governance committees, and compliance training.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.policy_status AS ENUM (
    'DRAFT',
    'IN_REVIEW',
    'APPROVED',
    'PUBLISHED',
    'NEEDS_REVISION',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. policies (Institutional Governance Policy Repository)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.policies (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  policy_code            VARCHAR(64) NOT NULL,
  title                  VARCHAR(255) NOT NULL,
  category               VARCHAR(120) NOT NULL DEFAULT 'Information Security',
  version                VARCHAR(32) NOT NULL DEFAULT '1.0',
  status                 public.policy_status NOT NULL DEFAULT 'DRAFT',
  owner_id               UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approver_id            UUID REFERENCES public.users(id) ON DELETE SET NULL,
  content_markdown       TEXT,
  document_storage_path  TEXT,
  effective_date         DATE,
  next_review_date       DATE,
  approved_at            TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, policy_code, version)
);

CREATE INDEX IF NOT EXISTS idx_policies_org ON public.policies (organization_id);
CREATE INDEX IF NOT EXISTS idx_policies_status ON public.policies (organization_id, status);

ALTER TABLE public.policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.policies FROM anon;

DROP TRIGGER IF EXISTS trg_policies_updated_at ON public.policies;
CREATE TRIGGER trg_policies_updated_at
  BEFORE UPDATE ON public.policies
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. policy_acknowledgments (Workforce Attestations)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.policy_acknowledgments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  policy_id         UUID NOT NULL REFERENCES public.policies(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  policy_version    VARCHAR(32) NOT NULL,
  acknowledged_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attestation_hash  VARCHAR(128),
  UNIQUE (policy_id, user_id, policy_version)
);

CREATE INDEX IF NOT EXISTS idx_policy_acks_org ON public.policy_acknowledgments (organization_id);
CREATE INDEX IF NOT EXISTS idx_policy_acks_user ON public.policy_acknowledgments (user_id);

ALTER TABLE public.policy_acknowledgments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.policy_acknowledgments FROM anon;

-- -----------------------------------------------------------------------------
-- 3. policy_control_links (Governance Policy <-> Control Traceability)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.policy_control_links (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id           UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  policy_id                 UUID NOT NULL REFERENCES public.policies(id) ON DELETE CASCADE,
  organization_control_id   UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (policy_id, organization_control_id)
);

CREATE INDEX IF NOT EXISTS idx_pcl_org ON public.policy_control_links (organization_id);

ALTER TABLE public.policy_control_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.policy_control_links FROM anon;

-- -----------------------------------------------------------------------------
-- 4. governance_committees (Executive & Board Oversight Bodies)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.governance_committees (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name                   VARCHAR(200) NOT NULL,
  mandate                TEXT NOT NULL,
  chair_user_id          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  cadence                VARCHAR(64) NOT NULL DEFAULT 'QUARTERLY',
  last_convened_at       TIMESTAMPTZ,
  next_session_at        TIMESTAMPTZ,
  charter_approved       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gov_committees_org ON public.governance_committees (organization_id);

ALTER TABLE public.governance_committees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.governance_committees FROM anon;

DROP TRIGGER IF EXISTS trg_gov_committees_updated_at ON public.governance_committees;
CREATE TRIGGER trg_gov_committees_updated_at
  BEFORE UPDATE ON public.governance_committees
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. training_requirements (Mandatory Compliance Awareness Campaigns)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.training_requirements (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title                VARCHAR(255) NOT NULL,
  description          TEXT,
  target_audience      VARCHAR(120) NOT NULL DEFAULT 'ALL_STAFF',
  recurrence_months    SMALLINT NOT NULL DEFAULT 12,
  due_date             DATE,
  is_mandatory         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_training_reqs_org ON public.training_requirements (organization_id);

ALTER TABLE public.training_requirements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.training_requirements FROM anon;

DROP TRIGGER IF EXISTS trg_training_reqs_updated_at ON public.training_requirements;
CREATE TRIGGER trg_training_reqs_updated_at
  BEFORE UPDATE ON public.training_requirements
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. training_completions (Individual Workforce Completion Records)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.training_completions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  training_requirement_id  UUID NOT NULL REFERENCES public.training_requirements(id) ON DELETE CASCADE,
  user_id                  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status                   VARCHAR(40) NOT NULL DEFAULT 'ASSIGNED',
  score_percent            NUMERIC(5,2),
  completed_at             TIMESTAMPTZ,
  expires_at               TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (training_requirement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_training_completions_org ON public.training_completions (organization_id);

ALTER TABLE public.training_completions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.training_completions FROM anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('006', '006_governance_and_policies.sql', 'Governance policies, acknowledgments, control links, committees, and workforce training', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
