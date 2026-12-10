-- ==============================================================================
-- GRIMSKY READINESS — Migration 003: Multi-Scope Assessments, Controls &
-- Central Readiness Engine (GRAM) Persistence
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 5th (AFTER 001, 001b, 001c, 002).
-- Supersedes archived legacy drafts 004_controls_and_mappings.sql &
-- 008_readiness_engine.sql (moved to supabase/archive/legacy_migrations/).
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
--
-- Security & Relational Integrity Guarantees:
--   - Composite keys (id, organization_id, tenant_id) and composite FKs across
--     all tenant-owned child relationships prevent cross-tenant linkage.
--   - ON DELETE RESTRICT on composite nullable FK fk_org_controls_unit_same_org
--     (avoids PostgreSQL NOT NULL conflict with ON DELETE SET NULL).
--   - Operation-specific RLS using granular permissions (controls.read/create/
--     write/delete, assessments.read/create/write/validate/publish,
--     internal_audit.findings) — INTERNAL_AUDITOR CANNOT modify controls or
--     self-assessments; VIEWER is strictly read-only.
--   - Snapshot publication trigger derives approved_by_user_id from caller and
--     requires assessments.publish + MFA (AAL2).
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

  CONSTRAINT uq_org_controls_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_org_controls_org_code UNIQUE (organization_id, control_code),
  CONSTRAINT fk_org_controls_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_org_controls_unit_same_org
    FOREIGN KEY (organizational_unit_id, organization_id) REFERENCES public.organizational_units(id, organization_id) ON DELETE RESTRICT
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
  organization_control_id UUID NOT NULL,
  obligation_version_id   UUID NOT NULL REFERENCES public.global_obligation_versions(id) ON DELETE RESTRICT,
  applicability_status    VARCHAR(32) NOT NULL DEFAULT 'APPLICABLE' CHECK (applicability_status IN ('APPLICABLE', 'EXCLUDED_PENDING_APPROVAL', 'EXCLUDED_APPROVED')),
  exclusion_rationale     TEXT,
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_org_ctrl_obl_map UNIQUE (organization_control_id, obligation_version_id),
  CONSTRAINT fk_org_ctrl_obl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_org_ctrl_obl_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE CASCADE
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

  CONSTRAINT uq_assessments_id_org_tenant UNIQUE (id, organization_id, tenant_id),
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
  assessment_id           UUID NOT NULL,
  organization_control_id UUID NOT NULL,
  criticality_weight      SMALLINT NOT NULL CHECK (criticality_weight BETWEEN 1 AND 4),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_assessment_scope_control UNIQUE (assessment_id, organization_control_id),
  CONSTRAINT fk_asmt_scope_ctrl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_scope_ctrl_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_scope_ctrl_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE RESTRICT
);

-- 5. Assessment Indicator Evaluations (6 Dimensions, 0–4 Rubric)
CREATE TABLE IF NOT EXISTS public.assessment_indicator_evaluations (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  assessment_id           UUID NOT NULL,
  global_indicator_id     UUID NOT NULL REFERENCES public.global_assessment_indicators(id) ON DELETE RESTRICT,
  organization_control_id UUID,
  dimension_id            VARCHAR(48) NOT NULL,
  score_value             SMALLINT CHECK (score_value IS NULL OR score_value BETWEEN 0 AND 4),
  assessment_state        VARCHAR(32) NOT NULL DEFAULT 'NOT_ASSESSED',
  verification_authority  VARCHAR(32) NOT NULL DEFAULT 'NONE',
  evidence_classification VARCHAR(32) NOT NULL DEFAULT 'MISSING',
  testing_classification  VARCHAR(32) NOT NULL DEFAULT 'NOT_TESTED',
  reviewed_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_asmt_indicator_eval_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_asmt_indicator_eval UNIQUE (assessment_id, global_indicator_id),
  CONSTRAINT fk_asmt_ind_eval_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_ind_eval_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_ind_eval_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_asmt_ind_eval_updated_at ON public.assessment_indicator_evaluations;
CREATE TRIGGER trg_asmt_ind_eval_updated_at
  BEFORE UPDATE ON public.assessment_indicator_evaluations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 6. Assessment Observations (Separates Self-Assessment vs Advisor vs Internal Audit)
CREATE TABLE IF NOT EXISTS public.assessment_observations (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL,
  organization_id       UUID NOT NULL,
  assessment_id         UUID NOT NULL,
  indicator_eval_id     UUID,
  origin_classification VARCHAR(40) NOT NULL CHECK (
    origin_classification IN ('CLIENT_SELF_ASSESSMENT', 'GRIMSKY_ADVISOR_ASSESSMENT', 'INTERNAL_AUDIT_FINDING')
  ),
  observation_text      TEXT NOT NULL,
  authored_by_user_id   UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_asmt_obs_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_obs_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_obs_indicator_same_tenant
    FOREIGN KEY (indicator_eval_id, organization_id, tenant_id)
    REFERENCES public.assessment_indicator_evaluations(id, organization_id, tenant_id) ON DELETE RESTRICT
);

-- 7. Scope-Specific Mandatory Readiness Gates (Non-Compensatory)
CREATE TABLE IF NOT EXISTS public.assessment_readiness_gates (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  assessment_id            UUID NOT NULL,
  gate_code                VARCHAR(48) NOT NULL,
  title                    VARCHAR(200) NOT NULL,
  status                   VARCHAR(32) NOT NULL CHECK (status IN ('PASSED', 'FAILED', 'PENDING_VERIFICATION', 'NOT_APPLICABLE')),
  non_compensatory_cap_pct NUMERIC(5,2) NOT NULL DEFAULT 60.00,
  evaluated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_asmt_gate_code UNIQUE (assessment_id, gate_code),
  CONSTRAINT fk_asmt_gates_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_asmt_gates_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 8. Readiness Evaluations (Calculated GRAM Outputs)
CREATE TABLE IF NOT EXISTS public.readiness_evaluations (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              UUID NOT NULL,
  organization_id        UUID NOT NULL,
  assessment_id          UUID NOT NULL,
  methodology_version_id UUID NOT NULL REFERENCES public.global_methodology_versions(id) ON DELETE RESTRICT,
  readiness_index        NUMERIC(5,2) NOT NULL CHECK (readiness_index BETWEEN 0 AND 100),
  completeness_score     NUMERIC(5,2) NOT NULL CHECK (completeness_score BETWEEN 0 AND 100),
  assurance_score        NUMERIC(5,2) NOT NULL CHECK (assurance_score BETWEEN 0 AND 100),
  dimension_scores_json  JSONB NOT NULL,
  readiness_band         VARCHAR(64) NOT NULL,
  failed_gates_count     INTEGER NOT NULL DEFAULT 0,
  calculated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_readiness_eval_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_readiness_eval_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 9. Immutable Historical Assessment Snapshots (Cannot Be Modified or Deleted)
CREATE TABLE IF NOT EXISTS public.assessment_snapshots (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 UUID NOT NULL,
  organization_id           UUID NOT NULL,
  assessment_id             UUID NOT NULL,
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

  CONSTRAINT uq_asmt_snapshots_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT fk_asmt_snapshots_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_asmt_snapshots_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE RESTRICT
);

-- Integrity Trigger: Assessment Snapshot Publication (derives approver, enforces MFA & assessments.publish)
CREATE OR REPLACE FUNCTION grimsky_internal.guard_assessment_snapshot_publish()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  IF grimsky_internal.is_trusted_backend() THEN
    RETURN NEW;
  END IF;

  v_caller_id := grimsky_internal.current_user_profile_id();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Active user profile required to publish an assessment snapshot.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT grimsky_internal.current_session_has_mfa()
     OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'assessments.publish', TRUE) THEN
    RAISE EXCEPTION 'PUBLICATION_UNAUTHORIZED: Publishing an assessment snapshot requires assessments.publish permission and MFA (AAL2).'
      USING ERRCODE = '42501';
  END IF;

  NEW.approved_by_user_id := v_caller_id;
  NEW.locked_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_assessment_snapshot_publish() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_assessment_snapshot_publish ON public.assessment_snapshots;
CREATE TRIGGER trg_guard_assessment_snapshot_publish
  BEFORE INSERT ON public.assessment_snapshots
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_assessment_snapshot_publish();

-- Integrity Trigger: Snapshot Immutability
CREATE OR REPLACE FUNCTION grimsky_internal.block_assessment_snapshot_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'SNAPSHOT_IMMUTABLE: Approved historical assessment snapshots cannot be updated or deleted.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_assessment_snapshot_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_snapshot_mutation ON public.assessment_snapshots;
CREATE TRIGGER trg_block_snapshot_mutation
  BEFORE UPDATE OR DELETE ON public.assessment_snapshots
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_assessment_snapshot_mutation();

REVOKE UPDATE, DELETE ON public.assessment_snapshots FROM authenticated, anon;

-- Integrity Trigger: Bind authored_by_user_id & enforce origin classification role boundary on observations
CREATE OR REPLACE FUNCTION grimsky_internal.guard_assessment_observation_origin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  IF grimsky_internal.is_trusted_backend() THEN
    RETURN NEW;
  END IF;

  v_caller_id := grimsky_internal.current_user_profile_id();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Active user profile required to author assessment observations.'
      USING ERRCODE = '42501';
  END IF;

  NEW.authored_by_user_id := v_caller_id;

  IF NEW.origin_classification = 'INTERNAL_AUDIT_FINDING' THEN
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'internal_audit.findings', TRUE) THEN
      RAISE EXCEPTION 'ROLE_SEPARATION_VIOLATION: Only authorized Internal Auditors may record INTERNAL_AUDIT_FINDING observations.'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.origin_classification = 'GRIMSKY_ADVISOR_ASSESSMENT' THEN
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'assessments.validate', TRUE) THEN
      RAISE EXCEPTION 'ROLE_SEPARATION_VIOLATION: Only assigned Grimsky Advisors with assessments.validate may record GRIMSKY_ADVISOR_ASSESSMENT observations.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'assessments.write', TRUE) THEN
      RAISE EXCEPTION 'AUTHORIZATION_DENIED: assessments.write permission is required for client self-assessment observations.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_assessment_observation_origin() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_assessment_observation_origin ON public.assessment_observations;
CREATE TRIGGER trg_guard_assessment_observation_origin
  BEFORE INSERT ON public.assessment_observations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_assessment_observation_origin();

-- -----------------------------------------------------------------------------
-- GRANULAR OPERATION-SPECIFIC RLS ACROSS ALL 9 TABLES
-- (Eliminates broad FOR ALL and prevents INTERNAL_AUDITOR / VIEWER mutations)
-- -----------------------------------------------------------------------------
ALTER TABLE public.organization_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_controls FORCE ROW LEVEL SECURITY;
ALTER TABLE public.organization_control_obligation_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_control_obligation_mappings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_instances FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_scope_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_scope_controls FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_indicator_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_indicator_evaluations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_observations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_readiness_gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_readiness_gates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.readiness_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.readiness_evaluations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_snapshots FORCE ROW LEVEL SECURITY;

-- 1. organization_controls
DROP POLICY IF EXISTS organization_controls_select ON public.organization_controls;
CREATE POLICY organization_controls_select ON public.organization_controls FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.read', FALSE));

DROP POLICY IF EXISTS organization_controls_insert ON public.organization_controls;
CREATE POLICY organization_controls_insert ON public.organization_controls FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'controls.create', TRUE));

DROP POLICY IF EXISTS organization_controls_update ON public.organization_controls;
CREATE POLICY organization_controls_update ON public.organization_controls FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.write', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'controls.write', TRUE));

DROP POLICY IF EXISTS organization_controls_delete ON public.organization_controls;
CREATE POLICY organization_controls_delete ON public.organization_controls FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.delete', TRUE));

-- 2. organization_control_obligation_mappings
DROP POLICY IF EXISTS org_ctrl_obl_select ON public.organization_control_obligation_mappings;
CREATE POLICY org_ctrl_obl_select ON public.organization_control_obligation_mappings FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.read', FALSE));

DROP POLICY IF EXISTS org_ctrl_obl_insert ON public.organization_control_obligation_mappings;
CREATE POLICY org_ctrl_obl_insert ON public.organization_control_obligation_mappings FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'controls.create', TRUE));

DROP POLICY IF EXISTS org_ctrl_obl_update ON public.organization_control_obligation_mappings;
CREATE POLICY org_ctrl_obl_update ON public.organization_control_obligation_mappings FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.write', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'controls.write', TRUE));

DROP POLICY IF EXISTS org_ctrl_obl_delete ON public.organization_control_obligation_mappings;
CREATE POLICY org_ctrl_obl_delete ON public.organization_control_obligation_mappings FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.delete', TRUE));

-- 3. assessment_instances
DROP POLICY IF EXISTS assessment_instances_select ON public.assessment_instances;
CREATE POLICY assessment_instances_select ON public.assessment_instances FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS assessment_instances_insert ON public.assessment_instances;
CREATE POLICY assessment_instances_insert ON public.assessment_instances FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.create', TRUE)
    AND created_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS assessment_instances_update ON public.assessment_instances;
CREATE POLICY assessment_instances_update ON public.assessment_instances FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
  );

REVOKE DELETE ON public.assessment_instances FROM authenticated, anon;

-- 4. assessment_scope_controls
DROP POLICY IF EXISTS assessment_scope_controls_select ON public.assessment_scope_controls;
CREATE POLICY assessment_scope_controls_select ON public.assessment_scope_controls FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS assessment_scope_controls_insert ON public.assessment_scope_controls;
CREATE POLICY assessment_scope_controls_insert ON public.assessment_scope_controls FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'assessments.create', TRUE));

DROP POLICY IF EXISTS assessment_scope_controls_update ON public.assessment_scope_controls;
CREATE POLICY assessment_scope_controls_update ON public.assessment_scope_controls FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE));

DROP POLICY IF EXISTS assessment_scope_controls_delete ON public.assessment_scope_controls;
CREATE POLICY assessment_scope_controls_delete ON public.assessment_scope_controls FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.create', TRUE));

-- 5. assessment_indicator_evaluations
DROP POLICY IF EXISTS asmt_ind_eval_select ON public.assessment_indicator_evaluations;
CREATE POLICY asmt_ind_eval_select ON public.assessment_indicator_evaluations FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS asmt_ind_eval_insert ON public.assessment_indicator_evaluations;
CREATE POLICY asmt_ind_eval_insert ON public.assessment_indicator_evaluations FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
  );

DROP POLICY IF EXISTS asmt_ind_eval_update ON public.assessment_indicator_evaluations;
CREATE POLICY asmt_ind_eval_update ON public.assessment_indicator_evaluations FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
  );

-- 6. assessment_observations (role-segregated via trigger + RLS)
DROP POLICY IF EXISTS asmt_obs_select ON public.assessment_observations;
CREATE POLICY asmt_obs_select ON public.assessment_observations FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS asmt_obs_insert ON public.assessment_observations;
CREATE POLICY asmt_obs_insert ON public.assessment_observations FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'internal_audit.findings', TRUE)
  );

REVOKE UPDATE, DELETE ON public.assessment_observations FROM authenticated, anon;

-- 7. assessment_readiness_gates
DROP POLICY IF EXISTS asmt_gates_select ON public.assessment_readiness_gates;
CREATE POLICY asmt_gates_select ON public.assessment_readiness_gates FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS asmt_gates_insert ON public.assessment_readiness_gates;
CREATE POLICY asmt_gates_insert ON public.assessment_readiness_gates FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
  );

DROP POLICY IF EXISTS asmt_gates_update ON public.assessment_readiness_gates;
CREATE POLICY asmt_gates_update ON public.assessment_readiness_gates FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
  );

-- 8. readiness_evaluations
DROP POLICY IF EXISTS readiness_eval_select ON public.readiness_evaluations;
CREATE POLICY readiness_eval_select ON public.readiness_evaluations FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS readiness_eval_insert ON public.readiness_evaluations;
CREATE POLICY readiness_eval_insert ON public.readiness_evaluations FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
  );

REVOKE UPDATE, DELETE ON public.readiness_evaluations FROM authenticated, anon;

-- 9. assessment_snapshots (Read via assessments.read; Insert strictly via assessments.publish + MFA)
DROP POLICY IF EXISTS asmt_snapshots_select ON public.assessment_snapshots;
CREATE POLICY asmt_snapshots_select ON public.assessment_snapshots FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'assessments.read', FALSE));

DROP POLICY IF EXISTS asmt_snapshots_insert_approver ON public.assessment_snapshots;
CREATE POLICY asmt_snapshots_insert_approver ON public.assessment_snapshots FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
    AND grimsky_internal.current_session_has_mfa()
  );

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '003',
  '20261209060000_003_assessments_controls_and_readiness_engine.sql',
  '9 tenant-isolated tables for multi-scope GRAM assessments, deduplicated controls, composite cross-tenant FKs, operation-specific RBAC RLS, role-segregated observations, and immutable MFA-gated snapshots.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
