-- ==============================================================================
-- GRIMSKY READINESS — Migration 003: Multi-Scope Assessments, Controls &
-- Central Readiness Engine (GRAM) Persistence
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 5th (AFTER 001, 001b, 001c, 002).
-- Supersedes legacy draft 004_controls_and_mappings.sql & 008_readiness_engine.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (9 Tenant-Isolated Tables):
--   1. public.organization_controls
--   2. public.organization_control_obligation_mappings
--   3. public.assessment_instances (Multi-Scope & Concurrent)
--   4. public.assessment_scope_controls
--   5. public.assessment_indicator_evaluations
--   6. public.assessment_observations
--   7. public.assessment_readiness_gates
--   8. public.readiness_evaluations
--   9. public.assessment_snapshots (Strictly Immutable via Trigger)
-- ==============================================================================

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.assessment_scope_kind AS ENUM (
    'ENTERPRISE_WIDE',
    'SUBSIDIARY',
    'DEPARTMENT',
    'FRAMEWORK_SPECIFIC',
    'JURISDICTION_SPECIFIC'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.assessment_lifecycle_status AS ENUM (
    'DRAFT_SCOPING',
    'ACTIVE',
    'SUBMITTED_FOR_VALIDATION',
    'ADVISOR_VALIDATED',
    'APPROVED_LOCKED',
    'SUPERSEDED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Organization Controls (Tenant Implementation of Global Common Controls)
CREATE TABLE IF NOT EXISTS public.organization_controls (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              UUID NOT NULL,
  organization_id        UUID NOT NULL,
  organizational_unit_id UUID,
  common_control_id      UUID REFERENCES public.global_common_controls(id) ON DELETE RESTRICT,
  control_code           VARCHAR(48) NOT NULL,
  title                  VARCHAR(240) NOT NULL,
  description            TEXT NOT NULL,
  criticality            VARCHAR(16) NOT NULL CHECK (criticality IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  lifecycle_status       VARCHAR(36) NOT NULL DEFAULT 'NOT_ASSESSED',
  owner_user_id          UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_org_controls_org_code UNIQUE (organization_id, control_code),
  CONSTRAINT fk_org_controls_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_org_controls_unit_same_org
    FOREIGN KEY (organizational_unit_id, organization_id) REFERENCES public.organizational_units(id, organization_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_org_controls_tenant_org ON public.organization_controls (tenant_id, organization_id);

DROP TRIGGER IF EXISTS trg_org_controls_updated_at ON public.organization_controls;
CREATE TRIGGER trg_org_controls_updated_at
  BEFORE UPDATE ON public.organization_controls
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 2. M:N Organization Control to Obligation Version Applicability Mapping
CREATE TABLE IF NOT EXISTS public.organization_control_obligation_mappings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  organization_control_id UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  obligation_version_id   UUID NOT NULL REFERENCES public.global_obligation_versions(id) ON DELETE RESTRICT,
  applicability_status    VARCHAR(32) NOT NULL DEFAULT 'APPLICABLE' CHECK (applicability_status IN ('APPLICABLE', 'EXCLUDED_PENDING_APPROVAL', 'EXCLUDED_APPROVED')),
  exclusion_rationale     TEXT,
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_org_ctrl_obl_map UNIQUE (organization_control_id, obligation_version_id),
  CONSTRAINT fk_org_ctrl_obl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 3. Multi-Scope Assessment Instances (Supports Concurrent & Scoped Assessments)
CREATE TABLE IF NOT EXISTS public.assessment_instances (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                     UUID NOT NULL,
  organization_id               UUID NOT NULL,
  title                         VARCHAR(240) NOT NULL,
  scope_kind                    public.assessment_scope_kind NOT NULL DEFAULT 'ENTERPRISE_WIDE',
  organizational_unit_ids       UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  jurisdiction_ids              UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  applicable_framework_versions JSONB NOT NULL DEFAULT '{}'::jsonb,
  methodology_version_id        UUID NOT NULL REFERENCES public.global_methodology_versions(id) ON DELETE RESTRICT,
  assessment_period_start       DATE NOT NULL,
  assessment_period_end         DATE NOT NULL,
  concurrent_group_key          VARCHAR(80),
  status                        public.assessment_lifecycle_status NOT NULL DEFAULT 'DRAFT_SCOPING',
  created_by_user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  approved_by_user_id           UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  approved_at                   TIMESTAMPTZ,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_assessments_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_assessments_period CHECK (assessment_period_end >= assessment_period_start)
);

CREATE INDEX IF NOT EXISTS idx_assessments_org_status ON public.assessment_instances (organization_id, status);

DROP TRIGGER IF EXISTS trg_assessments_updated_at ON public.assessment_instances;
CREATE TRIGGER trg_assessments_updated_at
  BEFORE UPDATE ON public.assessment_instances
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 4. Assessment Scope Controls (Deduplicates Shared Controls Per Scope)
CREATE TABLE IF NOT EXISTS public.assessment_scope_controls (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  assessment_id           UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE CASCADE,
  organization_control_id UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE RESTRICT,
  criticality_weight      SMALLINT NOT NULL CHECK (criticality_weight BETWEEN 1 AND 4),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_assessment_scope_control UNIQUE (assessment_id, organization_control_id),
  CONSTRAINT fk_asmt_scope_ctrl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 5. Assessment Indicator Evaluations (6 Dimensions, 0–4 Rubric)
CREATE TABLE IF NOT EXISTS public.assessment_indicator_evaluations (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  assessment_id           UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE CASCADE,
  global_indicator_id     UUID NOT NULL REFERENCES public.global_assessment_indicators(id) ON DELETE RESTRICT,
  organization_control_id UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  dimension_id            VARCHAR(48) NOT NULL,
  score_value             SMALLINT CHECK (score_value IS NULL OR score_value BETWEEN 0 AND 4),
  assessment_state        VARCHAR(32) NOT NULL DEFAULT 'NOT_ASSESSED',
  verification_authority  VARCHAR(32) NOT NULL DEFAULT 'NONE',
  evidence_classification VARCHAR(32) NOT NULL DEFAULT 'MISSING',
  testing_classification  VARCHAR(32) NOT NULL DEFAULT 'NOT_TESTED',
  reviewed_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_asmt_indicator_eval UNIQUE (assessment_id, global_indicator_id),
  CONSTRAINT fk_asmt_ind_eval_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 6. Assessment Observations (Separates Self-Assessment vs Advisor vs Internal Audit)
CREATE TABLE IF NOT EXISTS public.assessment_observations (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL,
  organization_id       UUID NOT NULL,
  assessment_id         UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE CASCADE,
  indicator_eval_id     UUID REFERENCES public.assessment_indicator_evaluations(id) ON DELETE SET NULL,
  origin_classification VARCHAR(40) NOT NULL CHECK (
    origin_classification IN ('CLIENT_SELF_ASSESSMENT', 'GRIMSKY_ADVISOR_ASSESSMENT', 'INTERNAL_AUDIT_FINDING')
  ),
  observation_text      TEXT NOT NULL,
  authored_by_user_id   UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_asmt_obs_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 7. Scope-Specific Mandatory Readiness Gates (Non-Compensatory)
CREATE TABLE IF NOT EXISTS public.assessment_readiness_gates (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                   UUID NOT NULL,
  organization_id             UUID NOT NULL,
  assessment_id               UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE CASCADE,
  gate_code                   VARCHAR(48) NOT NULL,
  title                       VARCHAR(200) NOT NULL,
  status                      VARCHAR(32) NOT NULL CHECK (status IN ('PASSED', 'FAILED', 'PENDING_VERIFICATION', 'NOT_APPLICABLE')),
  non_compensatory_cap_pct    NUMERIC(5,2) NOT NULL DEFAULT 60.00,
  evaluated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_asmt_gate_code UNIQUE (assessment_id, gate_code),
  CONSTRAINT fk_asmt_gates_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 8. Readiness Evaluations (Calculated GRAM Outputs)
CREATE TABLE IF NOT EXISTS public.readiness_evaluations (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 UUID NOT NULL,
  organization_id           UUID NOT NULL,
  assessment_id             UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE CASCADE,
  methodology_version_id    UUID NOT NULL REFERENCES public.global_methodology_versions(id) ON DELETE RESTRICT,
  readiness_index           NUMERIC(5,2) NOT NULL CHECK (readiness_index BETWEEN 0 AND 100),
  completeness_score        NUMERIC(5,2) NOT NULL CHECK (completeness_score BETWEEN 0 AND 100),
  assurance_score           NUMERIC(5,2) NOT NULL CHECK (assurance_score BETWEEN 0 AND 100),
  dimension_scores_json     JSONB NOT NULL,
  readiness_band            VARCHAR(64) NOT NULL,
  failed_gates_count        INTEGER NOT NULL DEFAULT 0,
  calculated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_readiness_eval_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 9. Immutable Historical Assessment Snapshots (Cannot Be Modified or Deleted)
CREATE TABLE IF NOT EXISTS public.assessment_snapshots (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 UUID NOT NULL,
  organization_id           UUID NOT NULL,
  assessment_id             UUID NOT NULL REFERENCES public.assessment_instances(id) ON DELETE RESTRICT,
  methodology_version_label VARCHAR(80) NOT NULL,
  framework_versions_json   JSONB NOT NULL,
  obligation_hashes         TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  evidence_version_refs     TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  scope_summary             TEXT NOT NULL,
  readiness_score           NUMERIC(5,2) NOT NULL,
  readiness_band            VARCHAR(64) NOT NULL,
  passed_gates_count        INTEGER NOT NULL,
  failed_gates_count        INTEGER NOT NULL,
  immutable_hash            VARCHAR(128) NOT NULL UNIQUE,
  approved_by_user_id       UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  locked_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_asmt_snapshots_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE RESTRICT
);

CREATE OR REPLACE FUNCTION grimsky_internal.block_assessment_snapshot_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'SNAPSHOT_IMMUTABLE: Approved historical assessment snapshots cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_block_snapshot_mutation ON public.assessment_snapshots;
CREATE TRIGGER trg_block_snapshot_mutation
  BEFORE UPDATE OR DELETE ON public.assessment_snapshots
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_assessment_snapshot_mutation();

REVOKE UPDATE, DELETE ON public.assessment_snapshots FROM authenticated, anon;

-- Tenant-Scoped RLS across all 9 tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organization_controls',
    'organization_control_obligation_mappings',
    'assessment_instances',
    'assessment_scope_controls',
    'assessment_indicator_evaluations',
    'assessment_observations',
    'assessment_readiness_gates',
    'readiness_evaluations',
    'assessment_snapshots'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS %I_select_tenant_member ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY %I_select_tenant_member ON public.%I FOR SELECT TO authenticated USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id) OR grimsky_internal.has_org_permission(organization_id, ''organization.read''));',
      t, t
    );
    IF t <> 'assessment_snapshots' THEN
      EXECUTE format('DROP POLICY IF EXISTS %I_write_authorized ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY %I_write_authorized ON public.%I FOR ALL TO authenticated USING (grimsky_internal.has_org_permission(organization_id, ''controls.write'') OR grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)) WITH CHECK (grimsky_internal.has_org_permission(organization_id, ''controls.write'') OR grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));',
        t, t
      );
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS %I_insert_approver ON public.%I;', t, t);
      EXECUTE format(
        'CREATE POLICY %I_insert_approver ON public.%I FOR INSERT TO authenticated WITH CHECK (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id) AND grimsky_internal.current_session_has_mfa());',
        t, t
      );
    END IF;
  END LOOP;
END $$;

INSERT INTO public.grimsky_schema_migrations (version, name, checksum_notes)
VALUES (
  '20261209060000',
  '003_assessments_controls_and_readiness_engine',
  '9 tenant-isolated tables for multi-scope GRAM assessments, deduplicated controls, readiness gates, evaluations, and immutable historical snapshots.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
