-- =============================================================================
-- Grimsky Readiness — Migration 008: Grimsky Readiness Assessment Methodology
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Persists the Central Readiness Intelligence Engine (GRAM):
-- 6 core dimensions, methodology versions & governance changelog, assessments,
-- weighted indicators, advisor score adjustments, mandatory readiness gates,
-- point-in-time readiness snapshots, institutional governance maturity, and
-- structured assessment observations.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.gram_dimension_id AS ENUM (
    'CONTROL_IMPLEMENTATION',
    'EVIDENCE_ASSURANCE',
    'OPERATIONAL_EFFECTIVENESS',
    'RISK_MANAGEMENT',
    'INSTITUTIONAL_MATURITY',
    'REGULATORY_COVERAGE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.readiness_classification AS ENUM (
    'AUDIT_READY',
    'SUBSTANTIALLY_PREPARED',
    'CONDITIONALLY_PREPARED',
    'EARLY_PREPARATION',
    'NOT_READY'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.gate_status AS ENUM (
    'PASSED',
    'FAILED',
    'WAIVED_WITH_COMPENSATING_CONTROL',
    'PENDING_REVIEW'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. methodology_versions (GRAM Versioned Scoring Specifications)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.methodology_versions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_code             VARCHAR(40) NOT NULL UNIQUE,
  title                    VARCHAR(255) NOT NULL,
  dimension_weights        JSONB NOT NULL,
  classification_bands     JSONB NOT NULL,
  gate_rules               JSONB NOT NULL,
  is_active                BOOLEAN NOT NULL DEFAULT FALSE,
  published_at             TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.methodology_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.methodology_versions FROM anon;

-- -----------------------------------------------------------------------------
-- 2. methodology_changelog (Formal Methodology Governance Audit Trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.methodology_changelog (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  methodology_version_id   UUID NOT NULL REFERENCES public.methodology_versions(id) ON DELETE CASCADE,
  change_summary           TEXT NOT NULL,
  rationale                TEXT,
  approved_by_name         VARCHAR(200) NOT NULL,
  effective_date           DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.methodology_changelog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.methodology_changelog FROM anon;

-- -----------------------------------------------------------------------------
-- 3. gram_assessments (Organization Multidimensional Readiness Assessments)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gram_assessments (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id              UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  methodology_version_id       UUID REFERENCES public.methodology_versions(id) ON DELETE SET NULL,
  framework_id                 UUID REFERENCES public.compliance_frameworks(id) ON DELETE SET NULL,
  title                        VARCHAR(255) NOT NULL,
  status                       VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
  weighted_readiness_index     NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  dimension_scores             JSONB NOT NULL DEFAULT '{}'::jsonb,
  completeness_percent         NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  assurance_confidence_score   NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  classification               public.readiness_classification NOT NULL DEFAULT 'NOT_READY',
  blocking_gates_count         INTEGER NOT NULL DEFAULT 0,
  lead_advisor_id              UUID REFERENCES public.users(id) ON DELETE SET NULL,
  advisor_validated_at         TIMESTAMPTZ,
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gram_assessments_org ON public.gram_assessments (organization_id);

ALTER TABLE public.gram_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gram_assessments FROM anon;

DROP TRIGGER IF EXISTS trg_gram_assessments_updated_at ON public.gram_assessments;
CREATE TRIGGER trg_gram_assessments_updated_at
  BEFORE UPDATE ON public.gram_assessments
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. gram_indicators (Granular Measurable Assessment Indicators per Dimension)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gram_indicators (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id            UUID NOT NULL REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  dimension                public.gram_dimension_id NOT NULL,
  indicator_code           VARCHAR(80) NOT NULL,
  title                    VARCHAR(255) NOT NULL,
  rubric_level             SMALLINT NOT NULL DEFAULT 0 CHECK (rubric_level BETWEEN 0 AND 4),
  raw_score                NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  weight                   NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  criticality              VARCHAR(32) NOT NULL DEFAULT 'STANDARD',
  evidence_verified        BOOLEAN NOT NULL DEFAULT FALSE,
  organization_control_id  UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  assessed_by_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  assessed_at              TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (assessment_id, indicator_code)
);

CREATE INDEX IF NOT EXISTS idx_gram_indicators_org ON public.gram_indicators (organization_id);
CREATE INDEX IF NOT EXISTS idx_gram_indicators_assessment ON public.gram_indicators (assessment_id, dimension);

ALTER TABLE public.gram_indicators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gram_indicators FROM anon;

DROP TRIGGER IF EXISTS trg_gram_indicators_updated_at ON public.gram_indicators;
CREATE TRIGGER trg_gram_indicators_updated_at
  BEFORE UPDATE ON public.gram_indicators
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. gram_score_adjustments (Transparent Advisor Overrides & Rationales)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gram_score_adjustments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id      UUID NOT NULL REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  indicator_id       UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL,
  dimension          public.gram_dimension_id NOT NULL,
  previous_score     NUMERIC(5,2) NOT NULL,
  adjusted_score     NUMERIC(5,2) NOT NULL,
  justification      TEXT NOT NULL,
  advisor_user_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gram_adjustments_org ON public.gram_score_adjustments (organization_id);

ALTER TABLE public.gram_score_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gram_score_adjustments FROM anon;

-- -----------------------------------------------------------------------------
-- 6. gram_readiness_gates (Mandatory Non-Compensatory Eligibility Gates)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gram_readiness_gates (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id      UUID NOT NULL REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  gate_code          VARCHAR(80) NOT NULL,
  title              VARCHAR(255) NOT NULL,
  description        TEXT,
  status             public.gate_status NOT NULL DEFAULT 'PENDING_REVIEW',
  blocking_reason    TEXT,
  verified_by_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (assessment_id, gate_code)
);

CREATE INDEX IF NOT EXISTS idx_gram_gates_org ON public.gram_readiness_gates (organization_id);

ALTER TABLE public.gram_readiness_gates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gram_readiness_gates FROM anon;

DROP TRIGGER IF EXISTS trg_gram_gates_updated_at ON public.gram_readiness_gates;
CREATE TRIGGER trg_gram_gates_updated_at
  BEFORE UPDATE ON public.gram_readiness_gates
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. gram_assessment_snapshots (Immutable Time-Series Readiness History)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gram_assessment_snapshots (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id              UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id                UUID NOT NULL REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  snapshot_label               VARCHAR(160) NOT NULL,
  weighted_readiness_index     NUMERIC(5,2) NOT NULL,
  dimension_scores             JSONB NOT NULL,
  classification               public.readiness_classification NOT NULL,
  gates_passed                 INTEGER NOT NULL DEFAULT 0,
  gates_total                  INTEGER NOT NULL DEFAULT 0,
  captured_by_id               UUID REFERENCES public.users(id) ON DELETE SET NULL,
  captured_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gram_snapshots_org ON public.gram_assessment_snapshots (organization_id, captured_at DESC);

ALTER TABLE public.gram_assessment_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gram_assessment_snapshots FROM anon;

-- -----------------------------------------------------------------------------
-- 8. governance_domain_assessments (Institutional Maturity Sub-Domain Scores)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.governance_domain_assessments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id       UUID REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  domain_name         VARCHAR(160) NOT NULL,
  maturity_level      SMALLINT NOT NULL DEFAULT 1 CHECK (maturity_level BETWEEN 0 AND 5),
  score_percent       NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  strengths           TEXT,
  improvement_areas   TEXT,
  assessed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gov_domain_assessments_org ON public.governance_domain_assessments (organization_id);

ALTER TABLE public.governance_domain_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.governance_domain_assessments FROM anon;

-- -----------------------------------------------------------------------------
-- 9. assessment_observations (Interviews, Walkthroughs & Verification Notes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assessment_observations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assessment_id       UUID NOT NULL REFERENCES public.gram_assessments(id) ON DELETE CASCADE,
  indicator_id        UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL,
  observation_type    VARCHAR(64) NOT NULL DEFAULT 'WALKTHROUGH',
  severity            VARCHAR(32) NOT NULL DEFAULT 'INFORMATIONAL',
  summary             TEXT NOT NULL,
  recommendation      TEXT,
  author_user_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  observed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_obs_org ON public.assessment_observations (organization_id);

ALTER TABLE public.assessment_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assessment_observations FROM anon;

-- Additive, non-destructive cross-links from Assurance tables to GRAM indicators
ALTER TABLE public.evidence_lockers
  ADD COLUMN IF NOT EXISTS indicator_id UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL;

ALTER TABLE public.evidence_requests
  ADD COLUMN IF NOT EXISTS indicator_id UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL;

ALTER TABLE public.control_testing_records
  ADD COLUMN IF NOT EXISTS indicator_id UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('008', '008_readiness_engine.sql', 'GRAM 6-dimension assessments, indicators, gates, snapshots, methodology governance, and observations', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
