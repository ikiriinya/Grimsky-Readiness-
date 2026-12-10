-- ==============================================================================
-- GRIMSKY READINESS — Migration 004: Shared Documents, Evidence Verification &
-- Common Approval Infrastructure (9-State + DB-Enforced Separation of Duties)
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 6th (AFTER 001, 001b, 001c, 002, 003).
-- Supersedes archived legacy draft 007_evidence_and_assurance.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (6 Tables):
--   1. public.shared_documents (Private Storage Metadata; defaults UPLOADED_UNVERIFIED)
--   2. public.document_versions (Strictly Immutable Version History)
--   3. public.control_evidence_links (Composite Cross-Tenant M:N Links)
--   4. public.internal_control_tests (Role-Segregated Internal Testing)
--   5. public.approval_records (9 States + Optimistic Concurrency + Authoritative SoD)
--   6. public.approval_decision_history (Strictly Append-Only Decision Audit Trail)
--
-- Security & Integrity Guarantees:
--   - Authoritative actor binding: uploaded_by_user_id, verified_by_user_id,
--     submitted_by_user_id, reviewer_user_id, and tested_by_user_id are derived
--     from grimsky_internal.current_user_profile_id() — never trusted from client input.
--   - Evidence cannot be inserted as VERIFIED or verified by its uploader.
--   - Approval records enforce optimistic concurrency (NEW.record_version = OLD.record_version),
--     entity-specific approval permissions, independent reviewer SoD, and automatic
--     append-only decision logging.
--   - document_versions and approval_decision_history are strictly immutable via
--     BEFORE UPDATE OR DELETE triggers + REVOKE UPDATE, DELETE.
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

  CONSTRAINT uq_shared_docs_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT fk_shared_docs_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_shared_docs_private_bucket CHECK (storage_bucket = 'grimsky-compliance-evidence'),
  CONSTRAINT chk_shared_docs_independent_verifier
    CHECK (verified_by_user_id IS NULL OR verified_by_user_id <> uploaded_by_user_id),
  CONSTRAINT chk_shared_docs_verified_fields
    CHECK (
      verification_status <> 'VERIFIED'
      OR (verified_by_user_id IS NOT NULL AND verified_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_shared_docs_org_status ON public.shared_documents (organization_id, verification_status);

DROP TRIGGER IF EXISTS trg_shared_docs_updated_at ON public.shared_documents;
CREATE TRIGGER trg_shared_docs_updated_at
  BEFORE UPDATE ON public.shared_documents
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- Evidence Verification & Authoritative Actor Binding Trigger
CREATE OR REPLACE FUNCTION grimsky_internal.guard_shared_document_integrity()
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
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Active user profile required for document operations.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Authoritative binding: never trust client-supplied uploader or pre-verified status
    NEW.uploaded_by_user_id := v_caller_id;
    NEW.verification_status := 'UPLOADED_UNVERIFIED';
    NEW.verified_by_user_id := NULL;
    NEW.verified_at := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.uploaded_by_user_id IS DISTINCT FROM OLD.uploaded_by_user_id THEN
      RAISE EXCEPTION 'EVIDENCE_INTEGRITY_VIOLATION: uploaded_by_user_id is immutable and cannot be altered.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'CROSS_TENANT_TRANSFER_FORBIDDEN: Document cannot be reassigned across tenants or organizations.'
        USING ERRCODE = '42501';
    END IF;

    -- Transitioning to VERIFIED or REJECTED requires independent evidence.verify permission + SoD
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       AND NEW.verification_status IN ('VERIFIED', 'REJECTED') THEN
      IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'evidence.verify', TRUE) THEN
        RAISE EXCEPTION 'EVIDENCE_VERIFICATION_UNAUTHORIZED: Independent evidence.verify permission is required.'
          USING ERRCODE = '42501';
      END IF;

      IF v_caller_id = OLD.uploaded_by_user_id THEN
        RAISE EXCEPTION 'SEPARATION_OF_DUTIES_VIOLATION: Uploader cannot verify or reject their own evidence record.'
          USING ERRCODE = '42501';
      END IF;

      NEW.verified_by_user_id := v_caller_id;
      NEW.verified_at := pg_catalog.now();
    ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status
          AND OLD.verification_status = 'VERIFIED' THEN
      -- Re-opening/expiring/archiving a verified record requires evidence.verify
      IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'evidence.verify', TRUE) THEN
        RAISE EXCEPTION 'EVIDENCE_INTEGRITY_VIOLATION: Modifying verification state of verified evidence requires evidence.verify permission.'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.verified_by_user_id IS DISTINCT FROM OLD.verified_by_user_id
          OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'EVIDENCE_INTEGRITY_VIOLATION: Verification metadata cannot be forged independently of verification workflow.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_shared_document_integrity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_shared_document_integrity ON public.shared_documents;
CREATE TRIGGER trg_guard_shared_document_integrity
  BEFORE INSERT OR UPDATE ON public.shared_documents
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_shared_document_integrity();

-- 2. Immutable Document Versions (Composite Cross-Tenant FK + Immutability Trigger)
CREATE TABLE IF NOT EXISTS public.document_versions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  document_id              UUID NOT NULL,
  version_number           INTEGER NOT NULL CHECK (version_number >= 1),
  storage_path             TEXT NOT NULL,
  sha256_checksum          VARCHAR(128) NOT NULL,
  uploaded_by_user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  change_note              TEXT NOT NULL DEFAULT '',
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_doc_version UNIQUE (document_id, version_number),
  CONSTRAINT fk_doc_versions_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_versions_document_same_tenant
    FOREIGN KEY (document_id, organization_id, tenant_id)
    REFERENCES public.shared_documents(id, organization_id, tenant_id) ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION grimsky_internal.block_document_version_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'DOCUMENT_VERSION_IMMUTABLE: document_versions records are strictly immutable and cannot be modified or deleted.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_document_version_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_document_version_mutation ON public.document_versions;
CREATE TRIGGER trg_block_document_version_mutation
  BEFORE UPDATE OR DELETE ON public.document_versions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_document_version_mutation();

REVOKE UPDATE, DELETE ON public.document_versions FROM authenticated, anon;

-- 3. M:N Control / Assessment <-> Evidence Links (Composite Cross-Tenant FKs)
CREATE TABLE IF NOT EXISTS public.control_evidence_links (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  organization_control_id  UUID NOT NULL,
  document_id              UUID NOT NULL,
  assessment_id            UUID,
  linked_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_ctrl_evidence_link UNIQUE (organization_control_id, document_id),
  CONSTRAINT fk_ctrl_ev_links_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_ctrl_ev_links_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_ctrl_ev_links_document_same_tenant
    FOREIGN KEY (document_id, organization_id, tenant_id)
    REFERENCES public.shared_documents(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_ctrl_ev_links_assessment_same_tenant
    FOREIGN KEY (assessment_id, organization_id, tenant_id)
    REFERENCES public.assessment_instances(id, organization_id, tenant_id) ON DELETE RESTRICT
);

-- 4. Internal Control Tests (Distinct from External Auditor Independent Tests)
CREATE TABLE IF NOT EXISTS public.internal_control_tests (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  organization_control_id  UUID NOT NULL,
  tester_classification    VARCHAR(32) NOT NULL CHECK (tester_classification IN ('INTERNAL_AUDITOR', 'GRIMSKY_ADVISOR', 'CLIENT_COMPLIANCE')),
  test_procedure           TEXT NOT NULL,
  sample_size              INTEGER NOT NULL CHECK (sample_size > 0),
  exceptions_observed      INTEGER NOT NULL DEFAULT 0 CHECK (exceptions_observed >= 0 AND exceptions_observed <= sample_size),
  outcome                  VARCHAR(32) NOT NULL CHECK (outcome IN ('EFFECTIVE', 'EXCEPTION_NOTED', 'INEFFECTIVE')),
  tested_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  tested_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_internal_tests_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_internal_tests_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION grimsky_internal.guard_internal_control_test()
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
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Active user profile required to record internal control tests.'
      USING ERRCODE = '42501';
  END IF;

  NEW.tested_by_user_id := v_caller_id;

  IF NEW.tester_classification = 'INTERNAL_AUDITOR' THEN
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'internal_audit.test', TRUE) THEN
      RAISE EXCEPTION 'ROLE_SEPARATION_VIOLATION: Only authorized Internal Auditors may submit INTERNAL_AUDITOR control tests.'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.tester_classification = 'GRIMSKY_ADVISOR' THEN
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'assessments.validate', TRUE) THEN
      RAISE EXCEPTION 'ROLE_SEPARATION_VIOLATION: Only assigned Grimsky Advisors may submit GRIMSKY_ADVISOR control tests.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT grimsky_internal.has_org_permission(NEW.organization_id, 'controls.write', TRUE) THEN
      RAISE EXCEPTION 'AUTHORIZATION_DENIED: controls.write permission is required for CLIENT_COMPLIANCE testing.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_internal_control_test() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_internal_control_test ON public.internal_control_tests;
CREATE TRIGGER trg_guard_internal_control_test
  BEFORE INSERT ON public.internal_control_tests
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_internal_control_test();

-- 5. Common Approval Infrastructure (9 States + Optimistic Concurrency + Authoritative SoD)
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

  CONSTRAINT chk_approvals_scope_consistency
    CHECK (
      (organization_id IS NULL AND tenant_id IS NULL)
      OR (organization_id IS NOT NULL AND tenant_id IS NOT NULL)
    ),
  CONSTRAINT fk_approvals_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_approvals_sod
    CHECK (
      status NOT IN ('APPROVED', 'EFFECTIVE')
      OR (reviewer_user_id IS NOT NULL AND reviewer_user_id <> submitted_by_user_id)
    )
);

-- 6. Append-Only Approval Decision History (Immutable Audit Trail)
CREATE TABLE IF NOT EXISTS public.approval_decision_history (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_id              UUID NOT NULL REFERENCES public.approval_records(id) ON DELETE CASCADE,
  tenant_id                UUID,
  organization_id          UUID,
  previous_status          public.approval_lifecycle_state NOT NULL,
  new_status               public.approval_lifecycle_state NOT NULL,
  actor_user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  criteria_evaluated       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  justification            TEXT NOT NULL,
  occurred_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION grimsky_internal.enforce_approval_sod_and_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id UUID;
  v_required_perm TEXT;
BEGIN
  IF grimsky_internal.is_trusted_backend() THEN
    IF TG_OP = 'UPDATE' THEN
      NEW.record_version := OLD.record_version + 1;
      NEW.updated_at := pg_catalog.now();
    END IF;
    RETURN NEW;
  END IF;

  v_caller_id := grimsky_internal.current_user_profile_id();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Active user profile required for approval workflows.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Authoritative submitter binding; cannot insert pre-approved records
    NEW.submitted_by_user_id := v_caller_id;
    IF NEW.status NOT IN ('DRAFT', 'SUBMITTED') THEN
      RAISE EXCEPTION 'APPROVAL_WORKFLOW_VIOLATION: New approval records must start in DRAFT or SUBMITTED status.'
        USING ERRCODE = '42501';
    END IF;
    NEW.reviewer_user_id := NULL;
    NEW.decided_at := NULL;
    NEW.record_version := 1;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.submitted_by_user_id IS DISTINCT FROM OLD.submitted_by_user_id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.entity_category IS DISTINCT FROM OLD.entity_category
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id THEN
      RAISE EXCEPTION 'APPROVAL_INTEGRITY_VIOLATION: Approval identity, scope, and submitter are immutable.'
        USING ERRCODE = '42501';
    END IF;

    -- Optimistic concurrency enforcement
    IF NEW.record_version IS DISTINCT FROM OLD.record_version THEN
      RAISE EXCEPTION 'OPTIMISTIC_CONCURRENCY_CONFLICT: Approval record version mismatch (expected %, received %).',
        OLD.record_version, NEW.record_version
        USING ERRCODE = '40001';
    END IF;

    -- Decision transitions require authoritative reviewer binding, SoD, and entity-specific permission
    IF NEW.status IN ('APPROVED', 'EFFECTIVE', 'REJECTED', 'RETURNED_FOR_CORRECTION') THEN
      NEW.reviewer_user_id := v_caller_id;
      NEW.decided_at := pg_catalog.now();

      IF NEW.status IN ('APPROVED', 'EFFECTIVE') AND v_caller_id = OLD.submitted_by_user_id THEN
        RAISE EXCEPTION 'SEPARATION_OF_DUTIES_VIOLATION: Submitter cannot self-approve record.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.organization_id IS NULL THEN
        IF NOT (grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa()) THEN
          RAISE EXCEPTION 'APPROVAL_UNAUTHORIZED: Global platform approvals require Platform Admin with MFA (AAL2).'
            USING ERRCODE = '42501';
        END IF;
      ELSE
        v_required_perm := CASE UPPER(NEW.entity_category)
          WHEN 'EVIDENCE' THEN 'evidence.verify'
          WHEN 'POLICY' THEN 'policies.approve'
          WHEN 'RISK_ACCEPTANCE' THEN 'risks.accept'
          WHEN 'ASSESSMENT_SNAPSHOT' THEN 'assessments.publish'
          WHEN 'TRUST_DISCLOSURE' THEN 'trust.publish'
          ELSE 'approvals.decide'
        END;

        IF NOT grimsky_internal.has_org_permission(NEW.organization_id, v_required_perm, TRUE) THEN
          RAISE EXCEPTION 'APPROVAL_UNAUTHORIZED: Missing required permission % for entity category %.',
            v_required_perm, NEW.entity_category
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;

    NEW.record_version := OLD.record_version + 1;
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.enforce_approval_sod_and_version() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_approval_sod ON public.approval_records;
CREATE TRIGGER trg_enforce_approval_sod
  BEFORE INSERT OR UPDATE ON public.approval_records
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.enforce_approval_sod_and_version();

-- Automatically record append-only approval decision history on status transitions
CREATE OR REPLACE FUNCTION grimsky_internal.record_approval_decision_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_actor := COALESCE(grimsky_internal.current_user_profile_id(), NEW.reviewer_user_id, NEW.submitted_by_user_id);
    INSERT INTO public.approval_decision_history (
      approval_id,
      tenant_id,
      organization_id,
      previous_status,
      new_status,
      actor_user_id,
      criteria_evaluated,
      justification,
      occurred_at
    )
    VALUES (
      NEW.id,
      NEW.tenant_id,
      NEW.organization_id,
      OLD.status,
      NEW.status,
      v_actor,
      ARRAY['SEPARATION_OF_DUTIES', 'ROLE_PERMISSION', 'OPTIMISTIC_CONCURRENCY']::TEXT[],
      COALESCE(NULLIF(trim(NEW.justification), ''), 'State transition recorded by Grimsky approval workflow.'),
      pg_catalog.now()
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.record_approval_decision_history() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_record_approval_decision_history ON public.approval_records;
CREATE TRIGGER trg_record_approval_decision_history
  AFTER UPDATE ON public.approval_records
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.record_approval_decision_history();

-- Validate tenant/org consistency & immutability on approval_decision_history
CREATE OR REPLACE FUNCTION grimsky_internal.guard_approval_history_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parent_org UUID;
  v_parent_tenant UUID;
BEGIN
  SELECT organization_id, tenant_id
    INTO v_parent_org, v_parent_tenant
    FROM public.approval_records
   WHERE id = NEW.approval_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent approval_records row not found.';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM v_parent_org OR NEW.tenant_id IS DISTINCT FROM v_parent_tenant THEN
    RAISE EXCEPTION 'CROSS_TENANT_INTEGRITY_VIOLATION: approval_decision_history tenant/org must match parent approval_records.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_approval_history_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_approval_history_insert ON public.approval_decision_history;
CREATE TRIGGER trg_guard_approval_history_insert
  BEFORE INSERT ON public.approval_decision_history
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_approval_history_insert();

CREATE OR REPLACE FUNCTION grimsky_internal.block_approval_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'APPROVAL_HISTORY_IMMUTABLE: approval_decision_history is strictly append-only and cannot be modified or deleted.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_approval_history_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_approval_history_mutation ON public.approval_decision_history;
CREATE TRIGGER trg_block_approval_history_mutation
  BEFORE UPDATE OR DELETE ON public.approval_decision_history
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_approval_history_mutation();

REVOKE INSERT, UPDATE, DELETE ON public.approval_decision_history FROM authenticated, anon;

-- -----------------------------------------------------------------------------
-- GRANULAR OPERATION-SPECIFIC RLS (Global Admins do NOT get unrestricted access
-- to confidential client evidence; INTERNAL_AUDITOR is read-only + internal test)
-- -----------------------------------------------------------------------------
ALTER TABLE public.shared_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.control_evidence_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.control_evidence_links FORCE ROW LEVEL SECURITY;
ALTER TABLE public.internal_control_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_control_tests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.approval_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.approval_decision_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_decision_history FORCE ROW LEVEL SECURITY;

-- 1. shared_documents
DROP POLICY IF EXISTS shared_documents_select_authorized ON public.shared_documents;
CREATE POLICY shared_documents_select_authorized
  ON public.shared_documents FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'evidence.read', FALSE)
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
    (
      grimsky_internal.has_org_permission(organization_id, 'evidence.upload', TRUE)
      OR grimsky_internal.has_org_permission(organization_id, 'evidence.write', TRUE)
    )
    AND verification_status = 'UPLOADED_UNVERIFIED'
  );

DROP POLICY IF EXISTS shared_documents_verify_independent ON public.shared_documents;
CREATE POLICY shared_documents_verify_independent
  ON public.shared_documents FOR UPDATE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'evidence.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'evidence.verify', TRUE)
  )
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'evidence.write', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'evidence.verify', TRUE)
  );

DROP POLICY IF EXISTS shared_documents_delete_authorized ON public.shared_documents;
CREATE POLICY shared_documents_delete_authorized
  ON public.shared_documents FOR DELETE TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'evidence.delete', TRUE)
    AND verification_status <> 'VERIFIED'
  );

-- 2. document_versions (Immutable after insert)
DROP POLICY IF EXISTS doc_versions_select_org ON public.document_versions;
CREATE POLICY doc_versions_select_org ON public.document_versions FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'evidence.read', FALSE));

DROP POLICY IF EXISTS doc_versions_insert_org ON public.document_versions;
CREATE POLICY doc_versions_insert_org ON public.document_versions FOR INSERT TO authenticated
  WITH CHECK (
    (
      grimsky_internal.has_org_permission(organization_id, 'evidence.upload', TRUE)
      OR grimsky_internal.has_org_permission(organization_id, 'evidence.write', TRUE)
    )
    AND uploaded_by_user_id = grimsky_internal.current_user_profile_id()
  );

-- 3. control_evidence_links (Operation-specific)
DROP POLICY IF EXISTS ctrl_ev_links_org ON public.control_evidence_links;
DROP POLICY IF EXISTS ctrl_ev_links_select ON public.control_evidence_links;
CREATE POLICY ctrl_ev_links_select ON public.control_evidence_links FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'evidence.read', FALSE));

DROP POLICY IF EXISTS ctrl_ev_links_insert ON public.control_evidence_links;
CREATE POLICY ctrl_ev_links_insert ON public.control_evidence_links FOR INSERT TO authenticated
  WITH CHECK (
    (
      grimsky_internal.has_org_permission(organization_id, 'evidence.upload', TRUE)
      OR grimsky_internal.has_org_permission(organization_id, 'evidence.write', TRUE)
    )
    AND linked_by_user_id = grimsky_internal.current_user_profile_id()
  );

DROP POLICY IF EXISTS ctrl_ev_links_delete ON public.control_evidence_links;
CREATE POLICY ctrl_ev_links_delete ON public.control_evidence_links FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'evidence.delete', TRUE));

-- 4. internal_control_tests (Role-segregated via trigger + RLS)
DROP POLICY IF EXISTS internal_tests_select_org ON public.internal_control_tests;
CREATE POLICY internal_tests_select_org ON public.internal_control_tests FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'controls.read', FALSE));

DROP POLICY IF EXISTS internal_tests_insert_authorized ON public.internal_control_tests;
CREATE POLICY internal_tests_insert_authorized ON public.internal_control_tests FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'internal_audit.test', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'assessments.validate', TRUE)
    OR grimsky_internal.has_org_permission(organization_id, 'controls.write', TRUE)
  );

REVOKE UPDATE, DELETE ON public.internal_control_tests FROM authenticated, anon;

-- 5. approval_records (Operation-specific; trigger enforces entity-level permissions + SoD)
DROP POLICY IF EXISTS approval_records_scoped ON public.approval_records;
DROP POLICY IF EXISTS approval_records_select ON public.approval_records;
CREATE POLICY approval_records_select ON public.approval_records FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'approvals.read', FALSE))
  );

DROP POLICY IF EXISTS approval_records_insert ON public.approval_records;
CREATE POLICY approval_records_insert ON public.approval_records FOR INSERT TO authenticated
  WITH CHECK (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'approvals.submit', TRUE))
  );

DROP POLICY IF EXISTS approval_records_update ON public.approval_records;
CREATE POLICY approval_records_update ON public.approval_records FOR UPDATE TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa())
    OR (
      organization_id IS NOT NULL
      AND (
        grimsky_internal.has_org_permission(organization_id, 'approvals.decide', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'evidence.verify', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'risks.accept', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE)
      )
    )
  )
  WITH CHECK (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin() AND grimsky_internal.current_session_has_mfa())
    OR (
      organization_id IS NOT NULL
      AND (
        grimsky_internal.has_org_permission(organization_id, 'approvals.decide', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'evidence.verify', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'risks.accept', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'assessments.publish', TRUE)
        OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE)
      )
    )
  );

REVOKE DELETE ON public.approval_records FROM authenticated, anon;

-- 6. approval_decision_history (Read-only for authenticated; written strictly by trigger)
DROP POLICY IF EXISTS approval_history_select ON public.approval_decision_history;
CREATE POLICY approval_history_select ON public.approval_decision_history FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'approvals.read', FALSE))
  );

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '004',
  '20261209070000_004_documents_evidence_and_approvals.sql',
  '6 tables for private shared documents, immutable document versions, composite cross-tenant evidence links, role-segregated internal testing, and 9-state SoD approval infrastructure with authoritative actor derivation and immutable decision history.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
