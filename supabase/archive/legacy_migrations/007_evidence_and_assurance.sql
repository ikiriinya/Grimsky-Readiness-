-- =============================================================================
-- Grimsky Readiness — Migration 007: Evidence Vault, Testing & Assurance
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Supports Grimsky Assurance module: Evidence lockers, verification requests,
-- control testing records, cloud telemetry integrations, security alerts,
-- scoped auditor share tokens, and compiled audit packages.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.evidence_status AS ENUM (
    'PENDING_REVIEW',
    'VERIFIED',
    'REJECTED',
    'EXPIRED',
    'SUPERSEDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.evidence_reliability_tier AS ENUM (
    'SELF_ATTESTATION',
    'DOCUMENTED_ARTIFACT',
    'SYSTEM_GENERATED_LOG',
    'INDEPENDENT_VERIFICATION'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.test_result_status AS ENUM (
    'PASSED',
    'PASSED_WITH_EXCEPTIONS',
    'FAILED',
    'INCONCLUSIVE',
    'NOT_TESTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. evidence_lockers (Immutable Artifact Metadata -> Private Storage Bucket)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_lockers (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  organization_control_id  UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  title                    VARCHAR(255) NOT NULL,
  description              TEXT,
  file_name                VARCHAR(255) NOT NULL,
  storage_bucket           VARCHAR(120) NOT NULL DEFAULT 'grimsky-compliance-evidence',
  storage_path             TEXT NOT NULL,
  mime_type                VARCHAR(120) NOT NULL DEFAULT 'application/pdf',
  file_size_bytes          BIGINT NOT NULL DEFAULT 0,
  sha256_checksum          VARCHAR(64),
  reliability_tier         public.evidence_reliability_tier NOT NULL DEFAULT 'DOCUMENTED_ARTIFACT',
  status                   public.evidence_status NOT NULL DEFAULT 'PENDING_REVIEW',
  uploaded_by_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_by_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at              TIMESTAMPTZ,
  collected_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at               TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_lockers_org ON public.evidence_lockers (organization_id);
CREATE INDEX IF NOT EXISTS idx_evidence_lockers_control ON public.evidence_lockers (organization_control_id);
CREATE INDEX IF NOT EXISTS idx_evidence_lockers_status ON public.evidence_lockers (organization_id, status);

ALTER TABLE public.evidence_lockers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.evidence_lockers FROM anon;

DROP TRIGGER IF EXISTS trg_evidence_lockers_updated_at ON public.evidence_lockers;
CREATE TRIGGER trg_evidence_lockers_updated_at
  BEFORE UPDATE ON public.evidence_lockers
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. evidence_requests (PBC / Auditor & Advisor Evidence Collection Tasks)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evidence_requests (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  organization_control_id  UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  requested_by_id          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_to_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  title                    VARCHAR(255) NOT NULL,
  instructions             TEXT,
  priority                 VARCHAR(32) NOT NULL DEFAULT 'MEDIUM',
  status                   VARCHAR(40) NOT NULL DEFAULT 'OPEN',
  due_date                 DATE,
  fulfilled_evidence_id    UUID REFERENCES public.evidence_lockers(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_requests_org ON public.evidence_requests (organization_id);

ALTER TABLE public.evidence_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.evidence_requests FROM anon;

DROP TRIGGER IF EXISTS trg_evidence_requests_updated_at ON public.evidence_requests;
CREATE TRIGGER trg_evidence_requests_updated_at
  BEFORE UPDATE ON public.evidence_requests
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. control_testing_records (Operational Effectiveness Testing Results)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.control_testing_records (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  organization_control_id  UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  tester_user_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  test_type                VARCHAR(64) NOT NULL DEFAULT 'OPERATING_EFFECTIVENESS',
  sample_size              INTEGER NOT NULL DEFAULT 1,
  exceptions_found         INTEGER NOT NULL DEFAULT 0,
  result                   public.test_result_status NOT NULL DEFAULT 'NOT_TESTED',
  effectiveness_score      NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  methodology_notes        TEXT,
  findings_summary         TEXT,
  tested_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_test_due_at         TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_control_testing_org ON public.control_testing_records (organization_id);
CREATE INDEX IF NOT EXISTS idx_control_testing_ctrl ON public.control_testing_records (organization_control_id);

ALTER TABLE public.control_testing_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.control_testing_records FROM anon;

-- -----------------------------------------------------------------------------
-- 4. integration_connections (Cloud, Identity & DevSecOps Connectors)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.integration_connections (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider                 VARCHAR(80) NOT NULL,
  display_name             VARCHAR(160) NOT NULL,
  status                   VARCHAR(40) NOT NULL DEFAULT 'DISCONNECTED',
  config_metadata          JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at           TIMESTAMPTZ,
  created_by_id            UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integrations_org ON public.integration_connections (organization_id);

ALTER TABLE public.integration_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_connections FROM anon;

DROP TRIGGER IF EXISTS trg_integrations_updated_at ON public.integration_connections;
CREATE TRIGGER trg_integrations_updated_at
  BEFORE UPDATE ON public.integration_connections
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. automated_telemetry_checks (Continuous Control Monitoring Signals)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.automated_telemetry_checks (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  integration_id           UUID REFERENCES public.integration_connections(id) ON DELETE SET NULL,
  organization_control_id  UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  check_code               VARCHAR(100) NOT NULL,
  title                    VARCHAR(255) NOT NULL,
  status                   VARCHAR(40) NOT NULL DEFAULT 'PASSING',
  failing_resource_count   INTEGER NOT NULL DEFAULT 0,
  total_resource_count     INTEGER NOT NULL DEFAULT 0,
  telemetry_payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_evaluated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_checks_org ON public.automated_telemetry_checks (organization_id);

ALTER TABLE public.automated_telemetry_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.automated_telemetry_checks FROM anon;

-- -----------------------------------------------------------------------------
-- 6. security_alerts (Control Drift & Compliance Anomaly Alerts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.security_alerts (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  telemetry_check_id       UUID REFERENCES public.automated_telemetry_checks(id) ON DELETE SET NULL,
  severity                 VARCHAR(32) NOT NULL DEFAULT 'HIGH',
  title                    VARCHAR(255) NOT NULL,
  description              TEXT,
  status                   VARCHAR(40) NOT NULL DEFAULT 'OPEN',
  acknowledged_by_id       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at              TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_alerts_org ON public.security_alerts (organization_id, status);

ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_alerts FROM anon;

-- -----------------------------------------------------------------------------
-- 7. audit_share_tokens (Scoped, Time-Limited External Auditor Access Tokens)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_share_tokens (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  auditor_email      VARCHAR(320) NOT NULL,
  auditor_firm       VARCHAR(200),
  token_hash         VARCHAR(128) NOT NULL UNIQUE,
  scope_description  TEXT,
  created_by_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  expires_at         TIMESTAMPTZ NOT NULL,
  revoked_at         TIMESTAMPTZ,
  last_accessed_at   TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_tokens_org ON public.audit_share_tokens (organization_id);

ALTER TABLE public.audit_share_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_share_tokens FROM anon;

-- -----------------------------------------------------------------------------
-- 8. audit_packages (Compiled Assurance & Readiness Evidence Bundles)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_packages (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  framework_id             UUID REFERENCES public.compliance_frameworks(id) ON DELETE SET NULL,
  title                    VARCHAR(255) NOT NULL,
  status                   VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
  evidence_count           INTEGER NOT NULL DEFAULT 0,
  readiness_index_snapshot NUMERIC(5,2),
  storage_path             TEXT,
  compiled_by_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
  compiled_at              TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_packages_org ON public.audit_packages (organization_id);

ALTER TABLE public.audit_packages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_packages FROM anon;

DROP TRIGGER IF EXISTS trg_audit_packages_updated_at ON public.audit_packages;
CREATE TRIGGER trg_audit_packages_updated_at
  BEFORE UPDATE ON public.audit_packages
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('007', '007_evidence_and_assurance.sql', 'Evidence lockers, requests, control testing, cloud telemetry, alerts, audit share tokens, and packages', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
