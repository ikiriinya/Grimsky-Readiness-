-- ==============================================================================
-- GRIMSKY READINESS — Migration 002: Global Knowledge Registry & Master Data
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 4th (AFTER 001, 001b, and 001c).
-- Supersedes archived legacy drafts 003_regulatory_intelligence.sql &
-- 004_controls_and_mappings.sql (moved to supabase/archive/legacy_migrations/).
-- Do NOT execute remotely without administrator review.
--
-- Scope (15 Global Master Tables — Strictly Separate from Client Tenant Data):
--   1.  public.global_jurisdictions
--   2.  public.global_regulatory_authorities
--   3.  public.global_industries
--   4.  public.global_risk_classifications
--   5.  public.global_document_classifications
--   6.  public.global_frameworks
--   7.  public.global_framework_versions
--   8.  public.global_obligations
--   9.  public.global_obligation_versions
--   10. public.global_common_controls
--   11. public.global_obligation_control_mappings
--   12. public.global_methodology_versions
--   13. public.global_assessment_indicators
--   14. public.global_templates
--   15. public.enterprise_config_versions (Append-Only Ledger)
-- ==============================================================================

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.knowledge_version_state AS ENUM (
    'DRAFT',
    'IN_REVIEW',
    'ACTIVE',
    'AMENDED_SUPERSEDED',
    'RETIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Global Jurisdictions
CREATE TABLE IF NOT EXISTS public.global_jurisdictions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code             VARCHAR(48) NOT NULL UNIQUE,
  name             VARCHAR(160) NOT NULL,
  region_group     VARCHAR(80) NOT NULL,
  iso_country_code VARCHAR(8),
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Global Regulatory Authorities
CREATE TABLE IF NOT EXISTS public.global_regulatory_authorities (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(48) NOT NULL UNIQUE,
  name            VARCHAR(200) NOT NULL,
  jurisdiction_id UUID REFERENCES public.global_jurisdictions(id) ON DELETE RESTRICT,
  official_url    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Global Industries
CREATE TABLE IF NOT EXISTS public.global_industries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(48) NOT NULL UNIQUE,
  name            VARCHAR(160) NOT NULL,
  sector_group    VARCHAR(120) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Global Risk Classifications
CREATE TABLE IF NOT EXISTS public.global_risk_classifications (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                       VARCHAR(48) NOT NULL UNIQUE,
  name                       VARCHAR(160) NOT NULL,
  description                TEXT NOT NULL,
  impact_category            VARCHAR(48) NOT NULL,
  default_inherent_weight    SMALLINT NOT NULL CHECK (default_inherent_weight BETWEEN 1 AND 5),
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Global Document Confidentiality Classifications
CREATE TABLE IF NOT EXISTS public.global_document_classifications (
  id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                       VARCHAR(48) NOT NULL UNIQUE,
  label                      VARCHAR(160) NOT NULL,
  storage_isolation          VARCHAR(64) NOT NULL,
  export_redaction_required  BOOLEAN NOT NULL DEFAULT TRUE,
  minimum_retention_days     INTEGER NOT NULL DEFAULT 2555 CHECK (minimum_retention_days >= 30),
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Global Frameworks (Stable Identity)
CREATE TABLE IF NOT EXISTS public.global_frameworks (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   VARCHAR(48) NOT NULL UNIQUE,
  name                   VARCHAR(200) NOT NULL,
  authority_id           UUID REFERENCES public.global_regulatory_authorities(id) ON DELETE RESTRICT,
  jurisdiction_codes     TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  mandatory_by_default   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Global Framework Versions (Immutable Once Active/Superseded)
CREATE TABLE IF NOT EXISTS public.global_framework_versions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  framework_id           UUID NOT NULL REFERENCES public.global_frameworks(id) ON DELETE CASCADE,
  version_number         INTEGER NOT NULL CHECK (version_number >= 1),
  semantic_version       VARCHAR(64) NOT NULL,
  version_state          public.knowledge_version_state NOT NULL DEFAULT 'DRAFT',
  effective_from         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_until        TIMESTAMPTZ,
  change_summary         TEXT NOT NULL,
  authored_by_user_id    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  approved_by_user_id    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_framework_version UNIQUE (framework_id, semantic_version)
);

-- 8. Global Obligations
CREATE TABLE IF NOT EXISTS public.global_obligations (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  framework_id           UUID NOT NULL REFERENCES public.global_frameworks(id) ON DELETE CASCADE,
  clause_ref             VARCHAR(80) NOT NULL,
  title                  VARCHAR(240) NOT NULL,
  mandatory_statutory    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_obligations_fw_clause UNIQUE (framework_id, clause_ref)
);

-- 9. Global Obligation Versions
CREATE TABLE IF NOT EXISTS public.global_obligation_versions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_id          UUID NOT NULL REFERENCES public.global_obligations(id) ON DELETE CASCADE,
  framework_version_id   UUID NOT NULL REFERENCES public.global_framework_versions(id) ON DELETE CASCADE,
  semantic_version       VARCHAR(64) NOT NULL,
  version_state          public.knowledge_version_state NOT NULL DEFAULT 'DRAFT',
  requirement_summary    TEXT NOT NULL,
  change_summary         TEXT NOT NULL DEFAULT '',
  version_hash           VARCHAR(128) NOT NULL,
  effective_from         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_obligation_version UNIQUE (obligation_id, semantic_version)
);

-- 10. Global Common Controls (Deduplicated Authoritative Control Catalog)
CREATE TABLE IF NOT EXISTS public.global_common_controls (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   VARCHAR(64) NOT NULL UNIQUE,
  title                  VARCHAR(240) NOT NULL,
  domain                 VARCHAR(120) NOT NULL,
  objective              TEXT NOT NULL,
  default_criticality    VARCHAR(16) NOT NULL CHECK (default_criticality IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  evidence_requirements  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  testing_requirements   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  semantic_version       VARCHAR(48) NOT NULL DEFAULT '1.0.0',
  version_state          public.knowledge_version_state NOT NULL DEFAULT 'ACTIVE',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. M:N Obligation-to-Common-Control Mappings (Prevents Double Counting)
CREATE TABLE IF NOT EXISTS public.global_obligation_control_mappings (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_version_id  UUID NOT NULL REFERENCES public.global_obligation_versions(id) ON DELETE CASCADE,
  common_control_id      UUID NOT NULL REFERENCES public.global_common_controls(id) ON DELETE CASCADE,
  mapping_alignment      VARCHAR(16) NOT NULL CHECK (mapping_alignment IN ('FULL', 'PARTIAL')),
  mapping_notes          TEXT NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_obl_ctrl_map UNIQUE (obligation_version_id, common_control_id)
);

-- 12. Global GRAM Methodology Versions (6 Dimensions + Non-Compensatory Gates)
CREATE TABLE IF NOT EXISTS public.global_methodology_versions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   VARCHAR(48) NOT NULL,
  name                   VARCHAR(200) NOT NULL,
  semantic_version       VARCHAR(48) NOT NULL,
  version_state          public.knowledge_version_state NOT NULL DEFAULT 'DRAFT',
  dimension_weights_json JSONB NOT NULL,
  scoring_rubric_json    JSONB NOT NULL,
  readiness_gates_json   JSONB NOT NULL,
  effective_from         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  authored_by_user_id    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  approved_by_user_id    UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_methodology_version UNIQUE (code, semantic_version)
);

-- 13. Global Assessment Indicators (Linked to Methodology Version)
CREATE TABLE IF NOT EXISTS public.global_assessment_indicators (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  methodology_version_id UUID NOT NULL REFERENCES public.global_methodology_versions(id) ON DELETE CASCADE,
  dimension_id           VARCHAR(48) NOT NULL,
  indicator_code         VARCHAR(48) NOT NULL,
  title                  VARCHAR(240) NOT NULL,
  common_control_id      UUID REFERENCES public.global_common_controls(id) ON DELETE SET NULL,
  default_criticality    VARCHAR(16) NOT NULL CHECK (default_criticality IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_global_indicator_meth_code UNIQUE (methodology_version_id, indicator_code)
);

-- 14. Global Templates (Policies, Training & Reporting Templates)
CREATE TABLE IF NOT EXISTS public.global_templates (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_type          VARCHAR(48) NOT NULL CHECK (template_type IN ('POLICY_TEMPLATE', 'TRAINING_TEMPLATE', 'REPORTING_TEMPLATE')),
  code                   VARCHAR(64) NOT NULL UNIQUE,
  title                  VARCHAR(200) NOT NULL,
  category               VARCHAR(80) NOT NULL,
  semantic_version       VARCHAR(48) NOT NULL DEFAULT '1.0.0',
  body_template          TEXT NOT NULL,
  mapped_control_codes   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Versioned Enterprise Configuration Changes (Strictly Append-Only Ledger)
CREATE TABLE IF NOT EXISTS public.enterprise_config_versions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_domain          VARCHAR(80) NOT NULL,
  previous_version       VARCHAR(48) NOT NULL,
  new_version            VARCHAR(48) NOT NULL,
  change_summary         TEXT NOT NULL,
  changed_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  changed_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION grimsky_internal.block_enterprise_config_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'CONFIG_LEDGER_IMMUTABLE: enterprise_config_versions is strictly append-only.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_enterprise_config_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_enterprise_config_mutation ON public.enterprise_config_versions;
CREATE TRIGGER trg_block_enterprise_config_mutation
  BEFORE UPDATE OR DELETE ON public.enterprise_config_versions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_enterprise_config_mutation();

REVOKE UPDATE, DELETE ON public.enterprise_config_versions FROM authenticated, anon;

-- Updated-at triggers on mutable global tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'global_jurisdictions',
    'global_regulatory_authorities',
    'global_industries',
    'global_risk_classifications',
    'global_document_classifications',
    'global_frameworks',
    'global_framework_versions',
    'global_obligations',
    'global_obligation_versions',
    'global_common_controls',
    'global_methodology_versions',
    'global_assessment_indicators',
    'global_templates'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();',
      t, t
    );
  END LOOP;
END $$;

-- RLS: Global Master Data is READ-ONLY for authenticated users; operation-specific
-- WRITE policies strictly Level 1 Global Admin + MFA (append-only for enterprise_config_versions)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'global_jurisdictions',
    'global_regulatory_authorities',
    'global_industries',
    'global_risk_classifications',
    'global_document_classifications',
    'global_frameworks',
    'global_framework_versions',
    'global_obligations',
    'global_obligation_versions',
    'global_common_controls',
    'global_obligation_control_mappings',
    'global_methodology_versions',
    'global_assessment_indicators',
    'global_templates',
    'enterprise_config_versions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS %I_read_authenticated ON public.%I;', t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I_write_global_admin ON public.%I;', t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I_insert_global_admin ON public.%I;', t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I_update_global_admin ON public.%I;', t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I_delete_global_admin ON public.%I;', t, t);

    EXECUTE format(
      'CREATE POLICY %I_read_authenticated ON public.%I FOR SELECT TO authenticated USING (TRUE);',
      t, t
    );
    EXECUTE format(
      'CREATE POLICY %I_insert_global_admin ON public.%I FOR INSERT TO authenticated WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());',
      t, t
    );

    IF t <> 'enterprise_config_versions' THEN
      EXECUTE format(
        'CREATE POLICY %I_update_global_admin ON public.%I FOR UPDATE TO authenticated USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa()) WITH CHECK (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());',
        t, t
      );
      EXECUTE format(
        'CREATE POLICY %I_delete_global_admin ON public.%I FOR DELETE TO authenticated USING (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa());',
        t, t
      );
    END IF;
  END LOOP;
END $$;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '002',
  '20261209050000_002_global_knowledge_and_master_data.sql',
  '15 global master data & versioned regulatory knowledge tables with operation-specific Level 1 Admin + MFA RLS and append-only enterprise_config_versions ledger.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
