-- ==============================================================================
-- GRIMSKY READINESS — Migration 005: Risk & Vendors, Governance & Workforce,
-- and Approved Trust Center Disclosures
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 7th (AFTER 001–004).
-- Supersedes archived legacy drafts 005_risk_and_vendor_management.sql,
-- 006_governance_and_policies.sql, and 010_trust_and_disclosures.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (12 Tenant-Isolated Tables):
--   1.  public.risk_register_items
--   2.  public.risk_control_mappings
--   3.  public.third_party_vendors
--   4.  public.vendor_risk_assessments
--   5.  public.governance_policies
--   6.  public.policy_versions
--   7.  public.workforce_members
--   8.  public.workforce_training_records
--   9.  public.policy_attestations
--   10. public.trust_profiles
--   11. public.trust_disclosures
--   12. public.trust_due_diligence_requests
--
-- Security & Relational Integrity Guarantees:
--   - Composite keys (id, organization_id, tenant_id) and composite FKs across
--     all tenant-specific child relationships (risks, vendors, policies, workforce,
--     and Trust disclosures linked to assessment_snapshots & independent_audit_reports).
--   - Governance integrity triggers enforce:
--       * Risk acceptance requires risks.accept + MFA + expiration date.
--       * Policy approval/publication requires policies.approve + SoD + MFA.
--       * Trust disclosure/profile publication requires trust.publish + MFA +
--         authoritative approved_by_user_id derivation.
--   - Granular domain-specific RLS policies (risks.*, policies.*, workforce.*,
--     trust.*) replacing the former broad FOR ALL controls.write loop.
-- ==============================================================================

BEGIN;

-- 1. Unified Risk Register
CREATE TABLE IF NOT EXISTS public.risk_register_items (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  risk_classification_id   UUID REFERENCES public.global_risk_classifications(id) ON DELETE RESTRICT,
  risk_code                VARCHAR(48) NOT NULL,
  title                    VARCHAR(240) NOT NULL,
  description              TEXT NOT NULL,
  inherent_likelihood      SMALLINT NOT NULL CHECK (inherent_likelihood BETWEEN 1 AND 5),
  inherent_impact          SMALLINT NOT NULL CHECK (inherent_impact BETWEEN 1 AND 5),
  residual_likelihood      SMALLINT NOT NULL CHECK (residual_likelihood BETWEEN 1 AND 5),
  residual_impact          SMALLINT NOT NULL CHECK (residual_impact BETWEEN 1 AND 5),
  lifecycle_status         VARCHAR(32) NOT NULL DEFAULT 'IDENTIFIED',
  treatment_strategy       VARCHAR(32) NOT NULL DEFAULT 'MITIGATE' CHECK (treatment_strategy IN ('MITIGATE', 'TRANSFER', 'AVOID', 'ACCEPT')),
  acceptance_expires_at    TIMESTAMPTZ,
  accepted_by_user_id      UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  owner_user_id            UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_risk_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_risk_org_code UNIQUE (organization_id, risk_code),
  CONSTRAINT fk_risk_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_risk_register_items_updated_at ON public.risk_register_items;
CREATE TRIGGER trg_risk_register_items_updated_at
  BEFORE UPDATE ON public.risk_register_items
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- Risk Acceptance Integrity Trigger
CREATE OR REPLACE FUNCTION grimsky_internal.guard_risk_acceptance()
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

  IF NEW.lifecycle_status = 'ACCEPTED'
     OR (NEW.treatment_strategy = 'ACCEPT' AND (TG_OP = 'INSERT' OR OLD.treatment_strategy <> 'ACCEPT')) THEN
    v_caller_id := grimsky_internal.current_user_profile_id();
    IF v_caller_id IS NULL
       OR NOT grimsky_internal.current_session_has_mfa()
       OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'risks.accept', TRUE) THEN
      RAISE EXCEPTION 'RISK_ACCEPTANCE_UNAUTHORIZED: Formally accepting risk requires risks.accept permission and MFA (AAL2).'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.acceptance_expires_at IS NULL OR NEW.acceptance_expires_at <= pg_catalog.now() THEN
      RAISE EXCEPTION 'RISK_ACCEPTANCE_INVALID: Accepted risks must define a future acceptance_expires_at review deadline.'
        USING ERRCODE = '22023';
    END IF;
    NEW.accepted_by_user_id := v_caller_id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_risk_acceptance() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_risk_acceptance ON public.risk_register_items;
CREATE TRIGGER trg_guard_risk_acceptance
  BEFORE INSERT OR UPDATE ON public.risk_register_items
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_risk_acceptance();

-- 2. M:N Risk <-> Organization Control Mappings (Composite Cross-Tenant FKs)
CREATE TABLE IF NOT EXISTS public.risk_control_mappings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  risk_id                 UUID NOT NULL,
  organization_control_id UUID NOT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_risk_ctrl_map UNIQUE (risk_id, organization_control_id),
  CONSTRAINT fk_risk_ctrl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_risk_ctrl_risk_same_tenant
    FOREIGN KEY (risk_id, organization_id, tenant_id)
    REFERENCES public.risk_register_items(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_risk_ctrl_control_same_tenant
    FOREIGN KEY (organization_control_id, organization_id, tenant_id)
    REFERENCES public.organization_controls(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 3. Third-Party Vendors
CREATE TABLE IF NOT EXISTS public.third_party_vendors (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  vendor_name             VARCHAR(200) NOT NULL,
  category                VARCHAR(80) NOT NULL,
  criticality_tier        VARCHAR(24) NOT NULL CHECK (criticality_tier IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  processes_personal_data BOOLEAN NOT NULL DEFAULT FALSE,
  dpa_signed              BOOLEAN NOT NULL DEFAULT FALSE,
  status                  VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  owner_user_id           UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_vendors_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT fk_vendors_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_third_party_vendors_updated_at ON public.third_party_vendors;
CREATE TRIGGER trg_third_party_vendors_updated_at
  BEFORE UPDATE ON public.third_party_vendors
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 4. Vendor Risk Assessments (Composite Cross-Tenant FK)
CREATE TABLE IF NOT EXISTS public.vendor_risk_assessments (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  vendor_id               UUID NOT NULL,
  assessment_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  residual_risk_rating    VARCHAR(24) NOT NULL CHECK (residual_risk_rating IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  findings_summary        TEXT NOT NULL DEFAULT '',
  next_review_due         DATE NOT NULL,
  assessed_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_vendor_asmt_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_vendor_asmt_vendor_same_tenant
    FOREIGN KEY (vendor_id, organization_id, tenant_id)
    REFERENCES public.third_party_vendors(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 5. Governance Policies
CREATE TABLE IF NOT EXISTS public.governance_policies (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  policy_code             VARCHAR(48) NOT NULL,
  title                   VARCHAR(240) NOT NULL,
  category                VARCHAR(80) NOT NULL,
  lifecycle_status        VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  current_version_number  INTEGER NOT NULL DEFAULT 1,
  owner_user_id           UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  next_review_date        DATE NOT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_policies_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_policy_org_code UNIQUE (organization_id, policy_code),
  CONSTRAINT fk_policies_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_governance_policies_updated_at ON public.governance_policies;
CREATE TRIGGER trg_governance_policies_updated_at
  BEFORE UPDATE ON public.governance_policies
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

CREATE OR REPLACE FUNCTION grimsky_internal.guard_policy_lifecycle_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF grimsky_internal.is_trusted_backend() THEN
    RETURN NEW;
  END IF;

  IF NEW.lifecycle_status IN ('APPROVED', 'EFFECTIVE', 'PUBLISHED')
     AND (TG_OP = 'INSERT' OR OLD.lifecycle_status IS DISTINCT FROM NEW.lifecycle_status) THEN
    IF NOT grimsky_internal.current_session_has_mfa()
       OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'policies.approve', TRUE) THEN
      RAISE EXCEPTION 'POLICY_APPROVAL_UNAUTHORIZED: Approving or publishing governance policies requires policies.approve permission and MFA (AAL2).'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_policy_lifecycle_approval() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_policy_lifecycle_approval ON public.governance_policies;
CREATE TRIGGER trg_guard_policy_lifecycle_approval
  BEFORE INSERT OR UPDATE ON public.governance_policies
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_policy_lifecycle_approval();

-- 6. Immutable Policy Versions (Composite Cross-Tenant FK + Approval SoD Trigger)
CREATE TABLE IF NOT EXISTS public.policy_versions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  policy_id               UUID NOT NULL,
  version_number          INTEGER NOT NULL CHECK (version_number >= 1),
  content_markdown        TEXT NOT NULL,
  authored_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  effective_from          TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_policy_ver_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_policy_version UNIQUE (policy_id, version_number),
  CONSTRAINT fk_policy_ver_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_policy_ver_policy_same_tenant
    FOREIGN KEY (policy_id, organization_id, tenant_id)
    REFERENCES public.governance_policies(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT chk_policy_ver_independent_approver
    CHECK (approved_by_user_id IS NULL OR approved_by_user_id <> authored_by_user_id)
);

CREATE OR REPLACE FUNCTION grimsky_internal.guard_policy_version_integrity()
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
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Active user profile required for policy version operations.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.authored_by_user_id := v_caller_id;
    NEW.approved_by_user_id := NULL;
    NEW.effective_from := NULL;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.approved_by_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'POLICY_VERSION_IMMUTABLE: Approved policy versions cannot be modified; publish a new version instead.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.authored_by_user_id IS DISTINCT FROM OLD.authored_by_user_id
       OR NEW.content_markdown IS DISTINCT FROM OLD.content_markdown AND NEW.approved_by_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'POLICY_INTEGRITY_VIOLATION: Authorship is immutable and content cannot be altered simultaneously with approval.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.approved_by_user_id IS NOT NULL OR NEW.effective_from IS NOT NULL THEN
      IF NOT grimsky_internal.current_session_has_mfa()
         OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'policies.approve', TRUE) THEN
        RAISE EXCEPTION 'POLICY_APPROVAL_UNAUTHORIZED: Approving a policy version requires policies.approve permission and MFA (AAL2).'
          USING ERRCODE = '42501';
      END IF;
      IF v_caller_id = OLD.authored_by_user_id THEN
        RAISE EXCEPTION 'SEPARATION_OF_DUTIES_VIOLATION: Policy author cannot self-approve their own policy version.'
          USING ERRCODE = '42501';
      END IF;
      NEW.approved_by_user_id := v_caller_id;
      NEW.effective_from := COALESCE(NEW.effective_from, pg_catalog.now());
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_policy_version_integrity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_policy_version_integrity ON public.policy_versions;
CREATE TRIGGER trg_guard_policy_version_integrity
  BEFORE INSERT OR UPDATE ON public.policy_versions
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_policy_version_integrity();

REVOKE DELETE ON public.policy_versions FROM authenticated, anon;

-- 7. Workforce Members (Employee Roster for Governance & Departure Triggers)
CREATE TABLE IF NOT EXISTS public.workforce_members (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  organizational_unit_id  UUID,
  user_profile_id         UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  employee_email          VARCHAR(255) NOT NULL,
  full_name               VARCHAR(200) NOT NULL,
  employment_status       VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ONBOARDING', 'ACTIVE', 'LEAVE', 'DEPARTED')),
  hired_at                DATE NOT NULL DEFAULT CURRENT_DATE,
  departed_at             DATE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_workforce_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_workforce_org_email UNIQUE (organization_id, employee_email),
  CONSTRAINT fk_workforce_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_workforce_unit_same_org
    FOREIGN KEY (organizational_unit_id, organization_id)
    REFERENCES public.organizational_units(id, organization_id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_workforce_members_updated_at ON public.workforce_members;
CREATE TRIGGER trg_workforce_members_updated_at
  BEFORE UPDATE ON public.workforce_members
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 8. Workforce Training Records (Composite Cross-Tenant FK)
CREATE TABLE IF NOT EXISTS public.workforce_training_records (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  workforce_member_id     UUID NOT NULL,
  training_module_code    VARCHAR(64) NOT NULL,
  status                  VARCHAR(32) NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE')),
  due_date                DATE NOT NULL,
  completed_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_training_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_training_member_same_tenant
    FOREIGN KEY (workforce_member_id, organization_id, tenant_id)
    REFERENCES public.workforce_members(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 9. Workforce Policy Attestations (Composite Cross-Tenant FKs)
CREATE TABLE IF NOT EXISTS public.policy_attestations (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  policy_version_id       UUID NOT NULL,
  workforce_member_id     UUID NOT NULL,
  attested_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_policy_attestation UNIQUE (policy_version_id, workforce_member_id),
  CONSTRAINT fk_attestations_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_attestations_policy_ver_same_tenant
    FOREIGN KEY (policy_version_id, organization_id, tenant_id)
    REFERENCES public.policy_versions(id, organization_id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_attestations_member_same_tenant
    FOREIGN KEY (workforce_member_id, organization_id, tenant_id)
    REFERENCES public.workforce_members(id, organization_id, tenant_id) ON DELETE CASCADE
);

-- 10. Trust Profiles (1:1 per Organization)
CREATE TABLE IF NOT EXISTS public.trust_profiles (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL UNIQUE,
  public_slug             VARCHAR(120) NOT NULL UNIQUE,
  is_published            BOOLEAN NOT NULL DEFAULT FALSE,
  security_contact_email  VARCHAR(255),
  headline                TEXT,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_trust_profiles_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_trust_profiles_updated_at ON public.trust_profiles;
CREATE TRIGGER trg_trust_profiles_updated_at
  BEFORE UPDATE ON public.trust_profiles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

CREATE OR REPLACE FUNCTION grimsky_internal.guard_trust_profile_publish()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF grimsky_internal.is_trusted_backend() THEN
    RETURN NEW;
  END IF;

  IF NEW.is_published = TRUE AND (TG_OP = 'INSERT' OR OLD.is_published = FALSE) THEN
    IF NOT grimsky_internal.current_session_has_mfa()
       OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'trust.publish', TRUE) THEN
      RAISE EXCEPTION 'TRUST_PUBLISH_UNAUTHORIZED: Publishing a Trust Center profile requires trust.publish permission and MFA (AAL2).'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_trust_profile_publish() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_trust_profile_publish ON public.trust_profiles;
CREATE TRIGGER trg_guard_trust_profile_publish
  BEFORE INSERT OR UPDATE ON public.trust_profiles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_trust_profile_publish();

-- 11. Approved Trust Disclosures (Composite Cross-Tenant FKs + Publication Trigger)
CREATE TABLE IF NOT EXISTS public.trust_disclosures (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  title                   VARCHAR(240) NOT NULL,
  disclosure_category     VARCHAR(64) NOT NULL,
  summary_text            TEXT NOT NULL,
  source_snapshot_id      UUID,
  source_report_id        UUID,
  lifecycle_status        VARCHAR(36) NOT NULL DEFAULT 'DRAFT',
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  published_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_trust_disclosures_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_trust_disclosures_snapshot_same_tenant
    FOREIGN KEY (source_snapshot_id, organization_id, tenant_id)
    REFERENCES public.assessment_snapshots(id, organization_id, tenant_id) ON DELETE RESTRICT,
  CONSTRAINT fk_trust_disclosures_report_same_org
    FOREIGN KEY (source_report_id, organization_id)
    REFERENCES public.independent_audit_reports(id, organization_id) ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS trg_trust_disclosures_updated_at ON public.trust_disclosures;
CREATE TRIGGER trg_trust_disclosures_updated_at
  BEFORE UPDATE ON public.trust_disclosures
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

CREATE OR REPLACE FUNCTION grimsky_internal.guard_trust_disclosure_publish()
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

  IF NEW.lifecycle_status = 'PUBLISHED' AND (TG_OP = 'INSERT' OR OLD.lifecycle_status IS DISTINCT FROM 'PUBLISHED') THEN
    v_caller_id := grimsky_internal.current_user_profile_id();
    IF v_caller_id IS NULL
       OR NOT grimsky_internal.current_session_has_mfa()
       OR NOT grimsky_internal.has_org_permission(NEW.organization_id, 'trust.publish', TRUE) THEN
      RAISE EXCEPTION 'TRUST_PUBLISH_UNAUTHORIZED: Publishing a Trust Center disclosure requires trust.publish permission and MFA (AAL2).'
        USING ERRCODE = '42501';
    END IF;
    NEW.approved_by_user_id := v_caller_id;
    NEW.published_at := pg_catalog.now();
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_trust_disclosure_publish() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_trust_disclosure_publish ON public.trust_disclosures;
CREATE TRIGGER trg_guard_trust_disclosure_publish
  BEFORE INSERT OR UPDATE ON public.trust_disclosures
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_trust_disclosure_publish();

-- 12. Customer Due Diligence & Controlled Information Requests
CREATE TABLE IF NOT EXISTS public.trust_due_diligence_requests (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  requester_org_name      VARCHAR(200) NOT NULL,
  requester_email         VARCHAR(255) NOT NULL,
  nda_accepted            BOOLEAN NOT NULL DEFAULT FALSE,
  status                  VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status IN ('PENDING_REVIEW', 'APPROVED_SHARED', 'DECLINED', 'EXPIRED')),
  expires_at              TIMESTAMPTZ,
  reviewed_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_trust_dd_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- GRANULAR DOMAIN-SPECIFIC RLS ACROSS ALL 12 TABLES
-- (Replaces former broad FOR ALL controls.write loop)
-- -----------------------------------------------------------------------------
ALTER TABLE public.risk_register_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_register_items FORCE ROW LEVEL SECURITY;
ALTER TABLE public.risk_control_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_control_mappings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.third_party_vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.third_party_vendors FORCE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_risk_assessments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.governance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.governance_policies FORCE ROW LEVEL SECURITY;
ALTER TABLE public.policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_members FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_training_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_training_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.policy_attestations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_attestations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trust_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trust_disclosures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_disclosures FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trust_due_diligence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_due_diligence_requests FORCE ROW LEVEL SECURITY;

-- Risk & Vendor Domain (risks.read / risks.write / risks.accept / risks.delete)
CREATE POLICY risk_items_select ON public.risk_register_items FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.read', FALSE));
CREATE POLICY risk_items_insert ON public.risk_register_items FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE));
CREATE POLICY risk_items_update ON public.risk_register_items FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'risks.accept', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'risks.accept', TRUE));
CREATE POLICY risk_items_delete ON public.risk_register_items FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.delete', TRUE));

CREATE POLICY risk_ctrl_map_select ON public.risk_control_mappings FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.read', FALSE));
CREATE POLICY risk_ctrl_map_insert ON public.risk_control_mappings FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE));
CREATE POLICY risk_ctrl_map_delete ON public.risk_control_mappings FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE));

CREATE POLICY vendors_select ON public.third_party_vendors FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.read', FALSE));
CREATE POLICY vendors_insert ON public.third_party_vendors FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE));
CREATE POLICY vendors_update ON public.third_party_vendors FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE));
CREATE POLICY vendors_delete ON public.third_party_vendors FOR DELETE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.delete', TRUE));

CREATE POLICY vendor_asmt_select ON public.vendor_risk_assessments FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'risks.read', FALSE));
CREATE POLICY vendor_asmt_insert ON public.vendor_risk_assessments FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.has_org_permission(organization_id, 'risks.write', TRUE)
    AND assessed_by_user_id = grimsky_internal.current_user_profile_id()
  );

-- Governance Policy Domain (policies.read / policies.write / policies.approve)
CREATE POLICY policies_select ON public.governance_policies FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'policies.read', FALSE));
CREATE POLICY policies_insert ON public.governance_policies FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE));
CREATE POLICY policies_update ON public.governance_policies FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE));

CREATE POLICY policy_versions_select ON public.policy_versions FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'policies.read', FALSE));
CREATE POLICY policy_versions_insert ON public.policy_versions FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE));
CREATE POLICY policy_versions_update ON public.policy_versions FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'policies.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'policies.approve', TRUE));

-- Workforce Compliance Domain (workforce.read / workforce.manage)
CREATE POLICY workforce_select ON public.workforce_members FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workforce.read', FALSE));
CREATE POLICY workforce_insert ON public.workforce_members FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE));
CREATE POLICY workforce_update ON public.workforce_members FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE));

CREATE POLICY training_select ON public.workforce_training_records FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workforce.read', FALSE));
CREATE POLICY training_insert ON public.workforce_training_records FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE));
CREATE POLICY training_update ON public.workforce_training_records FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE));

CREATE POLICY attestations_select ON public.policy_attestations FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workforce.read', FALSE));
CREATE POLICY attestations_insert ON public.policy_attestations FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workforce.manage', TRUE));

-- Trust Center Domain (trust.read / trust.write / trust.publish)
CREATE POLICY trust_profiles_select ON public.trust_profiles FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.read', FALSE));
CREATE POLICY trust_profiles_insert ON public.trust_profiles FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE));
CREATE POLICY trust_profiles_update ON public.trust_profiles FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE));

CREATE POLICY trust_disclosures_select ON public.trust_disclosures FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.read', FALSE));
CREATE POLICY trust_disclosures_insert ON public.trust_disclosures FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE));
CREATE POLICY trust_disclosures_update ON public.trust_disclosures FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE));

CREATE POLICY trust_dd_select ON public.trust_due_diligence_requests FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.read', FALSE));
CREATE POLICY trust_dd_insert ON public.trust_due_diligence_requests FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE));
CREATE POLICY trust_dd_update ON public.trust_due_diligence_requests FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'trust.write', TRUE) OR grimsky_internal.has_org_permission(organization_id, 'trust.publish', TRUE));

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '005',
  '20261209080000_005_risks_governance_workforce_and_trust.sql',
  '12 tenant-isolated tables for risk register, vendors, policies, workforce compliance, and Trust Center disclosures with composite cross-tenant FKs, MFA/SoD governance triggers, and domain-specific RLS.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
