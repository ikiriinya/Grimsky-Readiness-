-- ==============================================================================
-- GRIMSKY READINESS — Migration 005: Risk & Vendors, Governance & Workforce,
-- and Approved Trust Center Disclosures
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 7th (AFTER 001–004).
-- Supersedes legacy drafts 005_risk_and_vendor_management.sql,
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
  owner_user_id            UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_risk_org_code UNIQUE (organization_id, risk_code),
  CONSTRAINT fk_risk_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 2. M:N Risk <-> Organization Control Mappings
CREATE TABLE IF NOT EXISTS public.risk_control_mappings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  risk_id                 UUID NOT NULL REFERENCES public.risk_register_items(id) ON DELETE CASCADE,
  organization_control_id UUID NOT NULL REFERENCES public.organization_controls(id) ON DELETE CASCADE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_risk_ctrl_map UNIQUE (risk_id, organization_control_id),
  CONSTRAINT fk_risk_ctrl_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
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

  CONSTRAINT fk_vendors_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 4. Vendor Risk Assessments
CREATE TABLE IF NOT EXISTS public.vendor_risk_assessments (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  vendor_id               UUID NOT NULL REFERENCES public.third_party_vendors(id) ON DELETE CASCADE,
  assessment_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  residual_risk_rating    VARCHAR(24) NOT NULL CHECK (residual_risk_rating IN ('CRITICAL', 'HIGH', 'MODERATE', 'LOW')),
  findings_summary        TEXT NOT NULL DEFAULT '',
  next_review_due         DATE NOT NULL,
  assessed_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_vendor_asmt_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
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

  CONSTRAINT uq_policy_org_code UNIQUE (organization_id, policy_code),
  CONSTRAINT fk_policies_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 6. Immutable Policy Versions
CREATE TABLE IF NOT EXISTS public.policy_versions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  policy_id               UUID NOT NULL REFERENCES public.governance_policies(id) ON DELETE CASCADE,
  version_number          INTEGER NOT NULL CHECK (version_number >= 1),
  content_markdown        TEXT NOT NULL,
  authored_by_user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  effective_from          TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_policy_version UNIQUE (policy_id, version_number),
  CONSTRAINT fk_policy_ver_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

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

  CONSTRAINT uq_workforce_org_email UNIQUE (organization_id, employee_email),
  CONSTRAINT fk_workforce_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 8. Workforce Training Records
CREATE TABLE IF NOT EXISTS public.workforce_training_records (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  workforce_member_id     UUID NOT NULL REFERENCES public.workforce_members(id) ON DELETE CASCADE,
  training_module_code    VARCHAR(64) NOT NULL,
  status                  VARCHAR(32) NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE')),
  due_date                DATE NOT NULL,
  completed_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_training_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 9. Workforce Policy Attestations
CREATE TABLE IF NOT EXISTS public.policy_attestations (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  policy_version_id       UUID NOT NULL REFERENCES public.policy_versions(id) ON DELETE CASCADE,
  workforce_member_id     UUID NOT NULL REFERENCES public.workforce_members(id) ON DELETE CASCADE,
  attested_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_policy_attestation UNIQUE (policy_version_id, workforce_member_id),
  CONSTRAINT fk_attestations_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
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

-- 11. Approved Trust Disclosures (Strictly Separated from Confidential Evidence)
CREATE TABLE IF NOT EXISTS public.trust_disclosures (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               UUID NOT NULL,
  organization_id         UUID NOT NULL,
  title                   VARCHAR(240) NOT NULL,
  disclosure_category     VARCHAR(64) NOT NULL,
  summary_text            TEXT NOT NULL,
  source_snapshot_id      UUID REFERENCES public.assessment_snapshots(id) ON DELETE SET NULL,
  source_report_id        UUID REFERENCES public.independent_audit_reports(id) ON DELETE SET NULL,
  lifecycle_status        VARCHAR(36) NOT NULL DEFAULT 'DRAFT',
  approved_by_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  published_at            TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_trust_disclosures_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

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

-- Apply Tenant-Scoped RLS to all 12 tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'risk_register_items',
    'risk_control_mappings',
    'third_party_vendors',
    'vendor_risk_assessments',
    'governance_policies',
    'policy_versions',
    'workforce_members',
    'workforce_training_records',
    'policy_attestations',
    'trust_profiles',
    'trust_disclosures',
    'trust_due_diligence_requests'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS %I_tenant_select ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY %I_tenant_select ON public.%I FOR SELECT TO authenticated USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id) OR grimsky_internal.has_org_permission(organization_id, ''organization.read''));',
      t, t
    );
    EXECUTE format('DROP POLICY IF EXISTS %I_tenant_write ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY %I_tenant_write ON public.%I FOR ALL TO authenticated USING (grimsky_internal.has_org_permission(organization_id, ''controls.write'')) WITH CHECK (grimsky_internal.has_org_permission(organization_id, ''controls.write''));',
      t, t
    );
  END LOOP;
END $$;

INSERT INTO public.grimsky_schema_migrations (version, name, checksum_notes)
VALUES (
  '20261209080000',
  '005_risks_governance_workforce_and_trust',
  '12 tenant-isolated tables for risk register, vendors, policies, workforce compliance, and approved Trust Center disclosures.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
