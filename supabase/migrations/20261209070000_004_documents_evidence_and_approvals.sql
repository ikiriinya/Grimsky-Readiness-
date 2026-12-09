-- ==============================================================================
-- GRIMSKY READINESS — Migration 004: Shared Documents, Evidence Verification &
-- Common Approval Infrastructure (9-State + DB-Enforced Separation of Duties)
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 6th (AFTER 001, 001b, 001c, 002, 003).
-- Supersedes legacy draft 007_evidence_and_assurance.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (6 Tables):
--   1. public.shared_documents (Private Storage Metadata; defaults UPLOADED_UNVERIFIED)
--   2. public.document_versions (Immutable Version History)
--   3. public.control_evidence_links (M:N Control/Assessment <-> Evidence)
--   4. public.internal_control_tests (Client & Internal Auditor Testing)
--   5. public.approval_records (9 States + Optimistic Concurrency + SoD Trigger)
--   6. public.approval_decision_history (Append-Only Decision Audit Trail)
-- ==============================================================================

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.approval_lifecycle_state AS ENUM (
    'DRAFT',
    'SUBMITTED',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'RETURNED_FOR_CORRECTION',
    'EFFECTIVE',
    'SUPERSEDED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Shared Documents & Evidence Metadata (Private Non-Public Storage)
CREATE TABLE IF NOT EXISTS public.shared_documents (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  document_type            VARCHAR(48) NOT NULL CHECK (document_type IN ('EVIDENCE', 'POLICY', 'RISK_ARTIFACT', 'ASSESSMENT_ATTACHMENT', 'TRUST_DISCLOSURE_SOURCE')),
  title                    VARCHAR(240) NOT NULL,
  original_filename        VARCHAR(255) NOT NULL,
  mime_type                VARCHAR(120) NOT NULL,
  size_bytes               BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256_checksum          VARCHAR(128) NOT NULL,
  storage_bucket           VARCHAR(80) NOT NULL DEFAULT 'grimsky-compliance-evidence',
  storage_path             TEXT NOT NULL,
  confidentiality_class    VARCHAR(40) NOT NULL DEFAULT 'CONFIDENTIAL',
  verification_status      VARCHAR(32) NOT NULL DEFAULT 'UPLOADED_UNVERIFIED' CHECK (
    verification_status IN ('UPLOADED_UNVERIFIED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'ARCHIVED')
  ),
  current_version_number   INTEGER NOT NULL DEFAULT 1,
  uploaded_by_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  verified_by_user_id      UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  verified_at              TIMESTAMPTZ,
  expires_at               TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_shared_docs_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_shared_docs_private_bucket CHECK (storage_bucket = 'grimsky-compliance-evidence'),
  CONSTRAINT chk_shared_docs_independent_verifier
    CHECK (verified_by_user_id IS NULL OR verified_by_user_id <> uploaded_by_user_id)
);

CREATE INDEX IF NOT EXISTS idx_shared_docs_org_status ON public.shared_documents (organization_id, verification_status);

DROP TRIGGER IF EXISTS trg_shared_docs_updated_at ON public.shared_documents;
CREATE TRIGGER trg_shared_docs_updated_at
  BEFORE UPDATE ON public.shared_documents
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 2. Immutable Document Versions
CREATE TABLE IF NOT EXISTS public.document_versions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  document_id              UUID NOT NULL REFERENCES public.shared_documents(id) ON DELETE CASCADE,
  version_number           INTEGER NOT NULL CHECK (version_number >= 1),
  storage_path             TEXT NOT NULL,
  sha256_checksum          VARCHAR(128) NOT NULL,
  uploaded_by_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  change_note              TEXT NOT NULL DEFAULT '',
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_doc_version UNIQUE (document_id, version_number),
  CONSTRAINT fk_doc_versions_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 3. M:N Control / Assessment <-> Evidence Links
CREATE TABLE IF NOT EXISTS public.control_evidence_links (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  organization_control_id  UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  document_id              UUID NOT NULL REFERENCES public.shared_documents(id) ON DELETE CASCADE,
  assessment_id            UUID REFERENCES public.assessment_instances(id) ON DELETE SET NULL,
  linked_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_ctrl_evidence_link UNIQUE (organization_control_id, document_id),
  CONSTRAINT fk_ctrl_ev_links_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 4. Internal Control Tests (Distinct from External Auditor Independent Tests)
CREATE TABLE IF NOT EXISTS public.internal_control_tests (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  organization_control_id  UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  tester_classification    VARCHAR(32) NOT NULL CHECK (tester_classification IN ('INTERNAL_AUDITOR', 'GRIMSKY_ADVISOR', 'CLIENT_COMPLIANCE')),
  test_procedure           TEXT NOT NULL,
  sample_size              INTEGER NOT NULL CHECK (sample_size > 0),
  exceptions_observed      INTEGER NOT NULL DEFAULT 0 CHECK (exceptions_observed >= 0 AND exceptions_observed <= sample_size),
  outcome                  VARCHAR(32) NOT NULL CHECK (outcome IN ('EFFECTIVE', 'EXCEPTION_NOTED', 'INEFFECTIVE')),
  tested_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  tested_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_internal_tests_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 5. Common Approval Infrastructure (9 States + Optimistic Concurrency + SoD)
CREATE TABLE IF NOT EXISTS public.approval_records (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID,
  organization_id          UUID,
  entity_category          VARCHAR(48) NOT NULL,
  entity_id                UUID NOT NULL,
  entity_title             VARCHAR(240) NOT NULL,
  entity_version           INTEGER NOT NULL DEFAULT 1,
  record_version           INTEGER NOT NULL DEFAULT 1,
  status                   public.approval_lifecycle_state NOT NULL DEFAULT 'SUBMITTED',
  submitted_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  reviewer_user_id         UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  justification            TEXT,
  decided_at               TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_approvals_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_approvals_sod
    CHECK (
      status NOT IN ('APPROVED', 'EFFECTIVE')
      OR (reviewer_user_id IS NOT NULL AND reviewer_user_id <> submitted_by_user_id)
    )
);

CREATE OR REPLACE FUNCTION grimsky_internal.enforce_approval_sod_and_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('APPROVED', 'EFFECTIVE') AND NEW.reviewer_user_id = OLD.submitted_by_user_id THEN
    RAISE EXCEPTION 'SEPARATION_OF_DUTIES_VIOLATION: Submitter cannot self-approve record.';
  END IF;
  NEW.record_version := OLD.record_version + 1;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_approval_sod ON public.approval_records;
CREATE TRIGGER trg_enforce_approval_sod
  BEFORE UPDATE ON public.approval_records
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.enforce_approval_sod_and_version();

-- 6. Append-Only Approval Decision History
CREATE TABLE IF NOT EXISTS public.approval_decision_history (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_id              UUID NOT NULL REFERENCES public.approval_records(id) ON DELETE CASCADE,
  previous_status          public.approval_lifecycle_state NOT NULL,
  new_status               public.approval_lifecycle_state NOT NULL,
  actor_user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  criteria_evaluated       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  justification            TEXT NOT NULL,
  occurred_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE UPDATE, DELETE ON public.approval_decision_history FROM authenticated, anon;

-- Strict RLS (Global Admins do NOT get unrestricted access to confidential client documents)
ALTER TABLE public.shared_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_evidence_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_control_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_decision_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shared_documents_select_authorized ON public.shared_documents;
CREATE POLICY shared_documents_select_authorized
  ON public.shared_documents FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR EXISTS (
      SELECT 1
      FROM public.evidence_access_permissions eap
      WHERE eap.organization_id = shared_documents.organization_id
        AND eap.evidence_record_ref = shared_documents.id::text
        AND eap.revoked_at IS NULL
        AND grimsky_internal.has_active_external_audit_engagement(eap.engagement_id, TRUE)
    )
  );

DROP POLICY IF EXISTS shared_documents_write_org ON public.shared_documents;
CREATE POLICY shared_documents_write_org
  ON public.shared_documents FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'evidence.write')
    AND verification_status = 'UPLOADED_UNVERIFIED'
  );

DROP POLICY IF EXISTS shared_documents_verify_independent ON public.shared_documents;
CREATE POLICY shared_documents_verify_independent
  ON public.shared_documents FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'evidence.verify')
    OR grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
  )
  WITH CHECK (
    verified_by_user_id IS NULL
    OR verified_by_user_id <> uploaded_by_user_id
  );

DROP POLICY IF EXISTS doc_versions_select_org ON public.document_versions;
CREATE POLICY doc_versions_select_org ON public.document_versions FOR SELECT TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS ctrl_ev_links_org ON public.control_evidence_links;
CREATE POLICY ctrl_ev_links_org ON public.control_evidence_links FOR ALL TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  WITH CHECK (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS internal_tests_select_org ON public.internal_control_tests;
CREATE POLICY internal_tests_select_org ON public.internal_control_tests FOR SELECT TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS internal_tests_insert_authorized ON public.internal_control_tests;
CREATE POLICY internal_tests_insert_authorized ON public.internal_control_tests FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'internal_audit.test')
    OR grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
  );

DROP POLICY IF EXISTS approval_records_scoped ON public.approval_records;
CREATE POLICY approval_records_scoped ON public.approval_records FOR ALL TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  )
  WITH CHECK (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  );

DROP POLICY IF EXISTS approval_history_select ON public.approval_decision_history;
CREATE POLICY approval_history_select ON public.approval_decision_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.approval_records ar
      WHERE ar.id = approval_decision_history.approval_id
        AND (
          (ar.organization_id IS NULL AND grimsky_internal.is_platform_admin())
          OR (ar.organization_id IS NOT NULL AND grimsky_internal.is_client_or_assigned_advisor_for_org(ar.organization_id))
        )
    )
  );

INSERT INTO public.grimsky_schema_migrations (version, name, checksum_notes)
VALUES (
  '20261209070000',
  '004_documents_evidence_and_approvals',
  '6 tables for private shared documents, immutable document versions, internal testing, and 9-state SoD approval infrastructure.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
