-- =============================================================================
-- Grimsky Readiness — Migration 010: Grimsky Trust & Stakeholder Disclosures
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Supports Grimsky Trust module: Provenance-verified trust disclosures,
-- external certifications/attestations, and NDA-gated stakeholder info requests.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.trust_provenance_tier AS ENUM (
    'SELF_REPORTED',
    'ADVISOR_REVIEWED',
    'ASSURANCE_VERIFIED',
    'EXTERNALLY_CERTIFIED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. trust_disclosures (Published Security, Privacy & Readiness Statements)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trust_disclosures (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title                  VARCHAR(255) NOT NULL,
  category               VARCHAR(100) NOT NULL DEFAULT 'Security & Assurance',
  summary                TEXT NOT NULL,
  provenance_tier        public.trust_provenance_tier NOT NULL DEFAULT 'ADVISOR_REVIEWED',
  visibility             VARCHAR(40) NOT NULL DEFAULT 'NDA_REQUIRED',
  is_published           BOOLEAN NOT NULL DEFAULT FALSE,
  supporting_package_id  UUID REFERENCES public.audit_packages(id) ON DELETE SET NULL,
  published_by_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  published_at           TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trust_disclosures_org ON public.trust_disclosures (organization_id);

ALTER TABLE public.trust_disclosures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trust_disclosures FROM anon;

DROP TRIGGER IF EXISTS trg_trust_disclosures_updated_at ON public.trust_disclosures;
CREATE TRIGGER trg_trust_disclosures_updated_at
  BEFORE UPDATE ON public.trust_disclosures
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. external_certifications (ISO 27001, SOC 2, PCI-DSS, ODPC Registration)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.external_certifications (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  framework_id             UUID REFERENCES public.compliance_frameworks(id) ON DELETE SET NULL,
  certification_name       VARCHAR(255) NOT NULL,
  issuing_body             VARCHAR(255) NOT NULL,
  certificate_number       VARCHAR(120),
  status                   VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
  issued_date              DATE,
  expiry_date              DATE,
  certificate_storage_path TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_certs_org ON public.external_certifications (organization_id);

ALTER TABLE public.external_certifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.external_certifications FROM anon;

DROP TRIGGER IF EXISTS trg_external_certs_updated_at ON public.external_certifications;
CREATE TRIGGER trg_external_certs_updated_at
  BEFORE UPDATE ON public.external_certifications
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. stakeholder_info_requests (Customer / Regulator Trust Portal Requests)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stakeholder_info_requests (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  requester_name        VARCHAR(200) NOT NULL,
  requester_email       VARCHAR(320) NOT NULL,
  requester_company     VARCHAR(200) NOT NULL,
  requested_artifact    VARCHAR(255) NOT NULL,
  nda_accepted          BOOLEAN NOT NULL DEFAULT FALSE,
  status                VARCHAR(40) NOT NULL DEFAULT 'PENDING',
  reviewed_by_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  decision_notes        TEXT,
  expires_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stakeholder_reqs_org ON public.stakeholder_info_requests (organization_id, status);

ALTER TABLE public.stakeholder_info_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stakeholder_info_requests FROM anon;

DROP TRIGGER IF EXISTS trg_stakeholder_reqs_updated_at ON public.stakeholder_info_requests;
CREATE TRIGGER trg_stakeholder_reqs_updated_at
  BEFORE UPDATE ON public.stakeholder_info_requests
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('010', '010_trust_and_disclosures.sql', 'Grimsky Trust disclosures, external certifications, and stakeholder information requests', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
